import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DbExecutor } from '../db/database.js';
import type { AppConfig } from '../config.js';

export interface StoredFileMeta {
  storageDriver: 'db' | 'disk';
  storageKey: string | null;
}

export async function saveDocumentBytes(
  tx: DbExecutor,
  config: AppConfig,
  documentId: string,
  content: Buffer
): Promise<StoredFileMeta> {
  if (config.storageDriver === 'disk') {
    const storageKey = `${crypto.randomUUID()}.bin`;
    const resolvedDir = path.resolve(config.storageDir);
    await fs.mkdir(resolvedDir, { recursive: true });
    const targetPath = path.resolve(resolvedDir, storageKey);
    if (!targetPath.startsWith(resolvedDir + path.sep)) {
      throw new Error('Invalid storage path');
    }
    await fs.writeFile(targetPath, content);
    return { storageDriver: 'disk', storageKey };
  }

  await tx.execute(
    'INSERT INTO document_blobs (document_id, content) VALUES ($1, $2)',
    [documentId, content]
  );
  return { storageDriver: 'db', storageKey: null };
}

export async function readDocumentBytes(
  db: DbExecutor,
  config: AppConfig,
  doc: { id: string; storage_driver: string; storage_key: string | null }
): Promise<Buffer | null> {
  if (doc.storage_driver === 'disk') {
    if (!doc.storage_key) return null;
    const resolvedDir = path.resolve(config.storageDir);
    const targetPath = path.resolve(resolvedDir, path.basename(doc.storage_key));
    if (!targetPath.startsWith(resolvedDir + path.sep)) {
      throw new Error('Invalid storage key');
    }
    try {
      return await fs.readFile(targetPath);
    } catch {
      return null;
    }
  }

  const row = await db.queryOne<{ content: Buffer | Uint8Array }>(
    'SELECT content FROM document_blobs WHERE document_id = $1',
    [doc.id]
  );
  if (!row) return null;
  return Buffer.isBuffer(row.content) ? row.content : Buffer.from(row.content);
}

export async function purgeDocumentBytes(
  tx: DbExecutor,
  config: AppConfig,
  doc: { id: string; storage_driver: string; storage_key: string | null }
): Promise<void> {
  await tx.execute('DELETE FROM document_blobs WHERE document_id = $1', [doc.id]);

  if (doc.storage_driver === 'disk' && doc.storage_key) {
    const resolvedDir = path.resolve(config.storageDir);
    const targetPath = path.resolve(resolvedDir, path.basename(doc.storage_key));
    if (targetPath.startsWith(resolvedDir + path.sep)) {
      await fs.unlink(targetPath).catch(() => undefined);
    }
  }
}
