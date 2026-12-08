import { File, FileCode2, FileSpreadsheet, FileText, Image as ImageIcon } from 'lucide-react';
import { getFileCategory } from '../utils/format';

interface FileTypeIconProps {
  mimeType: string;
  filename: string;
  className?: string;
}

export function FileTypeIcon({ mimeType, filename, className = 'h-5 w-5' }: FileTypeIconProps) {
  const lower = (filename || '').toLowerCase();
  const category = getFileCategory(mimeType, filename);

  if (category === 'pdf') {
    return <FileText className={`${className} text-rose-400`} />;
  }
  if (category === 'image') {
    return <ImageIcon className={`${className} text-cyan-400`} />;
  }
  if (lower.endsWith('.csv') || lower.endsWith('.xlsx')) {
    return <FileSpreadsheet className={`${className} text-emerald-400`} />;
  }
  if (
    lower.endsWith('.json') ||
    lower.endsWith('.html') ||
    lower.endsWith('.svg') ||
    lower.endsWith('.ts') ||
    lower.endsWith('.js')
  ) {
    return <FileCode2 className={`${className} text-violet-400`} />;
  }
  if (category === 'text') {
    return <FileText className={`${className} text-blue-400`} />;
  }
  return <File className={`${className} text-slate-400`} />;
}
