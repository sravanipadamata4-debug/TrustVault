import { useMemo, useState } from 'react';
import { CheckCircle2, Download, Eye, Lock, Search, Users } from 'lucide-react';
import type { SharedDocument } from '../types';
import { formatBytes, formatDateTime } from '../utils/format';
import { FileTypeIcon } from './FileTypeIcon';

interface SharedWithMeViewProps {
  documents: SharedDocument[];
  loading: boolean;
  onView: (doc: SharedDocument) => void;
}

export function SharedWithMeView({ documents, loading, onView }: SharedWithMeViewProps) {
  const [search, setSearch] = useState('');
  const [permFilter, setPermFilter] = useState<'all' | 'view' | 'download'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (permFilter !== 'all' && doc.permission !== permFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.originalFilename.toLowerCase().includes(q) ||
        doc.ownerEmail.toLowerCase().includes(q) ||
        doc.ownerName.toLowerCase().includes(q)
      );
    });
  }, [documents, search, permFilter]);

  return (
    <div className="animate-fade-slide space-y-5">
      <div className="glass-card flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Shared With Me</h2>
          <p className="text-xs text-slate-400">
            Active grants shared with your account. Permissions are enforced server-side on every request.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or sender..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={permFilter}
            onChange={(e) => setPermFilter(e.target.value as 'all' | 'view' | 'download')}
            className="rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            aria-label="Filter by permission"
          >
            <option value="all">All Permissions ({documents.length})</option>
            <option value="view">View Only</option>
            <option value="download">Can Download</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="glass-card h-44 animate-pulse rounded-2xl p-5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/80 text-slate-500">
            <Users className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-white">
            {documents.length === 0 ? 'Nothing shared with you yet' : 'No matching shared documents'}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            {documents.length === 0
              ? 'When a colleague shares a document with your email, it appears here immediately—and disappears immediately if revoked.'
              : 'Try adjusting your search or permission filter.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((doc) => {
            const canDownload = doc.permission === 'download';
            return (
              <div
                key={doc.id}
                className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-950/80">
                      <FileTypeIcon mimeType={doc.mimeType} filename={doc.originalFilename} className="h-5 w-5" />
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </span>
                      {canDownload ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300">
                          <Download className="h-3 w-3" /> Can Download
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                          <Lock className="h-3 w-3" /> View Only
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-4 truncate text-base font-semibold text-white" title={doc.title}>
                    {doc.title}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-400">{doc.originalFilename}</p>

                  <div className="mt-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3 text-xs">
                    <p className="text-slate-500">Shared by</p>
                    <p className="mt-0.5 font-semibold text-slate-200">{doc.ownerName}</p>
                    <p className="truncate text-[11px] text-slate-400">{doc.ownerEmail}</p>
                    <div className="mt-2 flex items-center justify-between border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                      <span>{formatBytes(doc.sizeBytes)}</span>
                      <span>{formatDateTime(doc.sharedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-800/80 pt-3.5">
                  <button
                    type="button"
                    onClick={() => onView(doc)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-800"
                  >
                    <Eye className="h-3.5 w-3.5 text-cyan-400" /> View Document
                  </button>
                  {canDownload ? (
                    <a
                      href={`/api/documents/${encodeURIComponent(doc.id)}/download`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] font-medium text-slate-500"
                      title="Download blocked by server policy (View-Only grant)"
                    >
                      <Lock className="h-3 w-3" /> Restricted
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
