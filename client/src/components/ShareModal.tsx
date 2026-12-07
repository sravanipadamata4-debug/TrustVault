import { useEffect, useState, type FormEvent } from 'react';
import { Copy, ShieldAlert, UserPlus, X } from 'lucide-react';
import { api } from '../api';
import type { OwnedDocument, ShareRecord } from '../types';

interface ShareModalProps {
  document: OwnedDocument;
  onClose: () => void;
  onChanged: () => void;
}

export function ShareModal({ document, onClose, onChanged }: ShareModalProps) {
  const [shares, setShares] = useState<ShareRecord[]>([]);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<'view' | 'download'>('view');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  async function handleShare(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.shareDocument(document.id, email, permission);
      setEmail('');
      await loadShares();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to grant access');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(userId: string) {
    setError(null);
    try {
      await api.revokeShare(document.id, userId);
      await loadShares();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke access');
    }
  }

  async function copyShareLink(share: ShareRecord) {
    const url = `${window.location.origin}/share/${share.shareToken}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(share.shareId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
              Manage Access — {document.title}
            </h3>
            <p className="subtitle">
              Private by default. Only listed users can reach this document; revocation takes effect immediately.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close share modal">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleShare} style={{ display: 'grid', gridTemplateColumns: '1fr 140px auto', gap: '0.6rem', marginBottom: '1.25rem' }}>
            <input
              className="input"
              type="email"
              placeholder="colleague@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <select
              className="select"
              value={permission}
              onChange={(e) => setPermission(e.target.value as 'view' | 'download')}
            >
              <option value="view">View only</option>
              <option value="download">Can download</option>
            </select>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <UserPlus size={15} /> {submitting ? 'Sharing...' : 'Share'}
            </button>
          </form>

          <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.9rem', color: '#334155' }}>
            Active Recipients ({shares.length})
          </h4>

          {loading ? (
            <div className="empty-state" style={{ padding: '1.2rem' }}>Loading access list...</div>
          ) : shares.length === 0 ? (
            <div className="empty-state" style={{ padding: '1.2rem' }}>
              Not shared with anyone yet. Only you can reach this document.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Recipient</th>
                    <th>Permission</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shares.map((share) => (
                    <tr key={share.shareId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{share.name}</div>
                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{share.email}</div>
                      </td>
                      <td>
                        {share.permission === 'download' ? (
                          <span className="badge badge-green">Can Download</span>
                        ) : (
                          <span className="badge badge-amber">View Only</span>
                        )}
                      </td>
                      <td>
                        <div className="actions-row">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => copyShareLink(share)}
                          >
                            <Copy size={13} />
                            {copiedId === share.shareId ? 'Copied!' : 'Copy Link'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleRevoke(share.userId)}
                          >
                            <ShieldAlert size={13} /> Revoke
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
