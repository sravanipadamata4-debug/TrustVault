import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/src/app.js';
import { loadConfig } from '../server/src/config.js';
import { createDatabase, type Database } from '../server/src/db/database.js';
import { runMigrations } from '../server/src/db/migrations.js';
import { ensureAdminUser } from '../server/src/db/seedAdmin.js';
import { verifyAuditChain } from '../server/src/services/auditService.js';

interface TestContext {
  db: Database;
  app: ReturnType<typeof createApp>;
}

async function createTestContext(): Promise<TestContext> {
  const config = loadConfig({
    nodeEnv: 'test',
    databaseUrl: undefined,
    sqlitePath: ':memory:',
    storageDriver: 'db',
  });
  const db = createDatabase({ sqlitePath: ':memory:' });
  await runMigrations(db);
  const app = createApp(db, config);
  return { db, app };
}

async function registerAgent(
  app: ReturnType<typeof createApp>,
  email: string,
  name: string,
  password = 'Password123!'
) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ email, name, password });
  expect(res.status).toBe(201);
  return { agent, user: res.body.user as { id: string; email: string; name: string; role: string } };
}

describe('TrustVault Security Guarantees (G1-G5) & Functional Flows', () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await createTestContext();
  });

  afterEach(async () => {
    await ctx.db.close();
  });

  it('G1: enforces authentication and keeps uploaded documents private by default', async () => {
    const unauth = await request(ctx.app).get('/api/documents/mine');
    expect(unauth.status).toBe(401);

    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    const { agent: bob } = await registerAgent(ctx.app, 'bob@test.local', 'Bob');

    const uploadRes = await alice
      .post('/api/documents')
      .field('title', 'Secret Strategy')
      .attach('file', Buffer.from('top-secret-contents'), {
        filename: 'strategy.txt',
        contentType: 'text/plain',
      });

    expect(uploadRes.status).toBe(201);
    const docId = uploadRes.body.document.id as string;

    // Bob cannot see it in listings
    const bobMine = await bob.get('/api/documents/mine');
    expect(bobMine.status).toBe(200);
    expect(bobMine.body.documents).toHaveLength(0);

    const bobShared = await bob.get('/api/documents/shared-with-me');
    expect(bobShared.status).toBe(200);
    expect(bobShared.body.documents).toHaveLength(0);

    // Bob guessing document ID is refused on every endpoint
    expect((await bob.get(`/api/documents/${docId}`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/view`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/shares`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/audit`)).status).toBe(403);

    // Forged session cookie is rejected
    const forged = await request(ctx.app)
      .get(`/api/documents/${docId}/view`)
      .set('Cookie', ['trustvault_sid=forged-random-token']);
    expect(forged.status).toBe(401);
  });

  it('G1: share token cannot be used by a third party who was not granted access', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    await registerAgent(ctx.app, 'bob@test.local', 'Bob');
    const { agent: charlie } = await registerAgent(ctx.app, 'charlie@test.local', 'Charlie');

    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('confidential'), 'secret.txt');
    const docId = uploadRes.body.document.id as string;

    const shareRes = await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@test.local', permission: 'download' });
    expect(shareRes.status).toBe(201);
    const shareToken = shareRes.body.share.shareToken as string;

    // Charlie tries to replay Bob's share token -> refused
    expect((await charlie.get(`/api/shares/${shareToken}`)).status).toBe(403);
    expect((await charlie.get(`/api/shares/${shareToken}/view`)).status).toBe(403);
    expect((await charlie.get(`/api/shares/${shareToken}/download`)).status).toBe(403);
  });

  it('G2: revocation immediately blocks document IDs, download links, and share tokens', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    const { agent: bob, user: bobUser } = await registerAgent(ctx.app, 'bob@test.local', 'Bob');

    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('payroll-2026'), 'payroll.txt');
    const docId = uploadRes.body.document.id as string;

    const shareRes = await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@test.local', permission: 'download' });
    const oldToken = shareRes.body.share.shareToken as string;

    // Bob can access before revocation, and cache headers disable caching
    const viewBefore = await bob.get(`/api/documents/${docId}/view`);
    expect(viewBefore.status).toBe(200);
    expect(viewBefore.headers['cache-control']).toContain('no-store');

    const dlBefore = await bob.get(`/api/shares/${oldToken}/download`);
    expect(dlBefore.status).toBe(200);
    expect(dlBefore.text).toBe('payroll-2026');

    // Alice revokes Bob
    const revokeRes = await alice.delete(`/api/documents/${docId}/shares/${bobUser.id}`);
    expect(revokeRes.status).toBe(200);

    // Every path is refused immediately
    expect((await bob.get(`/api/documents/${docId}`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/view`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);
    expect((await bob.get(`/api/shares/${oldToken}`)).status).toBe(404);
    expect((await bob.get(`/api/shares/${oldToken}/view`)).status).toBe(404);
    expect((await bob.get(`/api/shares/${oldToken}/download`)).status).toBe(404);

    // Removed from shared-with-me list immediately
    const bobShared = await bob.get('/api/documents/shared-with-me');
    expect(bobShared.body.documents).toHaveLength(0);

    // Even if re-shared later, the old revoked token remains permanently invalid
    const reShare = await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@test.local', permission: 'view' });
    expect(reShare.status).toBe(201);
    expect(reShare.body.share.shareToken).not.toBe(oldToken);
    expect((await bob.get(`/api/shares/${oldToken}/view`)).status).toBe(404);
  });

  it('G3: enforces view vs download permission levels and neutralizes stored XSS in HTML/SVG uploads', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    const { agent: bob } = await registerAgent(ctx.app, 'bob@test.local', 'Bob');
    await registerAgent(ctx.app, 'charlie@test.local', 'Charlie');

    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('<script>alert("xss")</script>'), {
        filename: '../../evil.html',
        contentType: 'text/html',
      });
    expect(uploadRes.status).toBe(201);
    const docId = uploadRes.body.document.id as string;

    const shareRes = await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@test.local', permission: 'view' });
    const shareToken = shareRes.body.share.shareToken as string;

    // Bob can view, and dangerous HTML is coerced to text/plain + nosniff
    const viewRes = await bob.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.headers['content-type']).toContain('text/plain');
    expect(viewRes.headers['x-content-type-options']).toBe('nosniff');
    expect(viewRes.headers['content-disposition']).toContain('inline');
    expect(viewRes.headers['content-disposition']).not.toContain('..');

    // Bob CANNOT download via document ID or share token
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);
    expect((await bob.get(`/api/shares/${shareToken}/download`)).status).toBe(403);

    // Bob CANNOT grant sharing to Charlie or upgrade himself
    const escalateRes = await bob
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@test.local', permission: 'download' });
    expect(escalateRes.status).toBe(403);
  });

  it('G4: restricts share, revoke, and delete to document owner or admin, and blocks role mass-assignment', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    const { agent: bob, user: bobUser } = await registerAgent(ctx.app, 'bob@test.local', 'Bob');

    // Mass-assignment attempt during registration
    const malloryAgent = request.agent(ctx.app);
    const malloryReg = await malloryAgent.post('/api/auth/register').send({
      email: 'mallory@test.local',
      name: 'Mallory',
      password: 'Password123!',
      role: 'admin',
    });
    expect(malloryReg.status).toBe(201);
    expect(malloryReg.body.user.role).toBe('user');

    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('contract-data'), 'contract.txt');
    const docId = uploadRes.body.document.id as string;

    await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@test.local', permission: 'download' });

    // Bob (even with download access) cannot share, revoke, or delete
    expect(
      (await bob.post(`/api/documents/${docId}/shares`).send({ email: 'mallory@test.local', permission: 'view' }))
        .status
    ).toBe(403);
    expect((await bob.delete(`/api/documents/${docId}/shares/${bobUser.id}`)).status).toBe(403);
    expect((await bob.post(`/api/documents/${docId}/revoke`).send({ email: 'bob@test.local' })).status).toBe(403);
    expect((await bob.delete(`/api/documents/${docId}`)).status).toBe(403);

    // Mallory (failed admin escalation) cannot touch Alice's document
    expect((await malloryAgent.delete(`/api/documents/${docId}`)).status).toBe(403);
    expect((await malloryAgent.get(`/api/documents/${docId}/audit`)).status).toBe(403);

    // Real seeded admin CAN revoke/delete per G4
    await ensureAdminUser(ctx.db, 'admin@test.local', 'AdminStrongPass123!');
    const adminAgent = request.agent(ctx.app);
    const adminLogin = await adminAgent.post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminStrongPass123!',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');

    expect((await adminAgent.delete(`/api/documents/${docId}/shares/${bobUser.id}`)).status).toBe(200);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);
  });

  it('G5: records complete hash-chained audit trail and blocks edits/deletes via API and DB triggers', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    const { agent: bob, user: bobUser } = await registerAgent(ctx.app, 'bob@test.local', 'Bob');

    // Login produces 1 audit entry
    await alice.post('/api/auth/login').send({ email: 'alice@test.local', password: 'Password123!' });

    // Upload -> Share -> View -> Download -> Revoke -> Delete
    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('audit-doc-bytes'), 'audit.txt');
    const docId = uploadRes.body.document.id as string;

    await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@test.local', permission: 'download' });
    await bob.get(`/api/documents/${docId}/view`);
    await bob.get(`/api/documents/${docId}/download`);
    // Denied download (after revoke) must NOT write a 'download' event
    await alice.delete(`/api/documents/${docId}/shares/${bobUser.id}`);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);

    await alice.delete(`/api/documents/${docId}`);

    // Audit entries for the deleted document remain intact (no cascade gap!)
    const docAuditRes = await alice.get(`/api/documents/${docId}/audit`);
    expect(docAuditRes.status).toBe(200);
    const actions = (docAuditRes.body.entries as Array<{ action: string }>).map((e) => e.action).reverse();
    expect(actions).toEqual(['upload', 'share', 'view', 'download', 'revoke', 'delete']);

    // Verify full audit chain via API & service
    const verifyRes = await alice.get('/api/audit/verify');
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.valid).toBe(true);
    expect(verifyRes.body.totalEntries).toBe(7); // 1 login + 6 doc events

    // Non-owner cannot read audit log for Alice's doc
    expect((await bob.get(`/api/documents/${docId}/audit`)).status).toBe(403);
    expect((await bob.get(`/api/audit?documentId=${docId}`)).status).toBe(403);

    // HTTP mutations on audit endpoints are refused
    expect((await alice.delete('/api/audit')).status).toBe(405);
    expect((await alice.patch('/api/audit')).status).toBe(405);
    expect((await alice.put('/api/audit/1')).status).toBe(405);

    // Direct SQL mutations are blocked by append-only database triggers
    await expect(
      ctx.db.execute("UPDATE audit_logs SET action = 'view' WHERE seq = 1")
    ).rejects.toThrow(/append-only/i);

    await expect(ctx.db.execute('DELETE FROM audit_logs WHERE seq = 1')).rejects.toThrow(/append-only/i);

    // Confirm chain remains 100% valid
    const chainCheck = await verifyAuditChain(ctx.db);
    expect(chainCheck.valid).toBe(true);
  });

  it('G1/Session: logout invalidates server-side session immediately even if cookie is replayed', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    const loginRes = await alice
      .post('/api/auth/login')
      .send({ email: 'alice@test.local', password: 'Password123!' });
    expect(loginRes.status).toBe(200);

    const rawSetCookie = loginRes.headers['set-cookie'] as string | string[] | undefined;
    const setCookies = Array.isArray(rawSetCookie)
      ? rawSetCookie
      : rawSetCookie
        ? [rawSetCookie]
        : [];
    expect(setCookies.length).toBeGreaterThan(0);
    const capturedCookie = setCookies[0].split(';')[0];

    // Logout deletes session on server
    expect((await alice.post('/api/auth/logout')).status).toBe(200);

    // Replaying the previously valid session cookie must fail with 401
    const replayRes = await request(ctx.app)
      .get('/api/auth/me')
      .set('Cookie', [capturedCookie]);
    expect(replayRes.status).toBe(401);
  });

  it('G1/G5: audit endpoint scopes entries strictly to document owners and never leaks other users logs', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    const { agent: bob } = await registerAgent(ctx.app, 'bob@test.local', 'Bob');

    await alice.post('/api/auth/login').send({ email: 'alice@test.local', password: 'Password123!' });
    await bob.post('/api/auth/login').send({ email: 'bob@test.local', password: 'Password123!' });

    const bobUpload = await bob
      .post('/api/documents')
      .attach('file', Buffer.from('bobs-private-note'), 'bob-secret.txt');
    expect(bobUpload.status).toBe(201);

    const aliceAudit = await alice.get('/api/audit');
    expect(aliceAudit.status).toBe(200);
    const entries = aliceAudit.body.entries as Array<{ actorEmail: string; documentTitle: string | null }>;
    expect(entries).toHaveLength(1);
    expect(entries[0].actorEmail).toBe('alice@test.local');
    expect(entries.some((e) => e.actorEmail === 'bob@test.local')).toBe(false);
    expect(entries.some((e) => e.documentTitle === 'bob-secret.txt')).toBe(false);
  });

  it('G5: hash-chain verification detects tampering if triggers are bypassed by a privileged DB user', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    await alice.post('/api/auth/login').send({ email: 'alice@test.local', password: 'Password123!' });
    await alice.post('/api/documents').attach('file', Buffer.from('data'), 'doc1.txt');

    // Simulate privileged DBA bypassing triggers and altering an entry
    await ctx.db.execRaw('DROP TRIGGER prevent_audit_update');
    await ctx.db.execute("UPDATE audit_logs SET action = 'delete' WHERE seq = 1");

    const verification = await verifyAuditChain(ctx.db);
    expect(verification.valid).toBe(false);
    expect(verification.brokenAtSeq).toBe(1);
    expect(verification.reason).toMatch(/mismatch/i);
  });

  it('G3/XSS: SVG uploads are neutralized to text/plain on /view and oversized uploads are rejected with 413', async () => {
    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');

    const svgUpload = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('<svg onload="alert(1)"></svg>'), {
        filename: 'diagram.svg',
        contentType: 'image/svg+xml',
      });
    expect(svgUpload.status).toBe(201);

    const viewRes = await alice.get(`/api/documents/${svgUpload.body.document.id}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.headers['content-type']).toContain('text/plain');
    expect(viewRes.headers['x-content-type-options']).toBe('nosniff');

    // Oversized file (>10MB default) returns 413
    const oversized = Buffer.alloc(11 * 1024 * 1024, 'a');
    const bigRes = await alice
      .post('/api/documents')
      .attach('file', oversized, 'too-big.bin');
    expect(bigRes.status).toBe(413);
  });

  it('Users search & Denied Events: logs 403 denials for document owner and protects user search', async () => {
    expect((await request(ctx.app).get('/api/users/search?q=bob')).status).toBe(401);

    const { agent: alice } = await registerAgent(ctx.app, 'alice@test.local', 'Alice');
    const { agent: bob } = await registerAgent(ctx.app, 'bob@test.local', 'Bob');

    const searchRes = await alice.get('/api/users/search?q=bob');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.users).toHaveLength(1);
    expect(searchRes.body.users[0]).toEqual({
      id: expect.any(String),
      email: 'bob@test.local',
      name: 'Bob',
    });

    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('sensitive'), 'sensitive.txt');
    const docId = uploadRes.body.document.id as string;

    await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@test.local', permission: 'view' });

    // Bob's blocked download attempt returns 403 and records a denied event for Alice
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);

    const aliceAudit = await alice.get(`/api/documents/${docId}/audit`);
    expect(aliceAudit.status).toBe(200);
    expect(aliceAudit.body.deniedEvents).toHaveLength(1);
    expect(aliceAudit.body.deniedEvents[0].actorEmail).toBe('bob@test.local');
    expect(aliceAudit.body.deniedEvents[0].attemptedAction).toBe('download');

    // Bob still cannot read the document's audit trail
    expect((await bob.get(`/api/documents/${docId}/audit`)).status).toBe(403);
  });
});
