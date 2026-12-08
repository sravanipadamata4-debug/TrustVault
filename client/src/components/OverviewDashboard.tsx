import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Eye,
  FileKey2,
  FolderLock,
  HardDrive,
  History,
  Share2,
  ShieldAlert,
  UploadCloud,
  Users,
} from 'lucide-react';
import type {
  AuditEntry,
  AuditVerification,
  DeniedEvent,
  OwnedDocument,
  SharedDocument,
} from '../types';
import { formatBytes, formatDateTime, getFileCategory } from '../utils/format';
import { FileTypeIcon } from './FileTypeIcon';

interface OverviewDashboardProps {
  ownedDocs: OwnedDocument[];
  sharedDocs: SharedDocument[];
  auditEntries: AuditEntry[];
  deniedEvents: DeniedEvent[];
  verification: AuditVerification | null;
  loading: boolean;
  onNavigate: (tab: 'owned' | 'shared' | 'upload' | 'audit') => void;
  onViewDoc: (doc: OwnedDocument) => void;
  onShareDoc: (doc: OwnedDocument) => void;
}

export function OverviewDashboard({
  ownedDocs,
  sharedDocs,
  auditEntries,
  deniedEvents,
  verification,
  loading,
  onNavigate,
  onViewDoc,
  onShareDoc,
}: OverviewDashboardProps) {
  const totalBytes = ownedDocs.reduce((sum, d) => sum + d.sizeBytes, 0);
  const maxVaultQuotaBytes = 100 * 1024 * 1024; // 100 MB visual capacity bar
  const storagePct = Math.min(100, Math.max(totalBytes > 0 ? 3 : 0, Math.round((totalBytes / maxVaultQuotaBytes) * 100)));

  const sharedOutCount = ownedDocs.filter((d) => d.activeSharesCount > 0).length;
  const totalRecipients = ownedDocs.reduce((sum, d) => sum + d.activeSharesCount, 0);
  const recentActivitiesCount = auditEntries.length + deniedEvents.length;

  // Storage breakdown by file category
  const categorySizes = ownedDocs.reduce(
    (acc, doc) => {
      const cat = getFileCategory(doc.mimeType, doc.originalFilename);
      acc[cat] += doc.sizeBytes;
      return acc;
    },
    { pdf: 0, image: 0, text: 0, other: 0 }
  );

  // Event counts for mini security bar chart
  const actionCounts = [
    { label: 'Uploads', count: auditEntries.filter((e) => e.action === 'upload').length, color: 'bg-blue-500' },
    { label: 'Shares', count: auditEntries.filter((e) => e.action === 'share').length, color: 'bg-emerald-500' },
    { label: 'Views', count: auditEntries.filter((e) => e.action === 'view').length, color: 'bg-cyan-500' },
    { label: 'Downloads', count: auditEntries.filter((e) => e.action === 'download').length, color: 'bg-violet-500' },
    { label: 'Revokes', count: auditEntries.filter((e) => e.action === 'revoke').length, color: 'bg-amber-500' },
    { label: 'Denied', count: deniedEvents.length, color: 'bg-rose-500' },
  ];
  const maxActionCount = Math.max(1, ...actionCounts.map((a) => a.count));

  // Combined recent activity feed
  const recentFeed = [
    ...auditEntries.slice(0, 6).map((e) => ({
      id: `ok-${e.id}`,
      outcome: 'success' as const,
      action: e.action,
      actor: e.actorEmail,
      docTitle: e.documentTitle,
      createdAt: e.createdAt,
      detail: e.targetEmail ? `Target: ${e.targetEmail}` : undefined,
    })),
    ...deniedEvents.slice(0, 4).map((d) => ({
      id: `denied-${d.id}`,
      outcome: 'denied' as const,
      action: `${d.attemptedAction} (blocked)`,
      actor: d.actorEmail,
      docTitle: d.documentTitle,
      createdAt: d.createdAt,
      detail: d.reason,
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-card h-32 animate-pulse rounded-2xl p-5" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="glass-card h-72 animate-pulse rounded-2xl lg:col-span-7" />
          <div className="glass-card h-72 animate-pulse rounded-2xl lg:col-span-5" />
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-slide space-y-6">
      {/* Quick Action Bar */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-white">Security Command Overview</h2>
            {verification && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  verification.valid
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                }`}
              >
                {verification.valid ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Chain Verified
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-3 w-3" /> Chain Broken
                  </>
                )}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-slate-400">
            Monitor owned documents, active grants, storage footprint, and immutable security events.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-violet-600 to-cyan-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:brightness-110"
          >
            <UploadCloud className="h-4 w-4" /> Upload Document
          </button>
          <button
            type="button"
            onClick={() => onNavigate('shared')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <Users className="h-4 w-4 text-cyan-400" /> Shared With Me
          </button>
          <button
            type="button"
            onClick={() => onNavigate('audit')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <History className="h-4 w-4 text-violet-400" /> Audit Logs
          </button>
        </div>
      </div>

      {/* Overview Statistics Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('owned')}
          className="glass-card glass-card-hover rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Documents
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
              <FolderLock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{ownedDocs.length}</p>
          <p className="mt-1 text-xs text-slate-400">
            {formatBytes(totalBytes)} stored privately
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('owned')}
          className="glass-card glass-card-hover rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Shared Documents
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
              <Share2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{sharedOutCount}</p>
          <p className="mt-1 text-xs text-slate-400">
            {totalRecipients} active recipient {totalRecipients === 1 ? 'grant' : 'grants'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('shared')}
          className="glass-card glass-card-hover rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Received Documents
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{sharedDocs.length}</p>
          <p className="mt-1 text-xs text-slate-400">
            {sharedDocs.filter((d) => d.permission === 'download').length} downloadable ·{' '}
            {sharedDocs.filter((d) => d.permission === 'view').length} view-only
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('audit')}
          className="glass-card glass-card-hover rounded-2xl p-5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recent Activities
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{recentActivitiesCount}</p>
          <p className="mt-1 text-xs text-slate-400">
            {deniedEvents.length > 0
              ? `${deniedEvents.length} denied attempt(s) blocked`
              : 'All recorded events verified'}
          </p>
        </button>
      </div>

      {/* Storage Visualization & Activity Breakdown Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <HardDrive className="h-5 w-5 text-cyan-400" />
              <h3 className="text-base font-semibold text-white">Storage Usage</h3>
            </div>
            <span className="font-mono text-xs text-slate-400">
              {formatBytes(totalBytes)} / 100 MB
            </span>
          </div>

          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-cyan-400 transition-all duration-500"
              style={{ width: `${storagePct}%` }}
            />
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            {[
              ['Documents / Text', categorySizes.text, 'bg-blue-400'],
              ['PDF Files', categorySizes.pdf, 'bg-rose-400'],
              ['Images', categorySizes.image, 'bg-cyan-400'],
              ['Other / Binary', categorySizes.other, 'bg-violet-400'],
            ].map(([label, bytes, dotClass]) => (
              <div key={String(label)} className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className={`h-2 w-2 rounded-full ${String(dotClass)}`} />
                  <span>{label}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-white">{formatBytes(Number(bytes))}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">Security Event Telemetry</h3>
              <p className="text-xs text-slate-400">Distribution of recorded actions and blocked attempts</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              Full Timeline <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {actionCounts.map((item) => {
              const barPct = Math.max(8, Math.round((item.count / maxActionCount) * 100));
              return (
                <div key={item.label} className="flex flex-col items-center">
                  <div className="flex h-32 w-full items-end justify-center rounded-xl border border-slate-800/70 bg-slate-950/50 p-2.5">
                    <div
                      className={`w-6 rounded-t-lg transition-all duration-500 ${item.color}`}
                      style={{ height: `${item.count === 0 ? 6 : barPct}%`, opacity: item.count === 0 ? 0.25 : 0.9 }}
                    />
                  </div>
                  <p className="mt-2 text-sm font-bold text-white">{item.count}</p>
                  <p className="text-[11px] text-slate-400">{item.label}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Documents & Recent Security Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Recent Documents</h3>
            <button
              type="button"
              onClick={() => onNavigate('owned')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              Manage All <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {ownedDocs.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-800 p-8 text-center">
              <FileKey2 className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-300">No documents uploaded yet</p>
              <p className="mt-1 text-xs text-slate-500">Upload a file to store it privately in your vault.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {ownedDocs.slice(0, 5).map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3 transition hover:border-slate-700"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 ring-1 ring-slate-800">
                      <FileTypeIcon mimeType={doc.mimeType} filename={doc.originalFilename} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{doc.title}</p>
                      <p className="text-xs text-slate-400">
                        {formatBytes(doc.sizeBytes)} ·{' '}
                        {doc.activeSharesCount === 0
                          ? 'Private'
                          : `${doc.activeSharesCount} recipient(s)`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onViewDoc(doc)}
                      className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 transition hover:text-white"
                      title="Preview document"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <a
                      href={`/api/documents/${encodeURIComponent(doc.id)}/download`}
                      className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 transition hover:text-white"
                      title="Download document"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onShareDoc(doc)}
                      className="rounded-lg bg-blue-600/20 px-2.5 py-1.5 text-xs font-semibold text-blue-300 ring-1 ring-blue-500/30 transition hover:bg-blue-600/30"
                    >
                      Share
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Recent Security Activity</h3>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-400 hover:text-violet-300"
            >
              Inspect Logs <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentFeed.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-800 p-8 text-center">
              <History className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-300">No security activity yet</p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {recentFeed.map((ev) => (
                <div
                  key={ev.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                    ev.outcome === 'denied'
                      ? 'border-rose-500/30 bg-rose-950/20'
                      : 'border-slate-800/80 bg-slate-950/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                          ev.outcome === 'denied'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-blue-500/15 text-cyan-300'
                        }`}
                      >
                        {ev.action}
                      </span>
                      <span className="truncate text-xs font-semibold text-slate-200">{ev.actor}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-400">
                      {ev.docTitle ? `Doc: ${ev.docTitle}` : 'Account event'}
                      {ev.detail ? ` · ${ev.detail}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {formatDateTime(ev.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
