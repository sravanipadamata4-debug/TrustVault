import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const expectedKey = Buffer.from(keyHex, 'hex');
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  if (expectedKey.length !== derivedKey.length) return false;

  return crypto.timingSafeEqual(expectedKey, derivedKey);
}

export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export interface AuditHashPayload {
  seq: number;
  actorId: string | null;
  actorEmail: string;
  action: string;
  documentId: string | null;
  documentTitle: string | null;
  targetUserId: string | null;
  targetEmail: string | null;
  metadata: string;
  createdAt: string;
  prevHash: string;
}

export function computeAuditEntryHash(payload: AuditHashPayload): string {
  const canonical = JSON.stringify([
    payload.seq,
    payload.actorId,
    payload.actorEmail,
    payload.action,
    payload.documentId,
    payload.documentTitle,
    payload.targetUserId,
    payload.targetEmail,
    payload.metadata,
    payload.createdAt,
    payload.prevHash,
  ]);
  return sha256Hex(canonical);
}
