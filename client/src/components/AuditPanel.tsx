import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import type { AuditAction, AuditEntry, AuditVerification, DeniedEvent } from '../types';
import { formatDateTime } from '../utils/format';

interface AuditPanelProps {
  documentId?: string;
  title?: string;
}

type TimelineItem =
  | {
      kind: 'success';
      id: string;
      seq: number;
      action: AuditAction;
      actorEmail: string;
      documentId: string | null;
      documentTitle: string | null;
      targetEmail: string | null;
      detail: string;
      createdAt: string;
      entryHash: string;
      prevHash: string;
    }
  | {
      kind: 'denied';
      id: string;
      action: string;
      actorEmail: string;
      documentId: string | null;
      documentTitle: string | null;
      detail: string;
      createdAt: string;
    };

const ACTION_COLORS: Record<string, string> = {
  login: 'border-slate-700 bg-slate-800/80 text-slate-200',
  upload: 'border-blue-500/30 bg-blue-500/15 text-blue-300',
  share: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  view: 'border-cyan-500/30 bg-cyan-500/15 text-cyan-300',
  download: 'border-violet-500/30 bg-violet-500/15 text-violet-300',
  revoke: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  delete: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
};

export function AuditPanel({ documentId, title }: AuditPanelProps) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [deniedEvents, setDeniedEvents] = useState<DeniedEvent[]>([]);
  const [verification, setVerification] = useState<AuditVerification | null>(null);

  const [actionFilter, setActionFilter] = useState<string>('');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'success' | 'denied'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d'>('all');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadAudit() {
    setLoading(true);
    setError(null);
    try {
      const [auditRes, verifyRes] = await Promise.all([
        documentId ? api.getDocumentAudit(documentId) : api.listAudit(),
        api.verifyAuditChain(),
      ]);
      setEntries(auditRes.entries);
      setDeniedEvents(auditRes.deniedEvents ?? []);
      setVerification(verifyRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit log');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify() {
    setVerifying(true);
    try {
      const res = await api.verifyAuditChain();
      setVerification(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setVerifying(false);
    }
  }

  useEffect(() => {
    loadAudit();
  }, [documentId]);

  const timeline = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [
      ...entries.map((entry): TimelineItem => {
        const parts: string[] = [];
        if (entry.targetEmail) parts.push(`Target: ${entry.targetEmail}`);
        if (entry.metadata?.permission) parts.push(`Permission: ${String(entry.metadata.permission)}`);
        if (entry.metadata?.previousPermission) {
          parts.push(`Was: ${String(entry.metadata.previousPermission)}`);
        }
        if (entry.metadata?.via) parts.push(`Via: ${String(entry.metadata.via)}`);
        if (entry.action === 'upload' && entry.metadata?.sizeBytes) {
          parts.push(`${String(entry.metadata.sizeBytes)} bytes`);
        }

        return {
          kind: 'success',
          id: `s-${entry.id}`,
          seq: entry.seq,
          action: entry.action,
          actorEmail: entry.actorEmail,
          documentId: entry.documentId,
          documentTitle: entry.documentTitle,
          targetEmail: entry.targetEmail,
          detail: parts.join(' · ') || 'Authorized & recorded',
          createdAt: entry.createdAt,
          entryHash: entry.entryHash,
          prevHash: entry.prevHash,
        };
      }),
      ...deniedEvents.map((d): TimelineItem => ({
        kind: 'denied',
        id: `d-${d.id}`,
        action: d.attemptedAction,
        actorEmail: d.actorEmail,
        documentId: d.documentId,
        documentTitle: d.documentTitle,
        detail: d.reason,
        createdAt: d.createdAt,
      })),
    ];

    const now = Date.now();
    const q = search.trim().toLowerCase();

    return items
      .filter((item) => {
        if (outcomeFilter !== 'all' && item.kind !== outcomeFilter) return false;
        if (actionFilter && item.action !== actionFilter) return false;

        if (dateFilter === 'today') {
          const d = new Date(item.createdAt);
          const today = new Date();
          if (
            d.getUTCFullYear() !== today.getUTCFullYear() ||
            d.getUTCMonth() !== today.getUTCMonth() ||
            d.getUTCDate() !== today.getUTCDate()
          ) {
            return false;
          }
        } else if (dateFilter === '7d') {
          if (now - new Date(item.createdAt).getTime() > 7 * 24 * 60 * 60 * 1000) {
            return false;
          }
        }

        if (!q) return true;
        return (
          item.actorEmail.toLowerCase().includes(q) ||
          (item.documentTitle ?? '').toLowerCase().includes(q) ||
          item.action.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [entries, deniedEvents, outcomeFilter, actionFilter, dateFilter, search]);

  return (
    <div className="animate-fade-slide space-y-5">
      {/* Header */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-white">{title ?? 'Security Audit Logs'}</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                <Lock className="h-3 w-3 text-cyan-400" /> Read-Only · Append-Only DB
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Immutable SHA-256 hash-chained timeline of successful operations and server-blocked access attempts.
            </p>
          </div>

          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-cyan-400 ${verifying ? 'animate-spin' : ''}`} />
            {verifying ? 'Verifying Chain...' : 'Verify Hash Chain'}
          </button>
        </div>

        {/* Chain Integrity Banner */}
        {verification && (
          <div
            className={`mt-4 flex items-center gap-2.5 rounded-xl border p-3.5 text-xs font-medium ${
              verification.valid
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {verification.valid ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>
              {verification.valid
                ? `Hash Chain Verified — ${verification.totalEntries} immutable audit ${
                    verification.totalEntries === 1 ? 'entry' : 'entries'
                  } verified with zero tampering.`
                : `Integrity Violation at seq #${verification.brokenAtSeq}: ${verification.reason}`}
            </span>
          </div>
        )}

        {/* Filter Bar */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, doc, reason..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            aria-label="Filter by action"
          >
            <option value="">All Actions</option>
            <option value="login">login</option>
            <option value="upload">upload</option>
            <option value="share">share</option>
            <option value="view">view</option>
            <option value="download">download</option>
            <option value="revoke">revoke</option>
            <option value="delete">delete</option>
          </select>

          <select
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value as 'all' | 'success' | 'denied')}
            className="rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            aria-label="Filter by outcome"
          >
            <option value="all">All Outcomes (Success + Denied)</option>
            <option value="success">Successful Only</option>
            <option value="denied">Denied / Blocked Only</option>
          </select>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d')}
            className="rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            aria-label="Filter by date range"
          >
            <option value="all">All Time</option>
            <option value="today">Today (UTC)</option>
            <option value="7d">Last 7 Days</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}

      {/* Timeline */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-card h-24 animate-pulse rounded-2xl p-5" />
          ))}
        </div>
      ) : timeline.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <History className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-semibold text-slate-300">No matching audit events</p>
          <p className="mt-1 text-xs text-slate-500">
            Security events appear automatically as actions occur.
          </p>
        </div>
      ) : (
        <div className="relative space-y-3 pl-4 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-slate-800 sm:pl-6 sm:before:left-[23px]">
          {timeline.map((item) => {
            const isDenied = item.kind === 'denied';
            return (
              <div key={item.id} className="relative pl-5 sm:pl-6">
                <span
                  className={`absolute -left-[5px] top-5 h-3 w-3 rounded-full ring-4 ring-[#060a14] ${
                    isDenied ? 'bg-rose-500' : 'bg-cyan-400'
                  }`}
                />

                <div
                  className={`glass-card rounded-2xl p-4 transition ${
                    isDenied
                      ? 'border-rose-500/40 bg-rose-950/20'
                      : 'hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-2">
                      {isDenied ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase text-rose-300">
                          <ShieldAlert className="h-3 w-3" /> Denied · {item.action}
                        </span>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Success
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                              ACTION_COLORS[item.action] ?? ACTION_COLORS.login
                            }`}
                          >
                            {item.action}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">seq #{item.seq}</span>
                        </>
                      )}
                    </div>

                    <span className="text-xs text-slate-400">{formatDateTime(item.createdAt)}</span>
                  </div>

                  <div className="mt-2.5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium text-white">
                        Actor: <span className="text-cyan-300">{item.actorEmail}</span>
                        {item.documentTitle && (
                          <span className="text-slate-400">
                            {' '}
                            · Document: <span className="text-slate-100">{item.documentTitle}</span>
                          </span>
                        )}
                      </p>
                      <p className={`text-xs ${isDenied ? 'text-rose-200' : 'text-slate-400'}`}>
                        {item.detail}
                      </p>
                    </div>

                    {item.kind === 'success' && (
                      <div
                        className="shrink-0 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 font-mono text-[11px] text-slate-400"
                        title={`prev: ${item.prevHash}\nhash: ${item.entryHash}`}
                      >
                        sha256: {item.entryHash.slice(0, 12)}…
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
