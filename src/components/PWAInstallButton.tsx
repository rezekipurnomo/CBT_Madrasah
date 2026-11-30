import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center space-x-1.5 rounded-xl bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white font-bold shadow-xs transition-all active:scale-95 ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
        }`}
        title="Pasang CBT Madrasah sebagai aplikasi luring (PWA)"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center space-x-1.5 rounded-xl border border-[var(--cbt-accent-border)] bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] font-semibold transition-colors ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
          title="Panduan pasang aplikasi di iPhone / iPad"
        >
          <Share className="w-3.5 h-3.5" />
          <span>Install iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] p-6 shadow-xl text-[var(--cbt-text-body)] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[var(--cbt-text-primary)]">
                  Pasang CBT di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
                1. Ketuk tombol <strong>Bagikan (Share)</strong> di bilah Safari.<br />
                2. Gulir ke bawah dan ketuk <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.<br />
                3. Buka aplikasi dari layar utama agar ujian luring tetap lancar.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] py-2 text-xs font-bold text-white"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
