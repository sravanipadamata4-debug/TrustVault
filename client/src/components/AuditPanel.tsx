import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { api } from '../api';
import type { AuditAction, AuditEntry, AuditVerification } from '../types';

interface AuditPanelProps {
  documentId?: string;
  title?: string;
}

const ACTION_BADGE_CLASS: Record<AuditAction, string> = {
  login: 'badge-slate',
  upload: 'badge-blue',
  share: 'badge-green',
  revoke: 'badge-red',
  view: 'badge-amber',
  download: 'badge-blue',
  delete: 'badge-red',
};

export function AuditPanel({ documentId, title }: AuditPanelProps) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [actionFilter, setActionFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadAudit() {
    setLoading(true);
    setError(null);
    try {
      const [auditRes, verifyRes] = await Promise.all([
        documentId
          ? api.getDocumentAudit(documentId)
          : api.listAudit({ action: actionFilter || undefined }),
        api.verifyAuditChain(),
      ]);
      setEntries(auditRes.entries);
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
  }, [documentId, actionFilter]);

  return (
    <div>
      <div className="card-header">
        <div>
          <h2 className="card-title">{title ?? 'Tamper-Evident Audit Trail'}</h2>
          <p className="subtitle">
            Append-only log protected by database triggers and SHA-256 hash chaining. No edits or deletes are possible.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {!documentId && (
            <select
              className="select"
              style={{ width: 'auto' }}
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="">All actions</option>
              <option value="login">login</option>
              <option value="upload">upload</option>
              <option value="share">share</option>
              <option value="revoke">revoke</option>
              <option value="view">view</option>
              <option value="download">download</option>
              <option value="delete">delete</option>
            </select>
          )}

          <button type="button" className="btn btn-sm" onClick={handleVerify} disabled={verifying}>
            <RefreshCw size={14} /> {verifying ? 'Verifying...' : 'Verify Integrity'}
          </button>
        </div>
      </div>

      {verification && (
        <div className={`alert ${verification.valid ? 'alert-success' : 'alert-error'}`}>
          {verification.valid ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
          <span>
            {verification.valid
              ? `Hash Chain Verified — ${verification.totalEntries} immutable audit ${verification.totalEntries === 1 ? 'entry' : 'entries'} intact.`
              : `Integrity Violation at seq #${verification.brokenAtSeq}: ${verification.reason}`}
          </span>
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="empty-state">Loading audit events...</div>
      ) : entries.length === 0 ? (
        <div className="empty-state">No audit events recorded yet.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Seq</th>
                <th>Timestamp (UTC)</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Document</th>
                <th>Details</th>
                <th>Entry Hash</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="mono">#{entry.seq}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: '#475569' }}>
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                  <td>{entry.actorEmail}</td>
                  <td>
                    <span className={`badge ${ACTION_BADGE_CLASS[entry.action]}`}>{entry.action}</span>
                  </td>
                  <td>
                    {entry.documentTitle ? (
                      <div>
                        <div style={{ fontWeight: 500 }}>{entry.documentTitle}</div>
                        <div className="mono" style={{ color: '#64748b' }}>
                          {entry.documentId?.slice(0, 8)}…
                        </div>
                      </div>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>—</span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.82rem', color: '#475569' }}>
                    {entry.targetEmail ? `Target: ${entry.targetEmail}` : ''}
                    {entry.metadata?.permission ? ` (${String(entry.metadata.permission)})` : ''}
                    {entry.metadata?.previousPermission
                      ? ` (was ${String(entry.metadata.previousPermission)})`
                      : ''}
                    {entry.metadata?.via ? `via ${String(entry.metadata.via)}` : ''}
                    {!entry.targetEmail && !entry.metadata?.via && entry.action === 'upload'
                      ? `${String(entry.metadata?.sizeBytes ?? 0)} bytes`
                      : ''}
                  </td>
                  <td className="mono" title={`prev: ${entry.prevHash}\nhash: ${entry.entryHash}`}>
                    {entry.entryHash.slice(0, 12)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
