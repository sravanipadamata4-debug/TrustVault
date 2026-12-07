import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { Database, DbExecutor } from '../db/database.js';
import { generateRandomToken, hashPassword, sha256Hex, verifyPassword } from '../security/crypto.js';
import { recordAuditEventInTx } from '../services/auditService.js';
import { requireAuth } from '../middleware/auth.js';

const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
});

// Precomputed dummy scrypt hash to prevent timing user enumeration on missing emails
const DUMMY_HASH =
  '00000000000000000000000000000000:' + '0'.repeat(128);

function setSessionCookie(res: Response, config: AppConfig, rawToken: string): void {
  res.cookie(config.cookieName, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    maxAge: config.sessionTtlMs,
    path: '/',
  });
}

async function createSession(
  tx: DbExecutor,
  userId: string,
  sessionTtlMs: number
): Promise<string> {
  const rawToken = generateRandomToken(32);
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionTtlMs).toISOString();

  await tx.execute(
    'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES ($1, $2, $3, $4, $5)',
    [crypto.randomUUID(), userId, tokenHash, expiresAt, now.toISOString()]
  );

  return rawToken;
}

export function createAuthRouter(db: Database, config: AppConfig): Router {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors });
        return;
      }

      const email = parsed.data.email.toLowerCase();
      const { name, password } = parsed.data;

      const existing = await db.queryOne<{ id: string }>(
        'SELECT id FROM users WHERE email = $1',
        [email]
      );
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }

      const userId = crypto.randomUUID();
      const passwordHash = await hashPassword(password);
      const createdAt = new Date().toISOString();

      // Security: Role is unconditionally 'user' for public registration; never trust client input.
      const rawToken = await db.transaction(async (tx) => {
        await tx.execute(
          'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
          [userId, email, name, passwordHash, 'user', createdAt]
        );
        return createSession(tx, userId, config.sessionTtlMs);
      });

      setSessionCookie(res, config, rawToken);
      res.status(201).json({
        user: { id: userId, email, name, role: 'user' as const },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Email and password are required' });
        return;
      }

      const email = parsed.data.email.toLowerCase();
      const { password } = parsed.data;

      const user = await db.queryOne<{
        id: string;
        email: string;
        name: string;
        password_hash: string;
        role: 'user' | 'admin';
      }>('SELECT id, email, name, password_hash, role FROM users WHERE email = $1', [email]);

      if (!user) {
        await verifyPassword(password, DUMMY_HASH);
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const valid = await verifyPassword(password, user.password_hash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const rawToken = await db.transaction(async (tx) => {
        const token = await createSession(tx, user.id, config.sessionTtlMs);
        await recordAuditEventInTx(tx, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'login',
          metadata: {
            ip: req.ip ?? null,
            userAgent: req.get('user-agent') ?? null,
          },
        });
        return token;
      });

      setSessionCookie(res, config, rawToken);
      res.json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      if (req.sessionId) {
        await db.execute('DELETE FROM sessions WHERE id = $1', [req.sessionId]);
      }
      res.clearCookie(config.cookieName, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isProduction,
        path: '/',
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
