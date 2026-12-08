import { Router } from 'express';
import type { AppConfig } from '../config.js';
import type { Database } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { resolveShareTokenAccess, type AuthUser } from '../security/authz.js';
import { recordAuditEvent, recordDeniedEvent } from '../services/auditService.js';
import { readDocumentBytes } from '../services/storageService.js';
import { sendAttachmentDocument, sendInlineDocument } from './documents.js';

export function createSharesRouter(db: Database, config: AppConfig): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/:token', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveShareTokenAccess(db, String(req.params.token), user);
      if (!access.allowed) {
        res.status(access.status).json({ error: access.reason });
        return;
      }

      res.setHeader('Cache-Control', 'no-store, private');
      res.json({
        document: {
          id: access.document.id,
          title: access.document.title,
          originalFilename: access.document.original_filename,
          mimeType: access.document.mime_type,
          sizeBytes: Number(access.document.size_bytes),
          createdAt: access.document.created_at,
        },
        access: {
          level: access.accessLevel,
          canView: access.canView,
          canDownload: access.canDownload,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:token/view', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveShareTokenAccess(db, String(req.params.token), user);
      if (!access.allowed) {
        if (access.status === 403) {
          await recordDeniedEvent(db, {
            actorId: user.id,
            actorEmail: user.email,
            attemptedAction: 'view',
            reason: access.reason,
          });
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
        metadata: { accessLevel: access.accessLevel, via: 'share_token' },
      });

      sendInlineDocument(res, bytes, access.document.mime_type, access.document.original_filename);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:token/download', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const access = await resolveShareTokenAccess(db, String(req.params.token), user);
      if (!access.allowed) {
        if (access.status === 403) {
          await recordDeniedEvent(db, {
            actorId: user.id,
            actorEmail: user.email,
            attemptedAction: 'download',
            reason: access.reason,
          });
        }
        res.status(access.status).json({ error: access.reason });
        return;
      }

      if (!access.canDownload) {
        const reason = 'Download permission required; you only have view access';
        await recordDeniedEvent(db, {
          actorId: user.id,
          actorEmail: user.email,
          attemptedAction: 'download',
          documentId: access.document.id,
          documentTitle: access.document.title,
          reason,
        });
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
        metadata: { accessLevel: access.accessLevel, via: 'share_token' },
      });

      sendAttachmentDocument(res, bytes, access.document.mime_type, access.document.original_filename);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
