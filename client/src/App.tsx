import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Download,
  Eye,
  FileText,
  FolderLock,
  History,
  LogOut,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api } from './api';
import { AuditPanel } from './components/AuditPanel';
import { AuthScreen } from './components/AuthScreen';
import { DocumentViewerModal } from './components/DocumentViewerModal';
import { ShareModal } from './components/ShareModal';
import type { OwnedDocument, SharedDocument, User } from './types';

type Tab = 'owned' | 'shared' | 'audit';

interface ViewerState {
  title: string;
  mimeType: string;
  viewUrl: string;
  downloadUrl?: string;
  canDownload: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getShareTokenFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/share\/([a-zA-Z0-9_-]+)$/);
  return match ? match[1] : null;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('owned');

  const [ownedDocs, setOwnedDocs] = useState<OwnedDocument[]>([]);
  const [sharedDocs, setSharedDocs] = useState<SharedDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const [uploadTitle, setUploadTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [shareTarget, setShareTarget] = useState<OwnedDocument | null>(null);
  const [auditTarget, setAuditTarget] = useState<OwnedDocument | null>(null);

  const [pendingShareToken, setPendingShareToken] = useState<string | null>(() => getShareTokenFromUrl());
  const [tokenError, setTokenError] = useState<string | null>(null);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  async function refreshDocuments() {
    if (!user) return;
    setLoadingDocs(true);
    setBannerError(null);
    try {
      const [ownedRes, sharedRes] = await Promise.all([
        api.listOwned(),
        api.listSharedWithMe(),
      ]);
      setOwnedDocs(ownedRes.documents);
      setSharedDocs(sharedRes.documents);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to load documents');
    } finally {
      setLoadingDocs(false);
    }
  }

  useEffect(() => {
    if (user) {
      refreshDocuments();
    }
  }, [user]);

  useEffect(() => {
    if (!user || !pendingShareToken) return;
    const token = pendingShareToken;
    setTokenError(null);

    api
      .getShareByToken(token)
      .then((res) => {
        setViewer({
          title: res.document.title,
          mimeType: res.document.mimeType,
          viewUrl: `/api/shares/${encodeURIComponent(token)}/view`,
          downloadUrl: res.access.canDownload
            ? `/api/shares/${encodeURIComponent(token)}/download`
            : undefined,
          canDownload: res.access.canDownload,
        });
        setPendingShareToken(null);
        window.history.replaceState({}, '', '/');
      })
      .catch((err) => {
        setTokenError(err instanceof Error ? err.message : 'Share link denied');
        setPendingShareToken(null);
        window.history.replaceState({}, '', '/');
      });
  }, [user, pendingShareToken]);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await api.uploadDocument(selectedFile, uploadTitle);
      setUploadTitle('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setBannerSuccess('Document uploaded privately. Only you can access it until shared.');
      await refreshDocuments();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(doc: OwnedDocument) {
    if (!window.confirm(`Delete "${doc.title}"? Its file contents will be purged and all shares revoked.`)) {
      return;
    }
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await api.deleteDocument(doc.id);
      setBannerSuccess(`Deleted "${doc.title}". Audit history remains preserved.`);
      await refreshDocuments();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to delete document');
    }
  }

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    setUser(null);
    setOwnedDocs([]);
    setSharedDocs([]);
    setViewer(null);
  }

  if (checkingAuth) {
    return (
      <div className="auth-wrapper">
        <div style={{ color: '#e2e8f0', fontWeight: 600 }}>Loading TrustVault...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(u) => setUser(u)}
        notice={
          pendingShareToken
            ? 'Sign in with the recipient account to open this protected share link.'
            : null
        }
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-badge">
              <ShieldCheck size={19} />
            </div>
            <span>TrustVault</span>
          </div>

          <nav className="nav-tabs" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'owned' ? 'active' : ''}`}
              onClick={() => setActiveTab('owned')}
            >
              <FolderLock size={15} /> My Documents ({ownedDocs.length})
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'shared' ? 'active' : ''}`}
              onClick={() => setActiveTab('shared')}
            >
              <Users size={15} /> Shared With Me ({sharedDocs.length})
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'audit' ? 'active' : ''}`}
              onClick={() => setActiveTab('audit')}
            >
              <History size={15} /> Audit Trail
            </button>
          </nav>

          <div className="user-menu">
            <div className="user-pill">
              <span>{user.email}</span>
              {user.role === 'admin' && <span className="role-chip">Admin</span>}
            </div>
            <button type="button" className="btn btn-ghost-light btn-sm" onClick={handleLogout}>
              <LogOut size={14} /> Log Out
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {tokenError && (
          <div className="alert alert-error">
            <span>Share link refused by server: {tokenError}</span>
          </div>
        )}
        {bannerError && <div className="alert alert-error">{bannerError}</div>}
        {bannerSuccess && <div className="alert alert-success">{bannerSuccess}</div>}

        {activeTab === 'owned' && (
          <div style={{ display: 'grid', gap: '1.25rem' }}>
            <section className="card">
              <div className="card-header" style={{ marginBottom: '0.75rem' }}>
                <div>
                  <h2 className="card-title">
                    <Upload size={18} /> Upload Confidential Document
                  </h2>
                  <p className="subtitle">
                    Uploaded files are private by default and stored off-webroot behind server-side authorization.
                  </p>
                </div>
              </div>

              <form className="upload-bar" onSubmit={handleUpload}>
                <div>
                  <label className="field-label" htmlFor="upload-file">
                    Select File (max 10 MB)
                  </label>
                  <input
                    id="upload-file"
                    ref={fileInputRef}
                    className="input"
                    type="file"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    required
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="upload-title">
                    Document Title (optional)
                  </label>
                  <input
                    id="upload-title"
                    className="input"
                    type="text"
                    placeholder="e.g. Q4 Board Memo"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-primary" disabled={uploading || !selectedFile}>
                  <Upload size={15} /> {uploading ? 'Uploading...' : 'Upload Private'}
                </button>
              </form>
            </section>

            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <FileText size={18} /> My Documents
                  </h2>
                  <p className="subtitle">
                    Documents you own. Only you can share, revoke, delete, or read their audit history.
                  </p>
                </div>
              </div>

              {loadingDocs ? (
                <div className="empty-state">Loading documents...</div>
              ) : ownedDocs.length === 0 ? (
                <div className="empty-state">You have not uploaded any documents yet.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Document</th>
                        <th>Size</th>
                        <th>Sharing</th>
                        <th>Uploaded</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ownedDocs.map((doc) => (
                        <tr key={doc.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{doc.title}</div>
                            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                              {doc.originalFilename} · <span className="mono">{doc.id.slice(0, 8)}…</span>
                            </div>
                          </td>
                          <td>{formatBytes(doc.sizeBytes)}</td>
                          <td>
                            {doc.activeSharesCount === 0 ? (
                              <span className="badge badge-slate">Private</span>
                            ) : (
                              <span className="badge badge-blue">
                                {doc.activeSharesCount} {doc.activeSharesCount === 1 ? 'recipient' : 'recipients'}
                              </span>
                            )}
                          </td>
                          <td style={{ fontSize: '0.82rem', color: '#475569' }}>
                            {new Date(doc.createdAt).toLocaleString()}
                          </td>
                          <td>
                            <div className="actions-row">
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() =>
                                  setViewer({
                                    title: doc.title,
                                    mimeType: doc.mimeType,
                                    viewUrl: `/api/documents/${encodeURIComponent(doc.id)}/view`,
                                    downloadUrl: `/api/documents/${encodeURIComponent(doc.id)}/download`,
                                    canDownload: true,
                                  })
                                }
                              >
                                <Eye size={13} /> View
                              </button>
                              <a
                                className="btn btn-sm"
                                href={`/api/documents/${encodeURIComponent(doc.id)}/download`}
                                style={{ textDecoration: 'none' }}
                              >
                                <Download size={13} /> Download
                              </a>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => setShareTarget(doc)}
                              >
                                <Share2 size={13} /> Share
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setAuditTarget(doc)}
                              >
                                <History size={13} /> Audit
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleDelete(doc)}
                              >
                                <Trash2 size={13} /> Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'shared' && (
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Users size={18} /> Shared With Me
                </h2>
                <p className="subtitle">
                  Documents actively shared with your account. Revoked documents disappear immediately.
                </p>
              </div>
            </div>

            {loadingDocs ? (
              <div className="empty-state">Loading shared documents...</div>
            ) : sharedDocs.length === 0 ? (
              <div className="empty-state">No documents are currently shared with you.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>Owner</th>
                      <th>Permission</th>
                      <th>Size</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sharedDocs.map((doc) => (
                      <tr key={doc.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{doc.title}</div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                            {doc.originalFilename}
                          </div>
                        </td>
                        <td>
                          <div>{doc.ownerName}</div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{doc.ownerEmail}</div>
                        </td>
                        <td>
                          {doc.permission === 'download' ? (
                            <span className="badge badge-green">Can Download</span>
                          ) : (
                            <span className="badge badge-amber">View Only</span>
                          )}
                        </td>
                        <td>{formatBytes(doc.sizeBytes)}</td>
                        <td>
                          <div className="actions-row">
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() =>
                                setViewer({
                                  title: doc.title,
                                  mimeType: doc.mimeType,
                                  viewUrl: `/api/documents/${encodeURIComponent(doc.id)}/view`,
                                  downloadUrl:
                                    doc.permission === 'download'
                                      ? `/api/documents/${encodeURIComponent(doc.id)}/download`
                                      : undefined,
                                  canDownload: doc.permission === 'download',
                                })
                              }
                            >
                              <Eye size={13} /> View
                            </button>
                            {doc.permission === 'download' && (
                              <a
                                className="btn btn-primary btn-sm"
                                href={`/api/documents/${encodeURIComponent(doc.id)}/download`}
                                style={{ textDecoration: 'none' }}
                              >
                                <Download size={13} /> Download
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'audit' && (
          <section className="card">
            <AuditPanel />
          </section>
        )}
      </main>

      {viewer && (
        <DocumentViewerModal
          title={viewer.title}
          mimeType={viewer.mimeType}
          viewUrl={viewer.viewUrl}
          downloadUrl={viewer.downloadUrl}
          canDownload={viewer.canDownload}
          onClose={() => setViewer(null)}
        />
      )}

      {shareTarget && (
        <ShareModal
          document={shareTarget}
          onClose={() => setShareTarget(null)}
          onChanged={() => refreshDocuments()}
        />
      )}

      {auditTarget && (
        <div className="modal-backdrop" onClick={() => setAuditTarget(null)}>
          <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                Document Audit Log — {auditTarget.title}
              </h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setAuditTarget(null)}
                aria-label="Close audit modal"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <AuditPanel documentId={auditTarget.id} title={`Events for ${auditTarget.title}`} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
