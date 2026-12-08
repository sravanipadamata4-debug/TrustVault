import path from 'node:path';
import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { Database } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import {
  resolveDocumentAccess,
  type AccessCheckResult,
  type AuthUser,
} from '../security/authz.js';
import { generateRandomToken, sha256Hex } from '../security/crypto.js';
import {
  recordAuditEvent,
  recordAuditEventInTx,
  recordDeniedEvent,
  type DeniedEventRow,
} from '../services/auditService.js';
import {
  purgeDocumentBytes,
  readDocumentBytes,
  saveDocumentBytes,
} from '../services/storageService.js';

const shareSchema = z.object({
  email: z.string().trim().email().max(255),
  permission: z.enum(['view', 'download']),
});

const revokeSchema = z.object({
  userId: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
}).refine((data) => Boolean(data.userId || data.email), {
  message: 'Either userId or email is required',
});

const DANGEROUS_INLINE_MIMES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'text/xml',
  'application/xml',
]);

const SAFE_PREVIEW_MIMES = new Set([
  'text/plain',
  'text/csv',
  'application/json',
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]);

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || 'document');
  const cleaned = base.replace(/[\r\n"\\/\x00-\x1f\x7f]/g, '_').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'document';
}

export function resolveSafeViewMime(rawMime: string, filename: string): string {
  const normalized = (rawMime || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  if (DANGEROUS_INLINE_MIMES.has(normalized)) {
    return 'text/plain; charset=utf-8';
  }
  if (normalized === 'text/markdown' || filename.toLowerCase().endsWith('.md')) {
    return 'text/plain; charset=utf-8';
  }
  if (normalized.startsWith('text/')) {
    return `${normalized}; charset=utf-8`;
  }
  if (SAFE_PREVIEW_MIMES.has(normalized)) {
    return normalized;
  }
  return 'application/octet-stream';
}

export function sendInlineDocument(
  res: Response,
  bytes: Buffer,
  mimeType: string,
  originalFilename: string
): void {
  const safeName = sanitizeFilename(originalFilename);
  const safeMime = resolveSafeViewMime(mimeType, safeName);

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  if (safeMime !== 'application/pdf') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  }
  res.setHeader('Content-Type', safeMime);
  res.status(200).send(bytes);
}

export function sendAttachmentDocument(
  res: Response,
  bytes: Buffer,
  mimeType: string,
  originalFilename: string
): void {
  const safeName = sanitizeFilename(originalFilename);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.status(200).send(bytes);
}

async function recordDocDenial(
  db: Database,
  user: AuthUser,
  attemptedAction: string,
  documentId: string,
  reason: string,
  knownTitle?: string
): Promise<void> {
  let title = knownTitle ?? null;
  if (!title) {
    const row = await db.queryOne<{ title: string }>('SELECT title FROM documents WHERE id = $1', [
      documentId,
    ]);
    title = row?.title ?? null;
  }
  await recordDeniedEvent(db, {
    actorId: user.id,
    actorEmail: user.email,
    attemptedAction,
    documentId,
    documentTitle: title,
    reason,
  });
}

function authorizeOrRespond(
  res: Response,
  access: AccessCheckResult
): access is Extract<AccessCheckResult, { allowed: true }> {
  if (!access.allowed) {
    res.status(access.status).json({ error: access.reason });
    return false;
  }
  return true;
}

export function createDocumentsRouter(db: Database, config: AppConfig): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadBytes },
  });

  router.use(requireAuth);

  // List documents owned by current user
  router.get('/mine', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const rows = await db.query<{
        id: string;
        title: string;
        original_filename: string;
        mime_type: string;
        size_bytes: number;
        sha256_checksum: string;
        created_at: string;
        active_shares_count: number | string;
      }>(
        `SELECT d.id, d.title, d.original_filename, d.mime_type, d.size_bytes,
                d.sha256_checksum, d.created_at,
                COUNT(s.id) AS active_shares_count
         FROM documents d
         LEFT JOIN shares s ON s.document_id = d.id AND s.revoked_at IS NULL
         WHERE d.owner_id = $1 AND d.deleted_at IS NULL
         GROUP BY d.id
         ORDER BY d.created_at DESC`,
        [user.id]
      );

      res.json({
        documents: rows.map((row) => ({
          id: row.id,
          title: row.title,
          originalFilename: row.original_filename,
          mimeType: row.mime_type,
          sizeBytes: Number(row.size_bytes),
          sha256Checksum: row.sha256_checksum,
          createdAt: row.created_at,
          activeSharesCount: Number(row.active_shares_count),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // List documents actively shared with current user
  router.get('/shared-with-me', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const rows = await db.query<{
        id: string;
        title: string;
        original_filename: string;
        mime_type: string;
        size_bytes: number;
        created_at: string;
        permission: 'view' | 'download';
        share_token: string;
        shared_at: string;
        owner_email: string;
        owner_name: string;
      }>(
        `SELECT d.id, d.title, d.original_filename, d.mime_type, d.size_bytes, d.created_at,
                s.permission, s.share_token, s.updated_at AS shared_at,
                u.email AS owner_email, u.name AS owner_name
         FROM shares s
         JOIN documents d ON d.id = s.document_id
         JOIN users u ON u.id = d.owner_id
         WHERE s.shared_with_user_id = $1
           AND s.revoked_at IS NULL
           AND d.deleted_at IS NULL
         ORDER BY s.updated_at DESC`,
        [user.id]
      );

      res.json({
        documents: rows.map((row) => ({
          id: row.id,
          title: row.title,
          originalFilename: row.original_filename,
          mimeType: row.mime_type,
          sizeBytes: Number(row.size_bytes),
          createdAt: row.created_at,
          permission: row.permission,
          shareToken: row.share_token,
          sharedAt: row.shared_at,
          ownerEmail: row.owner_email,
          ownerName: row.owner_name,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Upload a new private document
  router.post('/', upload.single('file'), async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      if (!req.file) {
        res.status(400).json({ error: 'A file upload in field "file" is required' });
        return;
      }

      const safeFilename = sanitizeFilename(req.file.originalname);
      const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const title = (rawTitle || safeFilename).slice(0, 180);
      const mimeType = req.file.mimetype || 'application/octet-stream';
      const sizeBytes = req.file.size;
      const checksum = sha256Hex(req.file.buffer);
      const documentId = crypto.randomUUID();
      const createdAt = new Date().toISOString();

      await db.transaction(async (tx) => {
        const stored = await (async () => {
          // Insert document row first so FK from document_blobs succeeds
          await tx.execute(
            `INSERT INTO documents (
              id, owner_id, title, original_filename, mime_type, size_bytes,
              storage_driver, storage_key, sha256_checksum, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              documentId,
              user.id,
              title,
              safeFilename,
              mimeType,
              sizeBytes,
              config.storageDriver,
              null,
              checksum,
              createdAt,
            ]
          );

          return saveDocumentBytes(tx, config, documentId, req.file!.buffer);
        })();

        if (stored.storageKey) {
          await tx.execute('UPDATE documents SET storage_key = $1 WHERE id = $2', [
            stored.storageKey,
            documentId,
          ]);
        }

        await recordAuditEventInTx(tx, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'upload',
          documentId,
          documentTitle: title,
          metadata: {
            originalFilename: safeFilename,
            mimeType,
            sizeBytes,
            sha256Checksum: checksum,
          },
        });
      });

      res.status(201).json({
        document: {
          id: documentId,
          title,
          originalFilename: safeFilename,
          mimeType,
          sizeBytes,
          sha256Checksum: checksum,
          createdAt,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Get document metadata and caller capabilities
  router.get('/:id', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveDocumentAccess(db, String(req.params.id), user);
      if (!authorizeOrRespond(res, access)) return;

      const owner = await db.queryOne<{ email: string; name: string }>(
        'SELECT email, name FROM users WHERE id = $1',
        [access.document.owner_id]
      );

      let shares: Array<{
        shareId: string;
        userId: string;
        email: string;
        name: string;
        permission: 'view' | 'download';
        shareToken: string;
        updatedAt: string;
      }> = [];

      if (access.canManageShares) {
        const shareRows = await db.query<{
          id: string;
          shared_with_user_id: string;
          email: string;
          name: string;
          permission: 'view' | 'download';
          share_token: string;
          updated_at: string;
        }>(
          `SELECT s.id, s.shared_with_user_id, u.email, u.name, s.permission, s.share_token, s.updated_at
           FROM shares s
           JOIN users u ON u.id = s.shared_with_user_id
           WHERE s.document_id = $1 AND s.revoked_at IS NULL
           ORDER BY s.updated_at DESC`,
          [access.document.id]
        );
        shares = shareRows.map((row) => ({
          shareId: row.id,
          userId: row.shared_with_user_id,
          email: row.email,
          name: row.name,
          permission: row.permission,
          shareToken: row.share_token,
          updatedAt: row.updated_at,
        }));
      }

      res.setHeader('Cache-Control', 'no-store, private');
      res.json({
        document: {
          id: access.document.id,
          title: access.document.title,
          originalFilename: access.document.original_filename,
          mimeType: access.document.mime_type,
          sizeBytes: Number(access.document.size_bytes),
          sha256Checksum: access.document.sha256_checksum,
          createdAt: access.document.created_at,
          ownerEmail: owner?.email ?? null,
          ownerName: owner?.name ?? null,
        },
        access: {
          level: access.accessLevel,
          canView: access.canView,
          canDownload: access.canDownload,
          canManageShares: access.canManageShares,
          canDelete: access.canDelete,
        },
        shares: access.canManageShares ? shares : undefined,
      });
    } catch (err) {
      next(err);
    }
  });

  // View document inline (allowed for owner, admin, view, download)
  router.get('/:id/view', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveDocumentAccess(db, String(req.params.id), user);
      if (!access.allowed) {
        if (access.status === 403) {
          await recordDocDenial(db, user, 'view', String(req.params.id), access.reason);
        }
        res.status(access.status).json({ error: access.reason });
        return;
      }

      const bytes = await readDocumentBytes(db, config, access.document);
      if (!bytes) {
        res.status(404).json({ error: 'Document content not found' });
        return;
      }

      await recordAuditEvent(db, {
        actorId: user.id,
        actorEmail: user.email,
        action: 'view',
        documentId: access.document.id,
        documentTitle: access.document.title,
        metadata: { accessLevel: access.accessLevel, via: 'document_id' },
      });

      sendInlineDocument(res, bytes, access.document.mime_type, access.document.original_filename);
    } catch (err) {
      next(err);
    }
  });

  // Download document as attachment (ONLY owner, admin, or download permission)
  router.get('/:id/download', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveDocumentAccess(db, String(req.params.id), user);
      if (!access.allowed) {
        if (access.status === 403) {
          await recordDocDenial(db, user, 'download', String(req.params.id), access.reason);
        }
        res.status(access.status).json({ error: access.reason });
        return;
      }

      if (!access.canDownload) {
        const reason = 'Download permission required; you only have view access';
        await recordDocDenial(db, user, 'download', access.document.id, reason, access.document.title);
        res.status(403).json({ error: reason });
        return;
      }

      const bytes = await readDocumentBytes(db, config, access.document);
      if (!bytes) {
        res.status(404).json({ error: 'Document content not found' });
        return;
      }

      await recordAuditEvent(db, {
        actorId: user.id,
        actorEmail: user.email,
        action: 'download',
        documentId: access.document.id,
        documentTitle: access.document.title,
        metadata: { accessLevel: access.accessLevel, via: 'document_id' },
      });

      sendAttachmentDocument(res, bytes, access.document.mime_type, access.document.original_filename);
    } catch (err) {
      next(err);
    }
  });

  // List active shares (owner or admin only)
  router.get('/:id/shares', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveDocumentAccess(db, String(req.params.id), user);
      if (!authorizeOrRespond(res, access)) return;

      if (!access.canManageShares) {
        res.status(403).json({ error: 'Only the document owner or an admin can view sharing settings' });
        return;
      }

      const rows = await db.query<{
        id: string;
        shared_with_user_id: string;
        email: string;
        name: string;
        permission: 'view' | 'download';
        share_token: string;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT s.id, s.shared_with_user_id, u.email, u.name, s.permission, s.share_token, s.created_at, s.updated_at
         FROM shares s
         JOIN users u ON u.id = s.shared_with_user_id
         WHERE s.document_id = $1 AND s.revoked_at IS NULL
         ORDER BY s.updated_at DESC`,
        [access.document.id]
      );

      res.json({
        shares: rows.map((row) => ({
          shareId: row.id,
          userId: row.shared_with_user_id,
          email: row.email,
          name: row.name,
          permission: row.permission,
          shareToken: row.share_token,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Grant or update share permission (owner or admin only)
  router.post('/:id/shares', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveDocumentAccess(db, String(req.params.id), user);
      if (!authorizeOrRespond(res, access)) return;

      if (!access.canManageShares) {
        const reason = 'Only the document owner or an admin can share this document';
        await recordDocDenial(db, user, 'share', access.document.id, reason, access.document.title);
        res.status(403).json({ error: reason });
        return;
      }

      const parsed = shareSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid recipient email and permission (view or download) are required' });
        return;
      }

      const targetEmail = parsed.data.email.toLowerCase();
      const { permission } = parsed.data;

      const targetUser = await db.queryOne<{ id: string; email: string; name: string }>(
        'SELECT id, email, name FROM users WHERE email = $1',
        [targetEmail]
      );

      if (!targetUser) {
        res.status(404).json({ error: 'No user found with that email address' });
        return;
      }

      if (targetUser.id === access.document.owner_id) {
        res.status(400).json({ error: 'The document owner already has full access' });
        return;
      }

      const nowIso = new Date().toISOString();
      const newShareToken = generateRandomToken(32);

      const shareId = await db.transaction(async (tx) => {
        const existing = await tx.queryOne<{ id: string }>(
          'SELECT id FROM shares WHERE document_id = $1 AND shared_with_user_id = $2',
          [access.document.id, targetUser.id]
        );

        let id: string;
        if (existing) {
          id = existing.id;
          // Rotate share_token on re-share so any previously revoked token stays permanently dead
          await tx.execute(
            `UPDATE shares
             SET permission = $1,
                 granted_by_user_id = $2,
                 share_token = $3,
                 updated_at = $4,
                 revoked_at = NULL,
                 revoked_by_user_id = NULL
             WHERE id = $5`,
            [permission, user.id, newShareToken, nowIso, id]
          );
        } else {
          id = crypto.randomUUID();
          await tx.execute(
            `INSERT INTO shares (
              id, document_id, shared_with_user_id, granted_by_user_id,
              permission, share_token, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [id, access.document.id, targetUser.id, user.id, permission, newShareToken, nowIso, nowIso]
          );
        }

        await recordAuditEventInTx(tx, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'share',
          documentId: access.document.id,
          documentTitle: access.document.title,
          targetUserId: targetUser.id,
          targetEmail: targetUser.email,
          metadata: { permission },
        });

        return id;
      });

      res.status(201).json({
        share: {
          shareId,
          userId: targetUser.id,
          email: targetUser.email,
          name: targetUser.name,
          permission,
          shareToken: newShareToken,
          updatedAt: nowIso,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Revoke a user's access by userId (owner or admin only)
  router.delete('/:id/shares/:userId', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveDocumentAccess(db, String(req.params.id), user);
      if (!authorizeOrRespond(res, access)) return;

      if (!access.canManageShares) {
        const reason = 'Only the document owner or an admin can revoke access';
        await recordDocDenial(db, user, 'revoke', access.document.id, reason, access.document.title);
        res.status(403).json({ error: reason });
        return;
      }

      const targetUserId = String(req.params.userId);
      const revoked = await revokeShareForUser(db, access.document, user, targetUserId);
      if (!revoked) {
        res.status(404).json({ error: 'Active share for that user not found' });
        return;
      }

      res.json({ ok: true, revokedUserId: targetUserId });
    } catch (err) {
      next(err);
    }
  });

  // Revoke a user's access by userId or email (owner or admin only)
  router.post('/:id/revoke', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveDocumentAccess(db, String(req.params.id), user);
      if (!authorizeOrRespond(res, access)) return;

      if (!access.canManageShares) {
        const reason = 'Only the document owner or an admin can revoke access';
        await recordDocDenial(db, user, 'revoke', access.document.id, reason, access.document.title);
        res.status(403).json({ error: reason });
        return;
      }

      const parsed = revokeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Provide userId or email to revoke' });
        return;
      }

      let targetUserId = parsed.data.userId;
      if (!targetUserId && parsed.data.email) {
        const target = await db.queryOne<{ id: string }>(
          'SELECT id FROM users WHERE email = $1',
          [parsed.data.email.toLowerCase()]
        );
        if (!target) {
          res.status(404).json({ error: 'User not found' });
          return;
        }
        targetUserId = target.id;
      }

      const revoked = await revokeShareForUser(db, access.document, user, targetUserId!);
      if (!revoked) {
        res.status(404).json({ error: 'Active share for that user not found' });
        return;
      }

      res.json({ ok: true, revokedUserId: targetUserId });
    } catch (err) {
      next(err);
    }
  });

  // Get per-document audit trail (owner or admin only)
  router.get('/:id/audit', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const documentId = String(req.params.id);

      const doc = await db.queryOne<{ id: string; owner_id: string; title: string }>(
        'SELECT id, owner_id, title FROM documents WHERE id = $1',
        [documentId]
      );

      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      if (user.role !== 'admin' && doc.owner_id !== user.id) {
        const reason = 'Only the document owner or an admin can view its audit log';
        await recordDocDenial(db, user, 'audit', doc.id, reason, doc.title);
        res.status(403).json({ error: reason });
        return;
      }

      const rows = await db.query<{
        seq: number;
        id: string;
        actor_id: string | null;
        actor_email: string;
        action: string;
        document_id: string | null;
        document_title: string | null;
        target_user_id: string | null;
        target_email: string | null;
        metadata: string;
        created_at: string;
        prev_hash: string;
        entry_hash: string;
      }>(
        `SELECT seq, id, actor_id, actor_email, action, document_id, document_title,
                target_user_id, target_email, metadata, created_at, prev_hash, entry_hash
         FROM audit_logs
         WHERE document_id = $1
         ORDER BY seq DESC`,
        [documentId]
      );

      const deniedRows = await db.query<DeniedEventRow>(
        `SELECT id, actor_id, actor_email, attempted_action, document_id, document_title, reason, created_at
         FROM denied_events
         WHERE document_id = $1
         ORDER BY created_at DESC`,
        [documentId]
      );

      res.json({
        entries: rows.map((row) => {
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
        }),
        deniedEvents: deniedRows.map((d) => ({
          id: d.id,
          actorId: d.actor_id,
          actorEmail: d.actor_email,
          attemptedAction: d.attempted_action,
          documentId: d.document_id,
          documentTitle: d.document_title,
          reason: d.reason,
          createdAt: d.created_at,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Delete document (owner or admin only)
  router.delete('/:id', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveDocumentAccess(db, String(req.params.id), user);
      if (!authorizeOrRespond(res, access)) return;

      if (!access.canDelete) {
        const reason = 'Only the document owner or an admin can delete this document';
        await recordDocDenial(db, user, 'delete', access.document.id, reason, access.document.title);
        res.status(403).json({ error: reason });
        return;
      }

      const nowIso = new Date().toISOString();

      await db.transaction(async (tx) => {
        await tx.execute('UPDATE documents SET deleted_at = $1 WHERE id = $2', [
          nowIso,
          access.document.id,
        ]);

        await tx.execute(
          `UPDATE shares
           SET revoked_at = $1, revoked_by_user_id = $2, updated_at = $1
           WHERE document_id = $3 AND revoked_at IS NULL`,
          [nowIso, user.id, access.document.id]
        );

        await purgeDocumentBytes(tx, config, access.document);

        await recordAuditEventInTx(tx, {
          actorId: user.id,
          actorEmail: user.email,
          action: 'delete',
          documentId: access.document.id,
          documentTitle: access.document.title,
          metadata: { originalFilename: access.document.original_filename },
        });
      });

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

async function revokeShareForUser(
  db: Database,
  document: { id: string; title: string },
  actor: AuthUser,
  targetUserId: string
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const activeShare = await tx.queryOne<{
      id: string;
      permission: 'view' | 'download';
      target_email: string;
    }>(
      `SELECT s.id, s.permission, u.email AS target_email
       FROM shares s
       JOIN users u ON u.id = s.shared_with_user_id
       WHERE s.document_id = $1 AND s.shared_with_user_id = $2 AND s.revoked_at IS NULL`,
      [document.id, targetUserId]
    );

    if (!activeShare) {
      return false;
    }

    const nowIso = new Date().toISOString();
    const deadToken = `revoked_${generateRandomToken(24)}`;

    await tx.execute(
      `UPDATE shares
       SET revoked_at = $1,
           revoked_by_user_id = $2,
           updated_at = $1,
           share_token = $3
       WHERE id = $4`,
      [nowIso, actor.id, deadToken, activeShare.id]
    );

    await recordAuditEventInTx(tx, {
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'revoke',
      documentId: document.id,
      documentTitle: document.title,
      targetUserId,
      targetEmail: activeShare.target_email,
      metadata: { previousPermission: activeShare.permission },
    });

    return true;
  });
}
