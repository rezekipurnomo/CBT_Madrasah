import React, { useState, useRef, useEffect } from 'react';
import { Palette, Check, Sun, Moon } from 'lucide-react';
import { useTheme, THEME_OPTIONS } from '../context/ThemeContext';

interface ThemeSwitcherProps {
  compact?: boolean;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ compact = false }) => {
  const { theme, setTheme, currentThemeOption } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const lightGreenThemes = THEME_OPTIONS.filter(t => t.isLight);
  const darkThemes = THEME_OPTIONS.filter(t => !t.isLight);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="flex items-center space-x-2 px-2.5 py-1.5 rounded-lg border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-xs text-[var(--cbt-text-primary)] transition-colors whitespace-nowrap shrink-0 shadow-xs"
        title="Pilih Tema Tampilan"
      >
        <span
          className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
          style={{ backgroundColor: currentThemeOption.swatches.accent }}
        />
        {!compact && (
          <span className="hidden md:inline font-semibold max-w-[120px] truncate">
            {currentThemeOption.name}
          </span>
        )}
        {compact && (
          <span className="font-semibold">Tema</span>
        )}
        <Palette className="w-3.5 h-3.5 text-[var(--cbt-accent-text)] shrink-0" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 bg-[var(--cbt-bg-card)] rounded-2xl shadow-xl border border-[var(--cbt-border-strong)] py-2.5 z-50 text-[var(--cbt-text-body)]">
          <div className="px-3.5 pb-2 border-b border-[var(--cbt-border)] flex items-center justify-between">
            <span className="text-[11px] font-bold text-[var(--cbt-text-primary)] flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
              <span>Pilihan Tema Terang Hijau</span>
            </span>
            <span className="text-[10px] text-[var(--cbt-text-muted)]">4 Varian</span>
          </div>

          <div className="p-1.5 space-y-1">
            {lightGreenThemes.map(opt => {
              const isSelected = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTheme(opt.id);
                    setOpen(false);
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl text-left transition-colors flex items-center justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)]'
                      : 'hover:bg-[var(--cbt-bg-elevated)] border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="flex items-center -space-x-1 shrink-0">
                      <span
                        className="w-4 h-4 rounded-full border border-black/15"
                        style={{ backgroundColor: opt.swatches.canvas }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-black/15"
                        style={{ backgroundColor: opt.swatches.shell }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-black/15"
                        style={{ backgroundColor: opt.swatches.accent }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--cbt-text-primary)] truncate">
                        {opt.name}
                      </div>
                      <div className="text-[10px] text-[var(--cbt-text-secondary)] truncate">
                        {opt.subtitle}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="w-4 h-4 text-[var(--cbt-accent-text)] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="px-3.5 pt-2 pb-1 mt-1 border-t border-[var(--cbt-border)]">
            <span className="text-[10px] font-semibold text-[var(--cbt-text-muted)] flex items-center gap-1.5">
              <Moon className="w-3 h-3" />
              <span>Mode Alternatif</span>
            </span>
          </div>
          <div className="px-1.5 pt-0.5">
            {darkThemes.map(opt => {
              const isSelected = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTheme(opt.id);
                    setOpen(false);
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl text-left transition-colors flex items-center justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)]'
                      : 'hover:bg-[var(--cbt-bg-elevated)] border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="flex items-center -space-x-1 shrink-0">
                      <span
                        className="w-4 h-4 rounded-full border border-white/20"
                        style={{ backgroundColor: opt.swatches.canvas }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/20"
                        style={{ backgroundColor: opt.swatches.accent }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--cbt-text-primary)] truncate">
                        {opt.name}
                      </div>
                      <div className="text-[10px] text-[var(--cbt-text-secondary)] truncate">
                        {opt.subtitle}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="w-4 h-4 text-[var(--cbt-accent-text)] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
