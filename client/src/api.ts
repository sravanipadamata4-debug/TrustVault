import type {
  AuditEntry,
  AuditVerification,
  DeniedEvent,
  OwnedDocument,
  ShareRecord,
  SharedDocument,
  User,
  UserMatch,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  me: () => requestJson<{ user: User }>('/api/auth/me'),

  register: (payload: { name: string; email: string; password: string }) =>
    requestJson<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    requestJson<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  searchUsers: (query: string) =>
    requestJson<{ users: UserMatch[] }>(`/api/users/search?q=${encodeURIComponent(query)}`),

  listOwned: () => requestJson<{ documents: OwnedDocument[] }>('/api/documents/mine'),

  listSharedWithMe: () => requestJson<{ documents: SharedDocument[] }>('/api/documents/shared-with-me'),

  uploadDocumentWithProgress: (
    file: File,
    title: string | undefined,
    onProgress: (percent: number) => void
  ): Promise<{ document: OwnedDocument }> =>
    new Promise((resolve, reject) => {
      const form = new FormData();
      form.append('file', file);
      if (title?.trim()) {
        form.append('title', title.trim());
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/documents');
      xhr.withCredentials = true;

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as {
            document?: OwnedDocument;
            error?: string;
          };
          if (xhr.status >= 200 && xhr.status < 300 && parsed.document) {
            onProgress(100);
            resolve({ document: parsed.document });
          } else {
            reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(form);
    }),

  deleteDocument: (documentId: string) =>
    requestJson<{ ok: boolean }>(`/api/documents/${encodeURIComponent(documentId)}`, {
      method: 'DELETE',
    }),

  listShares: (documentId: string) =>
    requestJson<{ shares: ShareRecord[] }>(`/api/documents/${encodeURIComponent(documentId)}/shares`),

  shareDocument: (documentId: string, email: string, permission: 'view' | 'download') =>
    requestJson<{ share: ShareRecord }>(`/api/documents/${encodeURIComponent(documentId)}/shares`, {
      method: 'POST',
      body: JSON.stringify({ email, permission }),
    }),

  revokeShare: (documentId: string, userId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    ),

  getShareByToken: (token: string) =>
    requestJson<{
      document: {
        id: string;
        title: string;
        originalFilename: string;
        mimeType: string;
        sizeBytes: number;
        createdAt: string;
      };
      access: { level: string; canView: boolean; canDownload: boolean };
    }>(`/api/shares/${encodeURIComponent(token)}`),

  listAudit: (params?: { action?: string; documentId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.documentId) qs.set('documentId', params.documentId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ entries: AuditEntry[]; deniedEvents: DeniedEvent[] }>(`/api/audit${suffix}`);
  },

  getDocumentAudit: (documentId: string) =>
    requestJson<{ entries: AuditEntry[]; deniedEvents: DeniedEvent[] }>(
      `/api/documents/${encodeURIComponent(documentId)}/audit`
    ),

  verifyAuditChain: () => requestJson<AuditVerification>('/api/audit/verify'),
};
