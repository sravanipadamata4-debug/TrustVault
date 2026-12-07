import { useEffect, useState } from 'react';
import { Download, Eye, Lock, X } from 'lucide-react';

interface DocumentViewerModalProps {
  title: string;
  mimeType: string;
  viewUrl: string;
  downloadUrl?: string;
  canDownload: boolean;
  onClose: () => void;
}

export function DocumentViewerModal({
  title,
  mimeType,
  viewUrl,
  downloadUrl,
  canDownload,
  onClose,
}: DocumentViewerModalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [resolvedMime, setResolvedMime] = useState<string>(mimeType);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function loadPreview() {
      setLoading(true);
      setError(null);
      setTextContent(null);
      setBlobUrl(null);

      try {
        const res = await fetch(viewUrl, { credentials: 'include', cache: 'no-store' });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error((data as { error?: string }).error || `Access refused (${res.status})`);
        }

        const contentType = (res.headers.get('content-type') || mimeType).split(';')[0].trim().toLowerCase();
        if (!active) return;
        setResolvedMime(contentType);

        if (contentType.startsWith('text/') || contentType === 'application/json') {
          const text = await res.text();
          if (active) setTextContent(text);
        } else if (contentType === 'application/pdf' || contentType.startsWith('image/')) {
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          if (active) setBlobUrl(objectUrl);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load document');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPreview();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewUrl, mimeType]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{title}</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
              <span className="badge badge-slate">{resolvedMime}</span>
              {canDownload ? (
                <span className="badge badge-green">
                  <Download size={12} /> Download Permitted
                </span>
              ) : (
                <span className="badge badge-amber">
                  <Lock size={12} /> View Only (Server-Enforced)
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {canDownload && downloadUrl && (
              <a className="btn btn-primary btn-sm" href={downloadUrl} style={{ textDecoration: 'none' }}>
                <Download size={14} /> Download
              </a>
            )}
            <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close viewer">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="modal-body" onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}>
          {loading && <div className="empty-state">Decrypting &amp; verifying server authorization...</div>}

          {error && <div className="alert alert-error">{error}</div>}

          {!loading && !error && textContent !== null && (
            <pre className="viewer-text">{textContent}</pre>
          )}

          {!loading && !error && blobUrl && resolvedMime === 'application/pdf' && (
            <iframe
              className="viewer-frame"
              title={title}
              src={canDownload ? blobUrl : `${blobUrl}#toolbar=0&navpanes=0`}
            />
          )}

          {!loading && !error && blobUrl && resolvedMime.startsWith('image/') && (
            <div style={{ textAlign: 'center', background: '#f8fafc', padding: '1rem', borderRadius: '8px' }}>
              <img
                src={blobUrl}
                alt={title}
                style={{ maxWidth: '100%', maxHeight: '60vh', borderRadius: '6px', userSelect: 'none' }}
                draggable={canDownload}
              />
            </div>
          )}

          {!loading && !error && textContent === null && !blobUrl && (
            <div className="empty-state">
              <Eye size={28} style={{ marginBottom: '0.5rem', opacity: 0.6 }} />
              <div>Inline preview is not available for binary file type <span className="mono">{resolvedMime}</span>.</div>
              {!canDownload && (
                <div style={{ marginTop: '0.35rem', fontSize: '0.84rem' }}>
                  You have view-only access; download is blocked by server policy.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
