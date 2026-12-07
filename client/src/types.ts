export interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

export interface OwnedDocument {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Checksum: string;
  createdAt: string;
  activeSharesCount: number;
}

export interface SharedDocument {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  permission: 'view' | 'download';
  shareToken: string;
  sharedAt: string;
  ownerEmail: string;
  ownerName: string;
}

export interface ShareRecord {
  shareId: string;
  userId: string;
  email: string;
  name: string;
  permission: 'view' | 'download';
  shareToken: string;
  updatedAt: string;
}

export type AuditAction = 'login' | 'upload' | 'share' | 'revoke' | 'view' | 'download' | 'delete';

export interface AuditEntry {
  seq: number;
  id: string;
  actorId: string | null;
  actorEmail: string;
  action: AuditAction;
  documentId: string | null;
  documentTitle: string | null;
  targetUserId: string | null;
  targetEmail: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  prevHash: string;
  entryHash: string;
}

export interface AuditVerification {
  valid: boolean;
  totalEntries: number;
  brokenAtSeq?: number;
  reason?: string;
}
