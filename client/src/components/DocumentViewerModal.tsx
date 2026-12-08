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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-card animate-fade-slide flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-white">{title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                {resolvedMime}
              </span>
              {canDownload ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <Download className="h-3 w-3" /> Download Permitted
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                  <Lock className="h-3 w-3" /> View Only (Server-Enforced)
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canDownload && downloadUrl && (
              <a
                href={downloadUrl}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Close viewer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div
          className="overflow-y-auto p-6"
          onContextMenu={!canDownload ? (e) => e.preventDefault() : undefined}
        >
          {loading && (
            <div className="flex h-56 items-center justify-center text-sm text-slate-400">
              Verifying server authorization &amp; loading document...
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && textContent !== null && (
            <pre className="max-h-[62vh] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
              {textContent}
            </pre>
          )}

          {!loading && !error && blobUrl && resolvedMime === 'application/pdf' && (
            <iframe
              className="h-[62vh] w-full rounded-xl border border-slate-800 bg-slate-900"
              title={title}
              src={canDownload ? blobUrl : `${blobUrl}#toolbar=0&navpanes=0`}
            />
          )}

          {!loading && !error && blobUrl && resolvedMime.startsWith('image/') && (
            <div className="flex justify-center rounded-xl border border-slate-800 bg-slate-950/80 p-4">
              <img
                src={blobUrl}
                alt={title}
                className="max-h-[60vh] max-w-full select-none rounded-lg"
                draggable={canDownload}
              />
            </div>
          )}

          {!loading && !error && textContent === null && !blobUrl && (
            <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center text-slate-400">
              <Eye className="mx-auto h-8 w-8 text-slate-500" />
              <p className="mt-3 text-sm font-medium text-slate-200">
                Inline preview is not available for <span className="font-mono">{resolvedMime}</span>.
              </p>
              {!canDownload && (
                <p className="mt-1 text-xs text-slate-400">
                  You have view-only access; download is blocked by server policy.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
