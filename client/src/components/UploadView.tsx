import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileUp,
  Lock,
  Share2,
  UploadCloud,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { OwnedDocument } from '../types';
import { formatBytes } from '../utils/format';
import { FileTypeIcon } from './FileTypeIcon';

interface UploadViewProps {
  onUploaded: (doc: OwnedDocument) => void;
  onViewDoc: (doc: OwnedDocument) => void;
  onShareDoc: (doc: OwnedDocument) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

const MAX_BYTES = 10 * 1024 * 1024; // Matches server default MAX_UPLOAD_MB=10

export function UploadView({ onUploaded, onViewDoc, onShareDoc, onNotify }: UploadViewProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [uploadedDoc, setUploadedDoc] = useState<OwnedDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function selectFile(file: File | null) {
    setError(null);
    setUploadedDoc(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`File size (${formatBytes(file.size)}) exceeds the 10 MB server limit.`);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    selectFile(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setProgress(5);
    setError(null);

    try {
      const res = await api.uploadDocumentWithProgress(selectedFile, title, (pct) => {
        setProgress(pct);
      });
      setUploadedDoc(res.document);
      setSelectedFile(null);
      setTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      onUploaded(res.document);
      onNotify(
        'success',
        'Document uploaded privately',
        `"${res.document.title}" is now secured in your vault.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setError(msg);
      onNotify('error', 'Upload failed', msg);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="animate-fade-slide mx-auto max-w-3xl space-y-6">
      <div className="glass-card rounded-2xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white">Upload Confidential Document</h2>
            <p className="mt-1 text-sm text-slate-400">
              Files are private by default, stored off-webroot with a SHA-256 checksum, and accessible
              only to you until shared.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <Lock className="h-3.5 w-3.5" /> Private by Default
          </span>
        </div>

        <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
          {/* Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
              dragging
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-slate-700 bg-slate-950/50 hover:border-blue-500/60 hover:bg-slate-900/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
            />
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/20 to-violet-500/20 text-cyan-400 ring-1 ring-blue-500/30">
              <UploadCloud className="h-7 w-7" />
            </div>
            <p className="mt-4 text-sm font-semibold text-white">
              Drag and drop your document here, or <span className="text-cyan-400">browse files</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Supports PDF, text, markdown, CSV, JSON, images, and binaries up to 10 MB
            </p>
          </div>

          {/* Selected File Details */}
          {selectedFile && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <FileTypeIcon
                  mimeType={selectedFile.type}
                  filename={selectedFile.name}
                  className="h-6 w-6 shrink-0"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{selectedFile.name}</p>
                  <p className="text-xs text-slate-300">
                    {formatBytes(selectedFile.size)} · {selectedFile.type || 'application/octet-stream'}
                  </p>
                </div>
              </div>
              {!uploading && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                  aria-label="Remove selected file"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          <div>
            <label htmlFor="vault-doc-title" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Document Title <span className="text-slate-500">(optional — defaults to filename)</span>
            </label>
            <input
              id="vault-doc-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Board Resolution Q4 2026"
              maxLength={180}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
            />
          </div>

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-cyan-300">
                <span>Uploading &amp; sealing audit entry...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-cyan-400 transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-medium text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-violet-600 to-cyan-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:brightness-110 disabled:opacity-50"
            >
              <FileUp className="h-4 w-4" />
              {uploading ? 'Uploading...' : 'Upload Private Document'}
            </button>
          </div>
        </form>
      </div>

      {uploadedDoc && (
        <div className="glass-card animate-fade-slide flex flex-col justify-between gap-4 rounded-2xl border-emerald-500/40 p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold text-white">Upload Verified &amp; Logged</h3>
              <p className="mt-0.5 text-xs text-slate-300">
                <span className="font-semibold text-white">{uploadedDoc.title}</span> ({formatBytes(uploadedDoc.sizeBytes)})
                · SHA-256: <span className="font-mono text-cyan-300">{uploadedDoc.sha256Checksum.slice(0, 14)}…</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onViewDoc(uploadedDoc)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Eye className="h-3.5 w-3.5" /> View
            </button>
            <button
              type="button"
              onClick={() => onShareDoc(uploadedDoc)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Share2 className="h-3.5 w-3.5" /> Share Access
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
