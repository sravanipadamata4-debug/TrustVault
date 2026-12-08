import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  Search,
  ShieldAlert,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { OwnedDocument, ShareRecord, UserMatch } from '../types';
import { ConfirmModal } from './ConfirmModal';

interface ShareModalProps {
  document: OwnedDocument;
  onClose: () => void;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function ShareModal({ document, onClose, onChanged, onNotify }: ShareModalProps) {
  const [shares, setShares] = useState<ShareRecord[]>([]);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<'view' | 'download'>('view');
  const [suggestions, setSuggestions] = useState<UserMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ShareRecord | null>(null);
  const [revoking, setRevoking] = useState(false);

  async function loadShares() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listShares(document.id);
      setShares(res.shares);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load shares');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadShares();
  }, [document.id]);

  useEffect(() => {
    const q = email.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(() => {
      api
        .searchUsers(q)
        .then((res) => setSuggestions(res.users))
        .catch(() => setSuggestions([]));
    }, 180);

    return () => clearTimeout(timer);
  }, [email]);

  async function handleShare(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.shareDocument(document.id, email.trim(), permission);
      onNotify(
        'success',
        'Access granted',
        `${email.trim()} now has ${permission === 'download' ? 'Can Download' : 'View Only'} access.`
      );
      setEmail('');
      setSuggestions([]);
      await loadShares();
      onChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to grant access';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    setError(null);
    try {
      await api.revokeShare(document.id, revokeTarget.userId);
      onNotify(
        'info',
        'Access revoked immediately',
        `${revokeTarget.email} can no longer reach "${document.title}".`
      );
      setRevokeTarget(null);
      await loadShares();
      onChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to revoke access';
      setError(msg);
    } finally {
      setRevoking(false);
    }
  }

  async function copyShareLink(share: ShareRecord) {
    const url = `${window.location.origin}/share/${share.shareToken}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(share.shareId);
    onNotify('info', 'Protected share link copied', `Bound exclusively to ${share.email}.`);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="glass-card animate-fade-slide flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4">
            <div className="min-w-0">
              <h3 className="truncate text-lg font-bold text-white">
                Manage Access — {document.title}
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Grant View or Download access by user email. Revocation invalidates all endpoints and share tokens immediately.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Close share modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="overflow-y-auto p-6">
            {error && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleShare} className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-12">
                <div className="relative sm:col-span-6">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Search user by email..."
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />

                  {suggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
                      {suggestions.map((match) => (
                        <button
                          key={match.id}
                          type="button"
                          onClick={() => {
                            setEmail(match.email);
                            setSuggestions([]);
                          }}
                          className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs transition hover:bg-slate-800"
                        >
                          <span className="font-semibold text-white">{match.name}</span>
                          <span className="text-slate-400">{match.email}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={permission}
                    onChange={(e) => setPermission(e.target.value as 'view' | 'download')}
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm font-medium text-white focus:border-blue-500 focus:outline-none"
                    aria-label="Share permission level"
                  >
                    <option value="view">View Only</option>
                    <option value="download">Can Download</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50 sm:col-span-3"
                >
                  <UserPlus className="h-4 w-4" />
                  {submitting ? 'Granting...' : 'Grant'}
                </button>
              </div>
            </form>

            <div className="mt-6">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <Users className="h-4 w-4 text-cyan-400" />
                  Authorized Recipients ({shares.length})
                </h4>
              </div>

              {loading ? (
                <div className="mt-3 space-y-2">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-800/60" />
                  ))}
                </div>
              ) : shares.length === 0 ? (
                <div className="mt-3 rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-400">
                  Not shared with anyone yet. Only you can reach this document.
                </div>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {shares.map((share) => (
                    <div
                      key={share.shareId}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-white">{share.name}</p>
                          {share.permission === 'download' ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/15 px-2 py-0.5 text-[11px] font-semibold text-blue-300">
                              <Download className="h-3 w-3" /> Can Download
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                              <Eye className="h-3 w-3" /> View Only
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-400">{share.email}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyShareLink(share)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
                        >
                          {copiedId === share.shareId ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-cyan-400" /> Copy Link
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(share)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" /> Revoke
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke Document Access?"
        description={
          revokeTarget
            ? `Revoke ${revokeTarget.email}'s access to "${document.title}"? Every document ID, direct download URL, and share token for this user will stop working immediately.`
            : ''
        }
        confirmLabel="Revoke Access Immediately"
        loading={revoking}
        onConfirm={confirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </>
  );
}
