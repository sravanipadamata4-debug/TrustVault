import { Router } from 'express';
import type { Database } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import type { AuthUser } from '../security/authz.js';
import { verifyAuditChain, type AuditLogRow } from '../services/auditService.js';

function formatAuditRow(row: AuditLogRow) {
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(row.metadata) as Record<string, unknown>;
  } catch {
    metadata = {};
  }

  return {
    seq: Number(row.seq),
    id: row.id,
    actorId: row.actor_id,
    actorEmail: row.actor_email,
    action: row.action,
    documentId: row.document_id,
    documentTitle: row.document_title,
    targetUserId: row.target_user_id,
    targetEmail: row.target_email,
    metadata,
    createdAt: row.created_at,
    prevHash: row.prev_hash,
    entryHash: row.entry_hash,
  };
}

export function createAuditRouter(db: Database): Router {
  const router = Router();
  router.use(requireAuth);

  // Strictly refuse any non-GET methods across the entire audit namespace
  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).json({ error: 'Audit trail is strictly append-only; modifications are forbidden' });
      return;
    }
    next();
  });

  // List audit trail entries visible to caller:
  // - Admin: all entries
  // - Owner/User: entries for documents they own + their own login entries
  router.get('/', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const actionFilter = typeof req.query.action === 'string' && req.query.action.trim()
        ? req.query.action.trim()
        : null;
      const documentIdFilter = typeof req.query.documentId === 'string' && req.query.documentId.trim()
        ? req.query.documentId.trim()
        : null;
      const rawLimit = Number(req.query.limit ?? '200');
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 500) : 200;

      if (documentIdFilter && user.role !== 'admin') {
        const doc = await db.queryOne<{ owner_id: string }>(
          'SELECT owner_id FROM documents WHERE id = $1',
          [documentIdFilter]
        );
        if (!doc) {
          res.status(404).json({ error: 'Document not found' });
          return;
        }
        if (doc.owner_id !== user.id) {
          res.status(403).json({ error: 'Only the document owner or an admin can view its audit log' });
          return;
        }
      }

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (user.role !== 'admin') {
        params.push(user.id);
        const userParam = `$${params.length}`;
        conditions.push(
          `(a.document_id IN (SELECT d.id FROM documents d WHERE d.owner_id = ${userParam}) OR (a.document_id IS NULL AND a.actor_id = ${userParam}))`
        );
      }

      if (actionFilter) {
        params.push(actionFilter);
        conditions.push(`a.action = $${params.length}`);
      }

      if (documentIdFilter) {
        params.push(documentIdFilter);
        conditions.push(`a.document_id = $${params.length}`);
      }

      params.push(limit);
      const limitParam = `$${params.length}`;

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await db.query<AuditLogRow>(
        `SELECT a.seq, a.id, a.actor_id, a.actor_email, a.action, a.document_id, a.document_title,
                a.target_user_id, a.target_email, a.metadata, a.created_at, a.prev_hash, a.entry_hash
         FROM audit_logs a
         ${whereClause}
         ORDER BY a.seq DESC
         LIMIT ${limitParam}`,
        params
      );

      res.json({ entries: rows.map(formatAuditRow) });
    } catch (err) {
      next(err);
    }
  });

  // Document-specific audit trail (owner or admin only)
  router.get('/document/:documentId', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const documentId = String(req.params.documentId);

      const doc = await db.queryOne<{ id: string; owner_id: string }>(
        'SELECT id, owner_id FROM documents WHERE id = $1',
        [documentId]
      );

      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      if (user.role !== 'admin' && doc.owner_id !== user.id) {
        res.status(403).json({ error: 'Only the document owner or an admin can view its audit log' });
        return;
      }

      const rows = await db.query<AuditLogRow>(
        `SELECT seq, id, actor_id, actor_email, action, document_id, document_title,
                target_user_id, target_email, metadata, created_at, prev_hash, entry_hash
         FROM audit_logs
         WHERE document_id = $1
         ORDER BY seq DESC`,
        [documentId]
      );

      res.json({ entries: rows.map(formatAuditRow) });
    } catch (err) {
      next(err);
    }
  });

  // Cryptographic hash-chain integrity verification endpoint
  router.get('/verify', async (_req, res, next) => {
    try {
      const verification = await verifyAuditChain(db);
      res.json(verification);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
