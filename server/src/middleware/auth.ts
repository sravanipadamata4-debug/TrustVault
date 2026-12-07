import type { NextFunction, Request, Response } from 'express';
import type { AppConfig } from '../config.js';
import type { Database } from '../db/database.js';
import { sha256Hex } from '../security/crypto.js';
import type { AuthUser } from '../security/authz.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionId?: string;
    }
  }
}

export function attachAuthSession(db: Database, config: AppConfig) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawToken = req.cookies?.[config.cookieName];
      if (!rawToken || typeof rawToken !== 'string') {
        next();
        return;
      }

      const tokenHash = sha256Hex(rawToken);
      const nowIso = new Date().toISOString();

      const row = await db.queryOne<{
        session_id: string;
        expires_at: string;
        user_id: string;
        email: string;
        name: string;
        role: 'user' | 'admin';
      }>(
        `SELECT s.id AS session_id, s.expires_at, u.id AS user_id, u.email, u.name, u.role
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1`,
        [tokenHash]
      );

      if (!row) {
        res.clearCookie(config.cookieName, { path: '/' });
        next();
        return;
      }

      if (row.expires_at <= nowIso) {
        await db.execute('DELETE FROM sessions WHERE id = $1', [row.session_id]);
        res.clearCookie(config.cookieName, { path: '/' });
        next();
        return;
      }

      req.user = {
        id: row.user_id,
        email: row.email,
        name: row.name,
        role: row.role,
      };
      req.sessionId = row.session_id;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}
