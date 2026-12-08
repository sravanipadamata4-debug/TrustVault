import { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FolderLock,
  History,
  LayoutGrid,
  List,
  Lock,
  Search,
  Share2,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';
import type { OwnedDocument } from '../types';
import { formatBytes, formatDateTime } from '../utils/format';
import { FileTypeIcon } from './FileTypeIcon';

interface MyDocumentsViewProps {
  documents: OwnedDocument[];
  ownerEmail: string;
  loading: boolean;
  onUploadClick: () => void;
  onView: (doc: OwnedDocument) => void;
  onShare: (doc: OwnedDocument) => void;
  onAudit: (doc: OwnedDocument) => void;
  onDeleteRequest: (doc: OwnedDocument) => void;
}

export function MyDocumentsView({
  documents,
  ownerEmail,
  loading,
  onUploadClick,
  onView,
  onShare,
  onAudit,
  onDeleteRequest,
}: MyDocumentsViewProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [sharingFilter, setSharingFilter] = useState<'all' | 'private' | 'shared'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (sharingFilter === 'private' && doc.activeSharesCount > 0) return false;
      if (sharingFilter === 'shared' && doc.activeSharesCount === 0) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.originalFilename.toLowerCase().includes(q) ||
        doc.id.toLowerCase().includes(q)
      );
    });
  }, [documents, search, sharingFilter]);

  return (
    <div className="animate-fade-slide space-y-5">
      {/* Header & Controls */}
      <div className="glass-card flex flex-col gap-4 rounded-2xl p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">My Documents</h2>
          <p className="text-xs text-slate-400">
            Owned files are private by default. Only you (or an admin) can share, revoke, or delete them.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={sharingFilter}
            onChange={(e) => setSharingFilter(e.target.value as 'all' | 'private' | 'shared')}
            className="rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            aria-label="Filter by sharing status"
          >
            <option value="all">All ({documents.length})</option>
            <option value="private">Private Only</option>
            <option value="shared">Shared</option>
          </select>

          <div className="inline-flex rounded-xl border border-slate-700/80 bg-slate-950/70 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-lg p-1.5 transition ${
                viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
              title="Grid view"
              aria-label="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-lg p-1.5 transition ${
                viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
              title="List view"
              aria-label="List view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-violet-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:brightness-110"
          >
            <UploadCloud className="h-4 w-4" /> Upload Document
          </button>
        </div>
      </div>

      {/* Loading Skeletons */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="glass-card h-48 animate-pulse rounded-2xl p-5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/80 text-slate-500">
            <FolderLock className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-white">
            {documents.length === 0 ? 'Your vault is empty' : 'No matching documents'}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            {documents.length === 0
              ? 'Upload your first confidential document. Every uploaded file starts private and protected by server-side access checks.'
              : 'Try adjusting your search query or sharing filter.'}
          </p>
          {documents.length === 0 && (
            <button
              type="button"
              onClick={onUploadClick}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <UploadCloud className="h-4 w-4" /> Upload First Document
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-950/80">
                    <FileTypeIcon mimeType={doc.mimeType} filename={doc.originalFilename} className="h-5 w-5" />
                  </div>
                  {doc.activeSharesCount === 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                      <Lock className="h-3 w-3 text-slate-400" /> Private
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                      <Users className="h-3 w-3" /> {doc.activeSharesCount} Shared
                    </span>
                  )}
                </div>

                <h3 className="mt-4 truncate text-base font-semibold text-white" title={doc.title}>
                  {doc.title}
                </h3>
                <p className="mt-0.5 truncate text-xs text-slate-400" title={doc.originalFilename}>
                  {doc.originalFilename}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-800/80 bg-slate-950/50 p-2.5 text-[11px] text-slate-400">
                  <div>
                    <span className="block text-slate-500">Owner</span>
                    <span className="truncate font-medium text-slate-200">{ownerEmail}</span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Size</span>
                    <span className="font-medium text-slate-200">{formatBytes(doc.sizeBytes)}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-slate-500">Uploaded</span>
                    <span className="font-medium text-slate-200">{formatDateTime(doc.createdAt)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-3.5">
                <button
                  type="button"
                  onClick={() => onView(doc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
                >
                  <Eye className="h-3.5 w-3.5 text-cyan-400" /> View
                </button>
                <a
                  href={`/api/documents/${encodeURIComponent(doc.id)}/download`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5 text-blue-400" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => onShare(doc)}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 px-2.5 py-1.5 text-xs font-semibold text-blue-300 ring-1 ring-blue-500/30 transition hover:bg-blue-600/30"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>
                <button
                  type="button"
                  onClick={() => onAudit(doc)}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 transition hover:text-white"
                  title="Document audit log"
                  aria-label="Document audit log"
                >
                  <History className="h-3.5 w-3.5 text-violet-400" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteRequest(doc)}
                  className="ml-auto rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 transition hover:bg-rose-500/20"
                  title="Delete document"
                  aria-label="Delete document"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="glass-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Access</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((doc) => (
                  <tr key={doc.id} className="transition hover:bg-slate-800/30">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <FileTypeIcon mimeType={doc.mimeType} filename={doc.originalFilename} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{doc.title}</p>
                          <p className="truncate text-xs text-slate-400">{doc.originalFilename}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-300">{ownerEmail}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-300">{formatBytes(doc.sizeBytes)}</td>
                    <td className="px-4 py-3.5">
                      {doc.activeSharesCount === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                          Private
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                          {doc.activeSharesCount} recipient(s)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-400">{formatDateTime(doc.createdAt)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onView(doc)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                        >
                          View
                        </button>
                        <a
                          href={`/api/documents/${encodeURIComponent(doc.id)}/download`}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                        >
                          Download
                        </a>
                        <button
                          type="button"
                          onClick={() => onShare(doc)}
                          className="rounded-lg bg-blue-600/20 px-2.5 py-1.5 text-xs font-semibold text-blue-300 ring-1 ring-blue-500/30 hover:bg-blue-600/30"
                        >
                          Share
                        </button>
                        <button
                          type="button"
                          onClick={() => onAudit(doc)}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
                          title="Audit Log"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRequest(doc)}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
