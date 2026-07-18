import React from 'react';
import { BatchFile, ExportFormat } from '../types';
import { FileImage, CheckCircle2, Loader2, Cloud, Download, Trash2, AlertCircle } from 'lucide-react';

interface FileListItemProps {
  item: BatchFile;
  isSelected: boolean;
  onSelect: () => void;
  onRemove: () => void;
  onDownload: () => void;
}

export default function FileListItem({
  item,
  isSelected,
  onSelect,
  onRemove,
  onDownload
}: FileListItemProps) {
  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getStatusBadge = () => {
    switch (item.status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 size={13} className="text-emerald-500" />
            Concluído
          </span>
        );
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 animate-pulse">
            <Loader2 size={13} className="animate-spin text-indigo-500" />
            Processando
          </span>
        );
      case 'saving_drive':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 animate-pulse">
            <Cloud size={13} className="animate-bounce text-amber-500" />
            Salvando Drive
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
            <AlertCircle size={13} className="text-rose-500" />
            Falhou
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
            Na fila
          </span>
        );
    }
  };

  return (
    <div
      id={`file-item-${item.id}`}
      onClick={onSelect}
      className={`group relative flex items-center justify-between gap-4 p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
        isSelected
          ? 'border-indigo-500 bg-indigo-50/40 shadow-sm'
          : 'border-slate-150 bg-white hover:border-slate-300 hover:bg-slate-50/60'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {/* Preview image or icon */}
        <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 flex-shrink-0 flex items-center justify-center">
          {item.originalUrl ? (
            <img
              src={item.originalUrl}
              alt={item.name}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <FileImage size={20} className="text-slate-400" />
          )}
          {item.status === 'processing' && (
            <div className="absolute inset-0 bg-indigo-900/10 flex items-center justify-center">
              <span className="text-[10px] font-bold text-indigo-700 bg-white px-1 py-0.5 rounded shadow">
                {item.progress}%
              </span>
            </div>
          )}
        </div>

        {/* Text Info */}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-800 truncate" title={item.name}>
            {item.name}
          </p>
          <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
            <span>{formatSize(item.size)}</span>
            <span>•</span>
            {getStatusBadge()}
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-1.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
        {item.status === 'completed' && item.processedUrl && (
          <>
            {item.driveUrl && (
              <a
                id={`drive-link-${item.id}`}
                href={item.driveUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                title="Ver no Google Drive"
              >
                <Cloud size={16} />
              </a>
            )}
            <button
              id={`download-item-btn-${item.id}`}
              onClick={onDownload}
              className="p-1.5 rounded-lg text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 transition-colors"
              title="Baixar imagem"
            >
              <Download size={16} />
            </button>
          </>
        )}
        <button
          id={`remove-item-btn-${item.id}`}
          onClick={onRemove}
          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
          title="Remover da lista"
        >
          <Trash2 size={16} />
        </button>
      </div>

      {/* Progress slider on the bottom of the card for active items */}
      {item.status === 'processing' && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-100 rounded-b-xl overflow-hidden">
          <div
            className="h-full bg-indigo-500 transition-all duration-300"
            style={{ width: `${item.progress}%` }}
          />
        </div>
      )}
    </div>
  );
}
