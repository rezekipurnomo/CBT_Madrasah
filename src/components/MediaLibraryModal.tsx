import React, { useState, useMemo } from 'react';
import { MediaLibraryItem } from '../types';
import { processQuestionImageFileWithMeta, sanitizeImageSrc } from '../utils/imageUploadHelper';
import {
  X,
  Upload,
  Search,
  Trash2,
  ZoomIn,
  Check,
  Edit3,
  Image as ImageIcon,
  Loader2,
  FolderOpen
} from 'lucide-react';

export type MediaSelectMode = 'manage' | 'insert-text' | 'stem' | 'option';

interface MediaLibraryModalProps {
  isOpen: boolean;
  mode: MediaSelectMode;
  targetLabel?: string;
  mediaLibrary: MediaLibraryItem[];
  uploaderName: string;
  onAddItems: (items: MediaLibraryItem[]) => void;
  onUpdateItem: (item: MediaLibraryItem) => void;
  onDeleteItem: (id: string) => void;
  onSelectItem?: (item: MediaLibraryItem) => void;
  onZoomImage: (url: string, caption?: string) => void;
  onToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  onClose: () => void;
}

const CATEGORIES = ['Umum', 'Matematika', 'IPA', 'IPS', 'Bahasa', 'Agama'];

export const MediaLibraryModal: React.FC<MediaLibraryModalProps> = ({
  isOpen,
  mode,
  targetLabel,
  mediaLibrary,
  uploaderName,
  onAddItems,
  onUpdateItem,
  onDeleteItem,
  onSelectItem,
  onZoomImage,
  onToast,
  onClose
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [uploadCategory, setUploadCategory] = useState<string>('Umum');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [editingCategory, setEditingCategory] = useState<string>('Umum');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mediaLibrary.filter(item => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [mediaLibrary, searchQuery, categoryFilter]);

  if (!isOpen) return null;

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files: File[] = Array.from(fileList);
    e.target.value = '';

    setIsUploading(true);
    const created: MediaLibraryItem[] = [];
    let failedCount = 0;

    for (const file of files) {
      try {
        const meta = await processQuestionImageFileWithMeta(file, {
          maxDimension: 1200,
          quality: 0.84
        });
        const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Gambar Soal';
        created.push({
          id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: baseName,
          category: uploadCategory,
          dataUrl: meta.dataUrl,
          width: meta.width,
          height: meta.height,
          sizeBytes: meta.sizeBytes,
          uploadedBy: uploaderName,
          createdAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
        });
      } catch {
        failedCount += 1;
      }
    }

    setIsUploading(false);

    if (created.length > 0) {
      onAddItems(created);
      onToast(
        `${created.length} gambar berhasil diunggah ke Pustaka Gambar${failedCount > 0 ? ` (${failedCount} gagal)` : ''}.`,
        'success'
      );
    } else if (failedCount > 0) {
      onToast('Gagal mengunggah gambar. Pastikan format PNG/JPG/WEBP/GIF dan ukuran <= 10 MB.', 'error');
    }
  };

  const getModeTitle = () => {
    if (mode === 'insert-text') return 'Sisipkan Gambar ke Editor Teks Soal';
    if (mode === 'stem') return 'Pilih Gambar Utama Soal dari Pustaka';
    if (mode === 'option') return `Pilih Gambar untuk ${targetLabel || 'Opsi Jawaban'}`;
    return 'Pustaka Gambar Soal CBT';
  };

  const getSelectButtonLabel = () => {
    if (mode === 'insert-text') return 'Sisipkan ke Teks';
    if (mode === 'stem') return 'Jadikan Gambar Soal';
    return 'Pilih untuk Opsi';
  };

  const formatKb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

  return (
    <div className="fixed inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center z-[70] p-3 sm:p-5">
      <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col border border-[var(--cbt-border-strong)] text-[var(--cbt-text-body)]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--cbt-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-[var(--cbt-text-primary)] truncate">
                {getModeTitle()}
              </h3>
              <p className="text-[11px] text-[var(--cbt-text-secondary)] truncate">
                Unggah, kelompokkan, dan sisipkan gambar diagram, grafik, atau ilustrasi ke butir soal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload + Search Toolbar */}
        <div className="px-5 py-3.5 bg-[var(--cbt-bg-subtle)] border-b border-[var(--cbt-border)] flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari nama gambar..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="px-2.5 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
            >
              <option value="all">Semua Kategori</option>
              {CATEGORIES.map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={uploadCategory}
              onChange={e => setUploadCategory(e.target.value)}
              className="px-2.5 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-secondary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              title="Kategori untuk gambar yang diunggah"
            >
              {CATEGORIES.map(cat => (
                <option key={cat} value={cat}>
                  Folder: {cat}
                </option>
              ))}
            </select>

            <label
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs ${
                isUploading
                  ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-muted)] border border-[var(--cbt-border)] cursor-wait'
                  : 'bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white'
              }`}
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{isUploading ? 'Mengunggah...' : 'Unggah Gambar'}</span>
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={isUploading}
                onChange={handleUploadFiles}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Media Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {filteredItems.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-[var(--cbt-text-muted)]">
              <ImageIcon className="w-10 h-10 mx-auto opacity-40" />
              <div className="text-sm font-semibold text-[var(--cbt-text-secondary)]">
                {mediaLibrary.length === 0
                  ? 'Pustaka Gambar masih kosong'
                  : 'Tidak ada gambar yang sesuai filter pencarian'}
              </div>
              <p className="text-xs max-w-md mx-auto">
                Klik "Unggah Gambar" untuk menambahkan diagram, tabel, grafik, atau ilustrasi agar mudah dipakai ulang di banyak soal.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filteredItems.map(item => {
                const safeSrc = sanitizeImageSrc(item.dataUrl);
                const isEditing = editingId === item.id;
                const isConfirmDelete = confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id}
                    className="bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] overflow-hidden flex flex-col justify-between group hover:border-[var(--cbt-accent)] transition-all"
                  >
                    {/* Thumbnail */}
                    <div className="relative h-36 bg-[var(--cbt-bg-card)] border-b border-[var(--cbt-border)] flex items-center justify-center p-2">
                      {safeSrc ? (
                        <img
                          src={safeSrc}
                          alt={item.name}
                          onClick={() => onZoomImage(safeSrc, item.name)}
                          className="max-h-full max-w-full object-contain cursor-zoom-in rounded-lg"
                        />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-[var(--cbt-text-muted)]" />
                      )}
                      {safeSrc && (
                        <button
                          type="button"
                          onClick={() => onZoomImage(safeSrc, item.name)}
                          className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Zoom Gambar"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-mono">
                        {item.width && item.height ? `${item.width}×${item.height} • ` : ''}
                        {formatKb(item.sizeBytes)}
                      </span>
                    </div>

                    {/* Metadata / Rename */}
                    <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                      {isEditing ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={editingName}
                            onChange={e => setEditingName(e.target.value)}
                            className="w-full px-2 py-1 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-accent)] rounded-lg text-[var(--cbt-text-primary)] focus:outline-none"
                            placeholder="Nama gambar..."
                          />
                          <div className="flex items-center gap-1">
                            <select
                              value={editingCategory}
                              onChange={e => setEditingCategory(e.target.value)}
                              className="flex-1 px-1.5 py-1 text-[11px] bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-lg text-[var(--cbt-text-primary)]"
                            >
                              {CATEGORIES.map(cat => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingName.trim()) {
                                  onUpdateItem({
                                    ...item,
                                    name: editingName.trim(),
                                    category: editingCategory
                                  });
                                }
                                setEditingId(null);
                              }}
                              className="p-1.5 rounded-lg bg-[var(--cbt-accent)] text-white"
                              title="Simpan"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div
                            className="text-xs font-bold text-[var(--cbt-text-primary)] truncate"
                            title={item.name}
                          >
                            {item.name}
                          </div>
                          <div className="text-[10px] text-[var(--cbt-text-muted)] mt-0.5 flex items-center justify-between">
                            <span>{item.category}</span>
                            <span>{item.uploadedBy}</span>
                          </div>
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex items-center gap-1.5 pt-1">
                        {mode !== 'manage' && onSelectItem ? (
                          <button
                            type="button"
                            onClick={() => onSelectItem(item)}
                            className="flex-1 py-1.5 px-2 rounded-lg bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-[11px] font-bold transition-colors truncate"
                          >
                            {getSelectButtonLabel()}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => safeSrc && onZoomImage(safeSrc, item.name)}
                            className="flex-1 py-1.5 px-2 rounded-lg bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] text-[11px] font-semibold flex items-center justify-center gap-1"
                          >
                            <ZoomIn className="w-3 h-3" />
                            <span>Pratinjau</span>
                          </button>
                        )}

                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditingName(item.name);
                              setEditingCategory(item.category);
                              setConfirmDeleteId(null);
                            }}
                            className="p-1.5 rounded-lg bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border)] text-[var(--cbt-text-secondary)]"
                            title="Ubah Nama / Kategori"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {isConfirmDelete ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteItem(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-rose-600 text-white text-[10px] font-bold"
                            title="Klik untuk konfirmasi hapus"
                          >
                            Hapus?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-1.5 rounded-lg bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-rose-bg)] border border-[var(--cbt-border)] text-[var(--cbt-text-muted)] hover:text-[var(--cbt-rose-text)]"
                            title="Hapus dari Pustaka"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--cbt-border)] flex items-center justify-between text-xs text-[var(--cbt-text-muted)]">
          <span>{mediaLibrary.length} gambar tersimpan di pustaka</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] font-semibold"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
