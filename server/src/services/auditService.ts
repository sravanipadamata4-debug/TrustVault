import crypto from 'node:crypto';
import type { Database, DbExecutor } from '../db/database.js';
import { computeAuditEntryHash } from '../security/crypto.js';

export type AuditAction = 'login' | 'upload' | 'share' | 'revoke' | 'view' | 'download' | 'delete';

export interface AuditEntryInput {
  actorId: string | null;
  actorEmail: string;
  action: AuditAction;
  documentId?: string | null;
  documentTitle?: string | null;
  targetUserId?: string | null;
  targetEmail?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditLogRow {
  seq: number;
  id: string;
  actor_id: string | null;
  actor_email: string;
  action: AuditAction;
  document_id: string | null;
  document_title: string | null;
  target_user_id: string | null;
  target_email: string | null;
  metadata: string;
  created_at: string;
  prev_hash: string;
  entry_hash: string;
}

export interface AuditChainVerification {
  valid: boolean;
  totalEntries: number;
  brokenAtSeq?: number;
  reason?: string;
}

const GENESIS_HASH = 'GENESIS';

/**
 * Appends a single hash-chained audit entry within the provided transaction (or starts one).
 * On PostgreSQL, acquires an exclusive table lock inside the transaction to serialize
 * sequence numbering and hash chaining across concurrent requests.
 */
export async function recordAuditEventInTx(tx: DbExecutor, input: AuditEntryInput): Promise<AuditLogRow> {
  if (tx.dialect === 'postgres') {
    await tx.execRaw('LOCK TABLE audit_logs IN EXCLUSIVE MODE');
  }

  const latest = await tx.queryOne<{ seq: number | string; entry_hash: string }>(
    'SELECT seq, entry_hash FROM audit_logs ORDER BY seq DESC LIMIT 1'
  );

  const nextSeq = latest ? Number(latest.seq) + 1 : 1;
  const prevHash = latest ? latest.entry_hash : GENESIS_HASH;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const metadataJson = JSON.stringify(input.metadata ?? {});
  const documentId = input.documentId ?? null;
  const documentTitle = input.documentTitle ?? null;
  const targetUserId = input.targetUserId ?? null;
  const targetEmail = input.targetEmail ?? null;

  const entryHash = computeAuditEntryHash({
    seq: nextSeq,
    actorId: input.actorId,
    actorEmail: input.actorEmail,
    action: input.action,
    documentId,
    documentTitle,
    targetUserId,
    targetEmail,
    metadata: metadataJson,
    createdAt,
    prevHash,
  });

  await tx.execute(
    `INSERT INTO audit_logs (
      seq, id, actor_id, actor_email, action, document_id, document_title,
      target_user_id, target_email, metadata, created_at, prev_hash, entry_hash
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      nextSeq,
      id,
      input.actorId,
      input.actorEmail,
      input.action,
      documentId,
      documentTitle,
      targetUserId,
      targetEmail,
      metadataJson,
      createdAt,
      prevHash,
      entryHash,
    ]
  );

  return {
    seq: nextSeq,
    id,
    actor_id: input.actorId,
    actor_email: input.actorEmail,
    action: input.action,
    document_id: documentId,
    document_title: documentTitle,
    target_user_id: targetUserId,
    target_email: targetEmail,
    metadata: metadataJson,
    created_at: createdAt,
    prev_hash: prevHash,
    entry_hash: entryHash,
  };
}

export async function recordAuditEvent(db: Database, input: AuditEntryInput): Promise<AuditLogRow> {
  return db.transaction((tx) => recordAuditEventInTx(tx, input));
}

export async function verifyAuditChain(db: Database): Promise<AuditChainVerification> {
  const rows = await db.query<AuditLogRow>(
    'SELECT seq, id, actor_id, actor_email, action, document_id, document_title, target_user_id, target_email, metadata, created_at, prev_hash, entry_hash FROM audit_logs ORDER BY seq ASC'
  );

  let expectedPrevHash = GENESIS_HASH;
  let expectedSeq = 1;

  for (const row of rows) {
    const seq = Number(row.seq);
    if (seq !== expectedSeq) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtSeq: seq,
        reason: `Sequence gap detected: expected seq ${expectedSeq}, found ${seq}`,
      };
    }

    if (row.prev_hash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtSeq: seq,
        reason: `Previous hash mismatch at seq ${seq}`,
      };
    }

    const recomputed = computeAuditEntryHash({
      seq,
      actorId: row.actor_id,
      actorEmail: row.actor_email,
      action: row.action,
      documentId: row.document_id,
      documentTitle: row.document_title,
      targetUserId: row.target_user_id,
      targetEmail: row.target_email,
      metadata: row.metadata,
      createdAt: row.created_at,
      prevHash: row.prev_hash,
    });

    if (recomputed !== row.entry_hash) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtSeq: seq,
        reason: `Entry hash mismatch at seq ${seq} (record modified)`,
      };
    }

    expectedPrevHash = row.entry_hash;
    expectedSeq += 1;
  }

  return {
    valid: true,
    totalEntries: rows.length,
  };
}

export interface DeniedEventInput {
  actorId: string | null;
  actorEmail: string;
  attemptedAction: string;
  documentId?: string | null;
  documentTitle?: string | null;
  reason: string;
}

export interface DeniedEventRow {
  id: string;
  actor_id: string | null;
  actor_email: string;
  attempted_action: string;
  document_id: string | null;
  document_title: string | null;
  reason: string;
  created_at: string;
}

export async function recordDeniedEvent(db: Database, input: DeniedEventInput): Promise<void> {
  try {
    await db.execute(
      `INSERT INTO denied_events (
        id, actor_id, actor_email, attempted_action, document_id, document_title, reason, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        crypto.randomUUID(),
        input.actorId,
        input.actorEmail,
        input.attemptedAction,
        input.documentId ?? null,
        input.documentTitle ?? null,
        input.reason,
        new Date().toISOString(),
      ]
    );
  } catch {
    // Never let denied-event logging mask the 401/403 authorization refusal
  }
}
