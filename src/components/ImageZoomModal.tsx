import React, { useState, useEffect } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { sanitizeImageSrc } from '../utils/imageUploadHelper';

interface ImageZoomModalProps {
  imageUrl: string | null;
  caption?: string;
  onClose: () => void;
}

export const ImageZoomModal: React.FC<ImageZoomModalProps> = ({ imageUrl, caption, onClose }) => {
  const [zoomScale, setZoomScale] = useState<number>(1);

  useEffect(() => {
    setZoomScale(1);
  }, [imageUrl]);

  useEffect(() => {
    if (!imageUrl) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === '+' || e.key === '=') setZoomScale(s => Math.min(3, Number((s + 0.25).toFixed(2))));
      else if (e.key === '-') setZoomScale(s => Math.max(0.5, Number((s - 0.25).toFixed(2))));
      else if (e.key === '0') setZoomScale(1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imageUrl, onClose]);

  const safeSrc = sanitizeImageSrc(imageUrl);
  if (!safeSrc) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center z-[80] p-3 sm:p-6"
    >
      {/* Top Zoom Toolbar */}
      <div
        onClick={e => e.stopPropagation()}
        className="mb-3 flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] shadow-xl text-xs"
      >
        <button
          type="button"
          onClick={() => setZoomScale(s => Math.max(0.5, Number((s - 0.25).toFixed(2))))}
          disabled={zoomScale <= 0.5}
          className="p-1.5 rounded-lg bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] disabled:opacity-40 border border-[var(--cbt-border)]"
          title="Perkecil (-)"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <span className="px-2.5 py-1 font-mono font-bold text-[var(--cbt-text-primary)] min-w-[54px] text-center">
          {Math.round(zoomScale * 100)}%
        </span>

        <button
          type="button"
          onClick={() => setZoomScale(s => Math.min(3, Number((s + 0.25).toFixed(2))))}
          disabled={zoomScale >= 3}
          className="p-1.5 rounded-lg bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] disabled:opacity-40 border border-[var(--cbt-border)]"
          title="Perbesar (+)"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setZoomScale(1)}
          className="px-2.5 py-1.5 rounded-lg bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-text-primary)] border border-[var(--cbt-border)] flex items-center gap-1 font-semibold"
          title="Reset Ukuran Asli (0)"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>

        <div className="h-4 w-px bg-[var(--cbt-border-strong)] mx-1" />

        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-1.5 rounded-lg bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] font-bold flex items-center gap-1 hover:opacity-90"
          title="Tutup (Esc)"
        >
          <X className="w-3.5 h-3.5" />
          <span>Tutup</span>
        </button>
      </div>

      {/* Scrollable Zoom Canvas */}
      <div
        onClick={e => e.stopPropagation()}
        className="max-w-5xl max-h-[82vh] overflow-auto bg-[var(--cbt-bg-card)] rounded-2xl p-3 border border-[var(--cbt-border-strong)] shadow-2xl flex flex-col items-center"
      >
        <img
          src={safeSrc}
          alt={caption || 'Tampilan penuh gambar'}
          referrerPolicy="no-referrer"
          onClick={() => setZoomScale(s => (s >= 2 ? 1 : Number((s + 0.5).toFixed(2))))}
          style={{
            transform: `scale(${zoomScale})`,
            transformOrigin: 'top center',
            transition: 'transform 150ms ease',
          }}
          className="max-h-[72vh] w-auto max-w-full object-contain rounded-xl cursor-zoom-in select-none"
        />
        {caption && (
          <div className="mt-2 text-xs font-medium text-[var(--cbt-text-secondary)] text-center">
            {caption}
          </div>
        )}
      </div>
    </div>
  );
};
