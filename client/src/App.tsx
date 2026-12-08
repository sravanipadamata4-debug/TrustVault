import { useCallback, useEffect, useState } from 'react';
import {
  FolderLock,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { api } from './api';
import { AuditPanel } from './components/AuditPanel';
import { AuthScreen } from './components/AuthScreen';
import { ConfirmModal } from './components/ConfirmModal';
import { DocumentViewerModal } from './components/DocumentViewerModal';
import { LandingPage } from './components/LandingPage';
import { MyDocumentsView } from './components/MyDocumentsView';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ShareModal } from './components/ShareModal';
import { SharedWithMeView } from './components/SharedWithMeView';
import { ToastContainer } from './components/ToastContainer';
import { UploadView } from './components/UploadView';
import type {
  AuditEntry,
  AuditVerification,
  DeniedEvent,
  OwnedDocument,
  SharedDocument,
  ToastItem,
  User,
} from './types';

type DashboardTab = 'overview' | 'owned' | 'shared' | 'upload' | 'audit';
type UnauthView = 'landing' | 'login' | 'register';

interface ViewerState {
  title: string;
  mimeType: string;
  viewUrl: string;
  downloadUrl?: string;
  canDownload: boolean;
}

function getShareTokenFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/share\/([a-zA-Z0-9_-]+)$/);
  return match ? match[1] : null;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [unauthView, setUnauthView] = useState<UnauthView>('landing');

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [ownedDocs, setOwnedDocs] = useState<OwnedDocument[]>([]);
  const [sharedDocs, setSharedDocs] = useState<SharedDocument[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [deniedEvents, setDeniedEvents] = useState<DeniedEvent[]>([]);
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [shareTarget, setShareTarget] = useState<OwnedDocument | null>(null);
  const [auditTarget, setAuditTarget] = useState<OwnedDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OwnedDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [pendingShareToken, setPendingShareToken] = useState<string | null>(() => getShareTokenFromUrl());
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (type: ToastItem['type'], title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    setLoadingWorkspace(true);
    try {
      const [ownedRes, sharedRes, auditRes, verifyRes] = await Promise.all([
        api.listOwned(),
        api.listSharedWithMe(),
        api.listAudit(),
        api.verifyAuditChain(),
      ]);
      setOwnedDocs(ownedRes.documents);
      setSharedDocs(sharedRes.documents);
      setAuditEntries(auditRes.entries);
      setDeniedEvents(auditRes.deniedEvents ?? []);
      setVerification(verifyRes);
    } catch (err) {
      pushToast('error', 'Failed to refresh workspace', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [user, pushToast]);

  useEffect(() => {
    if (user) {
      refreshWorkspace();
    }
  }, [user, refreshWorkspace]);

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
        const msg = err instanceof Error ? err.message : 'Share link denied';
        setTokenError(msg);
        pushToast('error', 'Share link refused by server', msg);
        setPendingShareToken(null);
        window.history.replaceState({}, '', '/');
      });
  }, [user, pendingShareToken, pushToast]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDocument(deleteTarget.id);
      pushToast(
        'info',
        'Document deleted',
        `"${deleteTarget.title}" was purged while preserving its audit trail.`
      );
      setDeleteTarget(null);
      await refreshWorkspace();
    } catch (err) {
      pushToast('error', 'Delete failed', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  }

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    setUser(null);
    setOwnedDocs([]);
    setSharedDocs([]);
    setAuditEntries([]);
    setDeniedEvents([]);
    setViewer(null);
    setUnauthView('landing');
    pushToast('info', 'Signed out', 'Your server-side session has been terminated.');
  }

  if (checkingAuth) {
    return (
      <div className="vault-grid-bg flex min-h-screen items-center justify-center bg-[#060a14]">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-300">
          <span className="h-3 w-3 animate-ping rounded-full bg-cyan-400" />
          Initializing TrustVault security context...
        </div>
      </div>
    );
  }

  if (!user) {
    if (pendingShareToken || unauthView === 'login' || unauthView === 'register') {
      return (
        <>
          <AuthScreen
            initialMode={unauthView === 'register' ? 'register' : 'login'}
            onAuthenticated={(u) => {
              setUser(u);
              pushToast('success', `Welcome back, ${u.name}`, 'Session established.');
            }}
            onBackToLanding={pendingShareToken ? undefined : () => setUnauthView('landing')}
            notice={
              pendingShareToken
                ? 'Sign in with the authorized recipient account to open this protected share link.'
                : null
            }
          />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }

    return (
      <>
        <LandingPage
          onLoginClick={() => setUnauthView('login')}
          onRegisterClick={() => setUnauthView('register')}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'owned', label: 'My Documents', icon: FolderLock, badge: ownedDocs.length },
    { id: 'shared', label: 'Shared With Me', icon: Users, badge: sharedDocs.length },
    { id: 'upload', label: 'Upload Document', icon: UploadCloud },
    { id: 'audit', label: 'Audit Logs', icon: History },
  ];

  const tabHeading: Record<DashboardTab, string> = {
    overview: 'Overview',
    owned: 'My Documents',
    shared: 'Shared With Me',
    upload: 'Upload Document',
    audit: 'Security Audit Logs',
  };

  function navigateTo(tab: DashboardTab) {
    setActiveTab(tab);
    setMobileNavOpen(false);
  }

  return (
    <div className="vault-grid-bg min-h-screen bg-[#060a14] text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800/80 bg-[#070c18]/95 backdrop-blur-xl transition-transform duration-200 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-violet-500 to-cyan-400 shadow-lg shadow-blue-500/20">
              <ShieldCheck className="h-5 w-5 text-white" />
            </span>
            <div>
              <p className="text-base font-bold tracking-tight text-white">TrustVault</p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400">
                Security Vault
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 px-3 py-5" aria-label="Dashboard navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-blue-600/25 via-violet-600/20 to-cyan-600/15 text-white ring-1 ring-blue-500/40'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      active ? 'bg-blue-500/30 text-cyan-200' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-semibold text-white">{user.name}</p>
              {user.role === 'admin' && (
                <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-300">
                  Admin
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">{user.email}</p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/70 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060a14]/85 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-slate-300 hover:text-white lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-base font-bold text-white sm:text-lg">{tabHeading[activeTab]}</h1>
                <p className="hidden text-xs text-slate-400 sm:block">
                  Server-enforced authorization &amp; append-only audit tracking
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={refreshWorkspace}
                disabled={loadingWorkspace}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
                title="Refresh workspace data"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingWorkspace ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('upload')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow shadow-blue-600/20 transition hover:brightness-110"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Upload</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {tokenError && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs font-medium text-rose-200">
              <span>Share link refused by server: {tokenError}</span>
              <button
                type="button"
                onClick={() => setTokenError(null)}
                className="rounded-lg p-1 hover:bg-white/10"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewDashboard
              ownedDocs={ownedDocs}
              sharedDocs={sharedDocs}
              auditEntries={auditEntries}
              deniedEvents={deniedEvents}
              verification={verification}
              loading={loadingWorkspace}
              onNavigate={navigateTo}
              onViewDoc={(doc) =>
                setViewer({
                  title: doc.title,
                  mimeType: doc.mimeType,
                  viewUrl: `/api/documents/${encodeURIComponent(doc.id)}/view`,
                  downloadUrl: `/api/documents/${encodeURIComponent(doc.id)}/download`,
                  canDownload: true,
                })
              }
              onShareDoc={(doc) => setShareTarget(doc)}
            />
          )}

          {activeTab === 'owned' && (
            <MyDocumentsView
              documents={ownedDocs}
              ownerEmail={user.email}
              loading={loadingWorkspace}
              onUploadClick={() => navigateTo('upload')}
              onView={(doc) =>
                setViewer({
                  title: doc.title,
                  mimeType: doc.mimeType,
                  viewUrl: `/api/documents/${encodeURIComponent(doc.id)}/view`,
                  downloadUrl: `/api/documents/${encodeURIComponent(doc.id)}/download`,
                  canDownload: true,
                })
              }
              onShare={(doc) => setShareTarget(doc)}
              onAudit={(doc) => setAuditTarget(doc)}
              onDeleteRequest={(doc) => setDeleteTarget(doc)}
            />
          )}

          {activeTab === 'shared' && (
            <SharedWithMeView
              documents={sharedDocs}
              loading={loadingWorkspace}
              onView={(doc) =>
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
            />
          )}

          {activeTab === 'upload' && (
            <UploadView
              onUploaded={() => {
                refreshWorkspace();
              }}
              onViewDoc={(doc) =>
                setViewer({
                  title: doc.title,
                  mimeType: doc.mimeType,
                  viewUrl: `/api/documents/${encodeURIComponent(doc.id)}/view`,
                  downloadUrl: `/api/documents/${encodeURIComponent(doc.id)}/download`,
                  canDownload: true,
                })
              }
              onShareDoc={(doc) => setShareTarget(doc)}
              onNotify={pushToast}
            />
          )}

          {activeTab === 'audit' && <AuditPanel />}
        </main>
      </div>

      {viewer && (
        <DocumentViewerModal
          title={viewer.title}
          mimeType={viewer.mimeType}
          viewUrl={viewer.viewUrl}
          downloadUrl={viewer.downloadUrl}
          canDownload={viewer.canDownload}
          onClose={() => {
            setViewer(null);
            refreshWorkspace();
          }}
        />
      )}

      {shareTarget && (
        <ShareModal
          document={shareTarget}
          onClose={() => setShareTarget(null)}
          onChanged={() => refreshWorkspace()}
          onNotify={pushToast}
        />
      )}

      {auditTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setAuditTarget(null)}
        >
          <div
            className="glass-card animate-fade-slide flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <h3 className="truncate text-base font-bold text-white">
                Document Audit Log — {auditTarget.title}
              </h3>
              <button
                type="button"
                onClick={() => setAuditTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                aria-label="Close audit modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-6">
              <AuditPanel documentId={auditTarget.id} title={`Events for ${auditTarget.title}`} />
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Confidential Document?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.title}"? Its stored file bytes will be purged, all active shares revoked immediately, and its audit history preserved.`
            : ''
        }
        confirmLabel="Delete Document"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
