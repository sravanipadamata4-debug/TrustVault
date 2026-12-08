export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getFileCategory(mimeType: string, filename: string): 'pdf' | 'image' | 'text' | 'other' {
  const mime = (mimeType || '').toLowerCase();
  const ext = (filename || '').toLowerCase();
  if (mime === 'application/pdf' || ext.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    ext.endsWith('.md') ||
    ext.endsWith('.csv') ||
    ext.endsWith('.txt') ||
    ext.endsWith('.json')
  ) {
    return 'text';
  }
  return 'other';
}
