import type { DbExecutor } from '../db/database.js';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

export interface DocumentRecord {
  id: string;
  owner_id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  storage_driver: string;
  storage_key: string | null;
  sha256_checksum: string;
  created_at: string;
  deleted_at: string | null;
}

export type EffectiveAccessLevel = 'owner' | 'admin' | 'download' | 'view';

export type AccessCheckResult =
  | {
      allowed: true;
      document: DocumentRecord;
      accessLevel: EffectiveAccessLevel;
      canView: boolean;
      canDownload: boolean;
      canManageShares: boolean;
      canDelete: boolean;
    }
  | {
      allowed: false;
      status: 403 | 404;
      reason: string;
    };

export async function resolveDocumentAccess(
  db: DbExecutor,
  documentId: string,
  user: AuthUser
): Promise<AccessCheckResult> {
  const doc = await db.queryOne<DocumentRecord>(
    `SELECT id, owner_id, title, original_filename, mime_type, size_bytes,
            storage_driver, storage_key, sha256_checksum, created_at, deleted_at
     FROM documents
     WHERE id = $1 AND deleted_at IS NULL`,
    [documentId]
  );

  if (!doc) {
    return { allowed: false, status: 404, reason: 'Document not found' };
  }

  if (doc.owner_id === user.id) {
    return {
      allowed: true,
      document: doc,
      accessLevel: 'owner',
      canView: true,
      canDownload: true,
      canManageShares: true,
      canDelete: true,
    };
  }

  if (user.role === 'admin') {
    return {
      allowed: true,
      document: doc,
      accessLevel: 'admin',
      canView: true,
      canDownload: true,
      canManageShares: true,
      canDelete: true,
    };
  }

  const share = await db.queryOne<{ permission: 'view' | 'download' }>(
    `SELECT permission
     FROM shares
     WHERE document_id = $1
       AND shared_with_user_id = $2
       AND revoked_at IS NULL`,
    [documentId, user.id]
  );

  if (!share) {
    return { allowed: false, status: 403, reason: 'You do not have access to this document' };
  }

  return {
    allowed: true,
    document: doc,
    accessLevel: share.permission,
    canView: true,
    canDownload: share.permission === 'download',
    canManageShares: false,
    canDelete: false,
  };
}

export async function resolveShareTokenAccess(
  db: DbExecutor,
  shareToken: string,
  user: AuthUser
): Promise<AccessCheckResult> {
  const row = await db.queryOne<{
    share_id: string;
    shared_with_user_id: string;
    permission: 'view' | 'download';
    revoked_at: string | null;
    doc_id: string;
    owner_id: string;
    title: string;
    original_filename: string;
    mime_type: string;
    size_bytes: number;
    storage_driver: string;
    storage_key: string | null;
    sha256_checksum: string;
    created_at: string;
    deleted_at: string | null;
  }>(
    `SELECT s.id AS share_id,
            s.shared_with_user_id,
            s.permission,
            s.revoked_at,
            d.id AS doc_id,
            d.owner_id,
            d.title,
            d.original_filename,
            d.mime_type,
            d.size_bytes,
            d.storage_driver,
            d.storage_key,
            d.sha256_checksum,
            d.created_at,
            d.deleted_at
     FROM shares s
     JOIN documents d ON d.id = s.document_id
     WHERE s.share_token = $1`,
    [shareToken]
  );

  if (!row || row.deleted_at !== null) {
    return { allowed: false, status: 404, reason: 'Share link not found' };
  }

  if (row.revoked_at !== null) {
    return { allowed: false, status: 403, reason: 'Access to this share link has been revoked' };
  }

  const document: DocumentRecord = {
    id: row.doc_id,
    owner_id: row.owner_id,
    title: row.title,
    original_filename: row.original_filename,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    storage_driver: row.storage_driver,
    storage_key: row.storage_key,
    sha256_checksum: row.sha256_checksum,
    created_at: row.created_at,
    deleted_at: row.deleted_at,
  };

  if (row.owner_id === user.id) {
    return {
      allowed: true,
      document,
      accessLevel: 'owner',
      canView: true,
      canDownload: true,
      canManageShares: true,
      canDelete: true,
    };
  }

  if (user.role === 'admin') {
    return {
      allowed: true,
      document,
      accessLevel: 'admin',
      canView: true,
      canDownload: true,
      canManageShares: true,
      canDelete: true,
    };
  }

  if (row.shared_with_user_id !== user.id) {
    return { allowed: false, status: 403, reason: 'This share link belongs to another user' };
  }

  return {
    allowed: true,
    document,
    accessLevel: row.permission,
    canView: true,
    canDownload: row.permission === 'download',
    canManageShares: false,
    canDelete: false,
  };
}
