import React, { useState, useMemo, useEffect } from 'react';
import { useCBT } from '../context/CBTContext';
import { KisiKisi, KisiKisiItem, CognitiveLevel } from '../types';
import { generateKisiKisiPDF } from '../utils/pdfGenerator';
import { exportKisiKisiToExcel } from '../utils/excelHelper';
import {
  ListChecks,
  RefreshCw,
  FileSpreadsheet,
  Printer,
  Search,
  Edit3,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  SlidersHorizontal,
  X,
  ArrowRight,
  RotateCcw
} from 'lucide-react';

interface KisiKisiManagerProps {
  onNavigateToBank?: (bankId: string) => void;
}

export const KisiKisiManager: React.FC<KisiKisiManagerProps> = ({ onNavigateToBank }) => {
  const {
    questionBanks,
    questions,
    kisiKisiList,
    madrasah,
    exams,
    generateKisiKisiForBank,
    updateKisiKisi,
    updateKisiKisiItem,
    showToast
  } = useCBT();

  const [selectedBankId, setSelectedBankId] = useState<string>(() => {
    const saved = localStorage.getItem('CBT_MADRASAH_SELECTED_QBANK_ID');
    return saved && questionBanks.some(b => b.id === saved)
      ? saved
      : questionBanks[0]?.id || '';
  });

  useEffect(() => {
    if (selectedBankId) {
      localStorage.setItem('CBT_MADRASAH_SELECTED_QBANK_ID', selectedBankId);
    }
  }, [selectedBankId]);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [filterBentuk, setFilterBentuk] = useState<string>('all');

  // Edit Item Modal
  const [editingItem, setEditingItem] = useState<KisiKisiItem | null>(null);
  const [editKompetensi, setEditKompetensi] = useState<string>('');
  const [editMateri, setEditMateri] = useState<string>('');
  const [editIndikator, setEditIndikator] = useState<string>('');
  const [editLevel, setEditLevel] = useState<CognitiveLevel>('L2 (C3)');

  // Edit Metadata Modal
  const [showMetaModal, setShowMetaModal] = useState<boolean>(false);
  const [metaJudul, setMetaJudul] = useState<string>('');
  const [metaKurikulum, setMetaKurikulum] = useState<KisiKisi['kurikulum']>('Kurikulum Merdeka (KMA 450)');
  const [metaJenisAsesmen, setMetaJenisAsesmen] = useState<string>('');
  const [metaPenyusun, setMetaPenyusun] = useState<string>('');
  const [metaAlokasiWaktu, setMetaAlokasiWaktu] = useState<number>(90);

  const activeBank = questionBanks.find(b => b.id === selectedBankId) || questionBanks[0];
  const bankQuestions = useMemo(
    () => (activeBank ? questions.filter(q => q.bankId === activeBank.id) : []),
    [questions, activeBank]
  );

  const activeKisi = useMemo(
    () => (activeBank ? kisiKisiList.find(k => k.bankId === activeBank.id) : undefined),
    [kisiKisiList, activeBank]
  );

  // Auto-ensure Kisi-Kisi exists if the bank already has questions
  useEffect(() => {
    if (activeBank && bankQuestions.length > 0 && !activeKisi) {
      generateKisiKisiForBank(activeBank.id, { silent: true });
    }
  }, [activeBank, bankQuestions.length, activeKisi, generateKisiKisiForBank]);

  const items = activeKisi?.items || [];
  const isOutOfSync = Boolean(
    activeBank &&
      activeKisi &&
      items.length !== bankQuestions.length
  );

  const filteredItems = useMemo(() => {
    return items.filter(item => {
      if (filterLevel !== 'all' && item.levelKognitif !== filterLevel) return false;
      if (filterBentuk !== 'all' && item.bentukSoal !== filterBentuk) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.kompetensiDasar.toLowerCase().includes(q) ||
          item.materiPokok.toLowerCase().includes(q) ||
          item.indikatorSoal.toLowerCase().includes(q) ||
          String(item.nomorSoal).includes(q)
        );
      }
      return true;
    });
  }, [items, filterLevel, filterBentuk, searchQuery]);

  const stats = useMemo(() => {
    const total = items.length;
    const totalBobot = items.reduce((acc, it) => {
      const b = Number(it.bobot);
      return acc + (Number.isFinite(b) ? b : 0);
    }, 0);
    const l1 = items.filter(it => it.levelKognitif.startsWith('L1')).length;
    const l2 = items.filter(it => it.levelKognitif.startsWith('L2')).length;
    const l3 = items.filter(it => it.levelKognitif.startsWith('L3')).length;

    const mudah = items.filter(it => it.tingkatKesulitan === 'Mudah').length;
    const sedang = items.filter(it => it.tingkatKesulitan === 'Sedang').length;
    const sukar = items.filter(it => it.tingkatKesulitan === 'Sukar').length;

    const bentukCounts = items.reduce<Record<string, number>>((acc, it) => {
      acc[it.bentukSoal] = (acc[it.bentukSoal] || 0) + 1;
      return acc;
    }, {});

    return { total, totalBobot, l1, l2, l3, mudah, sedang, sukar, bentukCounts };
  }, [items]);

  const uniqueBentukList = useMemo(
    () => Array.from(new Set(items.map(it => it.bentukSoal))),
    [items]
  );

  const [pendingRegenBankId, setPendingRegenBankId] = React.useState<string | null>(null);

  const handleGenerate = (forceRegenerate: boolean) => {
    if (!activeBank) return;
    if (bankQuestions.length === 0) {
      showToast('Bank soal ini belum memiliki butir soal. Buat soal terlebih dahulu.', 'warning');
      return;
    }
    const hasManualEdits = items.some(it => it.isEditedManually);
    if (forceRegenerate && hasManualEdits) {
      setPendingRegenBankId(activeBank.id);
      return;
    }
    generateKisiKisiForBank(activeBank.id, { forceRegenerate });
  };

  const openEditItem = (item: KisiKisiItem) => {
    setEditingItem(item);
    setEditKompetensi(item.kompetensiDasar);
    setEditMateri(item.materiPokok);
    setEditIndikator(item.indikatorSoal);
    setEditLevel(item.levelKognitif);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKisi || !editingItem) return;
    if (!editIndikator.trim() || !editKompetensi.trim()) {
      showToast('Kompetensi dan indikator soal tidak boleh kosong.', 'error');
      return;
    }
    updateKisiKisiItem(activeKisi.id, {
      ...editingItem,
      kompetensiDasar: editKompetensi.trim(),
      materiPokok: editMateri.trim() || activeBank?.subjectName || 'Materi Pokok',
      indikatorSoal: editIndikator.trim(),
      levelKognitif: editLevel
    });
    setEditingItem(null);
  };

  const openMetaModal = () => {
    if (!activeKisi) return;
    setMetaJudul(activeKisi.judulKisi);
    setMetaKurikulum(activeKisi.kurikulum);
    setMetaJenisAsesmen(activeKisi.jenisAsesmen);
    setMetaPenyusun(activeKisi.penyusun);
    setMetaAlokasiWaktu(activeKisi.alokasiWaktuMenit);
    setShowMetaModal(true);
  };

  const handleSaveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKisi) return;
    updateKisiKisi({
      ...activeKisi,
      judulKisi: metaJudul.trim() || activeKisi.judulKisi,
      kurikulum: metaKurikulum,
      jenisAsesmen: metaJenisAsesmen.trim() || activeKisi.jenisAsesmen,
      penyusun: metaPenyusun.trim() || activeKisi.penyusun,
      alokasiWaktuMenit: Number(metaAlokasiWaktu) || 90
    });
    setShowMetaModal(false);
  };

  const handleExportPDF = () => {
    if (!activeKisi || activeKisi.items.length === 0) {
      showToast('Belum ada data kisi-kisi untuk dicetak ke PDF.', 'warning');
      return;
    }
    generateKisiKisiPDF(activeKisi, madrasah);
    showToast('Dokumen PDF Kisi-Kisi Soal berhasil diunduh!', 'success');
  };

  const handleExportExcel = () => {
    if (!activeKisi || activeKisi.items.length === 0) {
      showToast('Belum ada data kisi-kisi untuk diekspor ke Excel.', 'warning');
      return;
    }
    exportKisiKisiToExcel(activeKisi);
    showToast('Spreadsheet Excel Kisi-Kisi Soal berhasil diunduh!', 'success');
  };

  const relatedExam = activeBank ? exams.find(e => e.bankId === activeBank.id) : undefined;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl border border-[var(--cbt-border)] shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center space-x-3.5">
          <div className="p-3 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-xl shrink-0">
            <ListChecks className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--cbt-text-primary)] tracking-tight">Kisi-Kisi Penulisan Soal</h1>
            <p className="text-xs text-[var(--cbt-text-secondary)] mt-0.5">
              Ter-generate otomatis setelah butir soal selesai dibuat atau diperbarui di Bank Soal.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => handleGenerate(false)}
            disabled={!activeBank || bankQuestions.length === 0}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] disabled:opacity-40 text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
            <span>Sinkronkan</span>
          </button>

          <button
            onClick={() => handleGenerate(true)}
            disabled={!activeBank || bankQuestions.length === 0}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] disabled:opacity-40 text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[var(--cbt-amber-text)]" />
            <span>Generate Ulang</span>
          </button>

          <button
            onClick={handleExportExcel}
            disabled={!activeKisi || items.length === 0}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] disabled:opacity-40 text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={handleExportPDF}
            disabled={!activeKisi || items.length === 0}
            className="flex items-center space-x-1.5 px-4 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] disabled:opacity-40 text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak PDF Resmi</span>
          </button>
        </div>
      </div>

      {/* Bank Selector & Document Identity Strip */}
      <div className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl border border-[var(--cbt-border)] shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[var(--cbt-border)]">
          <div className="flex-1 min-w-0">
            <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1.5">
              Pilih Bank Soal Sumber
            </label>
            <select
              value={activeBank?.id || ''}
              onChange={e => setSelectedBankId(e.target.value)}
              className="w-full md:max-w-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
            >
              {questionBanks.map(b => {
                const count = questions.filter(q => q.bankId === b.id).length;
                return (
                  <option key={b.id} value={b.id}>
                    [{b.kodeBank}] {b.namaBank} ({count} Butir Soal)
                  </option>
                );
              })}
            </select>
          </div>

          {activeBank && (
            <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
              {isOutOfSync ? (
                <div className="flex items-center gap-2 text-[var(--cbt-amber-text)] font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Perlu sinkronisasi ({bankQuestions.length} soal)</span>
                </div>
              ) : items.length > 0 ? (
                <div className="flex items-center gap-2 text-[var(--cbt-accent-text)] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Otomatis Tersinkron ({items.length} butir)</span>
                </div>
              ) : null}

              {activeKisi && (
                <button
                  onClick={openMetaModal}
                  className="flex items-center space-x-1.5 px-3 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-body)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--cbt-text-secondary)]" />
                  <span>Edit Identitas</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Clean Unboxed Identity Metadata */}
        {activeKisi && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-y-3 gap-x-6 text-xs">
            <div>
              <div className="text-[var(--cbt-text-muted)] text-[11px]">Mata Pelajaran & Kelas</div>
              <div className="text-[var(--cbt-text-primary)] font-semibold mt-0.5 truncate">
                {activeKisi.subjectName} · Kelas {activeKisi.tingkat} ({activeKisi.jenjang})
              </div>
            </div>
            <div>
              <div className="text-[var(--cbt-text-muted)] text-[11px]">Kurikulum & Jenis Asesmen</div>
              <div className="text-[var(--cbt-text-primary)] font-semibold mt-0.5 truncate">
                {activeKisi.kurikulum} · {activeKisi.jenisAsesmen}
              </div>
            </div>
            <div>
              <div className="text-[var(--cbt-text-muted)] text-[11px]">Guru Penyusun</div>
              <div className="text-[var(--cbt-text-primary)] font-semibold mt-0.5 truncate">
                {activeKisi.penyusun}
              </div>
            </div>
            <div>
              <div className="text-[var(--cbt-text-muted)] text-[11px]">Tahun / Semester & Waktu</div>
              <div className="text-[var(--cbt-text-primary)] font-semibold mt-0.5 tabular-nums">
                {activeKisi.tahunPelajaran} ({activeKisi.semester}) · {activeKisi.alokasiWaktuMenit} Menit
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Distribution Summary Strip (4 Single-Elevation Cards) */}
      {items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Total Cakupan Soal</div>
            <div className="text-2xl font-bold text-[var(--cbt-text-primary)] mt-1 font-mono tabular-nums">
              {stats.total} <span className="text-sm font-normal text-[var(--cbt-text-secondary)]">Butir</span>
            </div>
            <div className="text-xs text-[var(--cbt-text-secondary)] mt-2 tabular-nums">
              Akumulasi bobot: <strong className="text-[var(--cbt-accent-text)]">{stats.totalBobot} Poin</strong>
            </div>
          </div>

          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Sebaran Level Kognitif</div>
            <div className="flex items-baseline justify-between mt-1 font-mono tabular-nums text-sm font-bold text-[var(--cbt-text-primary)]">
              <span>L1: {stats.l1}</span>
              <span>L2: {stats.l2}</span>
              <span>L3: {stats.l3}</span>
            </div>
            <div className="w-full h-2 bg-[var(--cbt-bg-elevated)] rounded-full overflow-hidden flex mt-3">
              {stats.l1 > 0 && (
                <div
                  style={{ width: `${(stats.l1 / stats.total) * 100}%` }}
                  className="bg-sky-500 h-full"
                  title={`L1 (C1-C2): ${stats.l1}`}
                />
              )}
              {stats.l2 > 0 && (
                <div
                  style={{ width: `${(stats.l2 / stats.total) * 100}%` }}
                  className="bg-emerald-500 h-full"
                  title={`L2 (C3): ${stats.l2}`}
                />
              )}
              {stats.l3 > 0 && (
                <div
                  style={{ width: `${(stats.l3 / stats.total) * 100}%` }}
                  className="bg-amber-500 h-full"
                  title={`L3 (C4-C6): ${stats.l3}`}
                />
              )}
            </div>
          </div>

          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Tingkat Kesulitan</div>
            <div className="flex items-baseline justify-between mt-1 font-mono tabular-nums text-sm font-bold text-[var(--cbt-text-primary)]">
              <span className="text-[var(--cbt-accent-text)]">Mudah: {stats.mudah}</span>
              <span className="text-[var(--cbt-amber-text)]">Sedang: {stats.sedang}</span>
              <span className="text-[var(--cbt-rose-text)]">Sukar: {stats.sukar}</span>
            </div>
            <div className="w-full h-2 bg-[var(--cbt-bg-elevated)] rounded-full overflow-hidden flex mt-3">
              {stats.mudah > 0 && (
                <div
                  style={{ width: `${(stats.mudah / stats.total) * 100}%` }}
                  className="bg-emerald-500 h-full"
                />
              )}
              {stats.sedang > 0 && (
                <div
                  style={{ width: `${(stats.sedang / stats.total) * 100}%` }}
                  className="bg-amber-500 h-full"
                />
              )}
              {stats.sukar > 0 && (
                <div
                  style={{ width: `${(stats.sukar / stats.total) * 100}%` }}
                  className="bg-rose-500 h-full"
                />
              )}
            </div>
          </div>

          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Komposisi Bentuk Soal</div>
            <div className="text-xs text-[var(--cbt-text-primary)] font-medium mt-1.5 leading-relaxed tabular-nums">
              {Object.entries(stats.bentukCounts)
                .map(([bentuk, count]) => `${bentuk}: ${count}`)
                .join(' · ')}
            </div>
            {relatedExam && (
              <div className="text-[11px] text-[var(--cbt-text-muted)] mt-2 truncate">
                Ujian terkait: {relatedExam.namaUjian}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content: Empty State or Filter + Kisi-Kisi Matrix Table */}
      {!activeBank || bankQuestions.length === 0 ? (
        <div className="bg-[var(--cbt-bg-card)] p-12 rounded-2xl border border-[var(--cbt-border)] text-center space-y-3">
          <div className="w-12 h-12 bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border-strong)] rounded-xl flex items-center justify-center mx-auto text-[var(--cbt-text-muted)]">
            <BookOpen className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[var(--cbt-text-primary)]">Belum Ada Butir Soal pada Bank Ini</h3>
          <p className="text-xs text-[var(--cbt-text-secondary)] max-w-md mx-auto leading-relaxed">
            Kisi-kisi soal akan otomatis ter-generate lengkap beserta kompetensi, materi, indikator soal, dan level kognitif setelah Anda membuat soal di Bank Soal.
          </p>
          {onNavigateToBank && activeBank && (
            <button
              onClick={() => onNavigateToBank(activeBank.id)}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-colors mt-2"
            >
              <span>Buat Soal di Bank Soal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="bg-[var(--cbt-bg-card)] rounded-2xl border border-[var(--cbt-border)] shadow-xs overflow-hidden">
          {/* Table Filter Toolbar */}
          <div className="p-4 border-b border-[var(--cbt-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari kompetensi, materi pokok, atau indikator..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterLevel}
                onChange={e => setFilterLevel(e.target.value)}
                className="px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
              >
                <option value="all">Semua Level Kognitif</option>
                <option value="L1 (C1-C2)">L1 (C1-C2) Pemahaman</option>
                <option value="L2 (C3)">L2 (C3) Aplikasi</option>
                <option value="L3 (C4-C6)">L3 (C4-C6) Penalaran</option>
              </select>

              <select
                value={filterBentuk}
                onChange={e => setFilterBentuk(e.target.value)}
                className="px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
              >
                <option value="all">Semua Bentuk Soal</option>
                {uniqueBentukList.map(bentuk => (
                  <option key={bentuk} value={bentuk}>
                    {bentuk}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Kisi-Kisi Matrix Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--cbt-bg-subtle)] border-b border-[var(--cbt-border)] text-[11px] font-semibold text-[var(--cbt-text-secondary)]">
                  <th className="py-3 px-4 text-center w-14">No. Soal</th>
                  <th className="py-3 px-4 min-w-[210px]">Kompetensi / Capaian Pembelajaran</th>
                  <th className="py-3 px-4 min-w-[150px]">Materi Pokok</th>
                  <th className="py-3 px-4 min-w-[290px]">Indikator Soal</th>
                  <th className="py-3 px-4 whitespace-nowrap">Level Kognitif</th>
                  <th className="py-3 px-4 whitespace-nowrap">Bentuk Soal</th>
                  <th className="py-3 px-4 whitespace-nowrap">Kesulitan</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Bobot</th>
                  <th className="py-3 px-4 text-center w-16">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cbt-border)] text-xs">
                {filteredItems.length > 0 ? (
                  filteredItems.map(item => (
                    <tr
                      key={item.id}
                      className="hover:bg-[var(--cbt-bg-subtle)] transition-colors align-top"
                    >
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-[var(--cbt-accent-text)] tabular-nums">
                        #{item.nomorSoal}
                      </td>
                      <td className="py-3.5 px-4 text-[var(--cbt-text-body)] leading-relaxed">
                        {item.kompetensiDasar}
                      </td>
                      <td className="py-3.5 px-4 text-[var(--cbt-text-primary)] font-semibold">
                        {item.materiPokok}
                      </td>
                      <td className="py-3.5 px-4 text-[var(--cbt-text-body)] leading-relaxed">
                        <div>{item.indikatorSoal}</div>
                        <div className="text-[11px] text-[var(--cbt-text-muted)] mt-1">
                          {item.isEditedManually ? 'Disunting manual' : 'Otomatis dari butir soal'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[var(--cbt-text-primary)] tabular-nums">
                        {item.levelKognitif}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-[var(--cbt-text-body)]">
                        {item.bentukSoal}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={
                            item.tingkatKesulitan === 'Mudah'
                              ? 'text-[var(--cbt-accent-text)] font-semibold'
                              : item.tingkatKesulitan === 'Sedang'
                              ? 'text-[var(--cbt-amber-text)] font-semibold'
                              : 'text-[var(--cbt-rose-text)] font-semibold'
                          }
                        >
                          {item.tingkatKesulitan}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-[var(--cbt-text-primary)] tabular-nums">
                        {item.bobot}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => openEditItem(item)}
                          className="p-1.5 text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-accent-text)] hover:bg-[var(--cbt-bg-elevated)] rounded-lg transition-colors"
                          title="Edit Butir Kisi-Kisi"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-xs text-[var(--cbt-text-muted)]">
                      Tidak ada baris kisi-kisi yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {activeKisi && (
            <div className="px-4 py-3 bg-[var(--cbt-bg-subtle)] border-t border-[var(--cbt-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[var(--cbt-text-muted)]">
              <span>
                Kode Dokumen: <strong className="text-[var(--cbt-text-secondary)] font-mono">{activeKisi.kodeKisi}</strong> · Terakhir diperbarui: <span className="font-mono tabular-nums">{activeKisi.updatedAt}</span>
              </span>
              <span>
                Menampilkan {filteredItems.length} dari {items.length} indikator soal
              </span>
            </div>
          )}
        </div>
      )}

      {/* Modal: Edit Item Kisi-Kisi */}
      {editingItem && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveItem}
            className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-xl w-full p-6 border border-[var(--cbt-border-strong)] space-y-4 text-[var(--cbt-text-body)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">
                Edit Kisi-Kisi Soal #{editingItem.nomorSoal}
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Materi Pokok</label>
                <input
                  type="text"
                  required
                  value={editMateri}
                  onChange={e => setEditMateri(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Level Kognitif</label>
                <select
                  value={editLevel}
                  onChange={e => setEditLevel(e.target.value as CognitiveLevel)}
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                >
                  <option value="L1 (C1-C2)">L1 (C1-C2) Pengetahuan & Pemahaman</option>
                  <option value="L2 (C3)">L2 (C3) Aplikasi / Penerapan</option>
                  <option value="L3 (C4-C6)">L3 (C4-C6) Penalaran / HOTS</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">
                Kompetensi Dasar / Capaian Pembelajaran
              </label>
              <textarea
                rows={2}
                required
                value={editKompetensi}
                onChange={e => setEditKompetensi(e.target.value)}
                className="w-full p-3 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Indikator Soal</label>
              <textarea
                rows={3}
                required
                value={editIndikator}
                onChange={e => setEditIndikator(e.target.value)}
                className="w-full p-3 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>

            <div className="pt-3 border-t border-[var(--cbt-border)] flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-colors"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Edit Identitas Dokumen Kisi-Kisi */}
      {showMetaModal && activeKisi && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveMeta}
            className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-[var(--cbt-border-strong)] space-y-4 text-[var(--cbt-text-body)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">Identitas Dokumen Kisi-Kisi</h3>
              <button
                type="button"
                onClick={() => setShowMetaModal(false)}
                className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Judul Kisi-Kisi</label>
              <input
                type="text"
                required
                value={metaJudul}
                onChange={e => setMetaJudul(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Kurikulum</label>
                <select
                  value={metaKurikulum}
                  onChange={e => setMetaKurikulum(e.target.value as KisiKisi['kurikulum'])}
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                >
                  <option value="Kurikulum Merdeka (KMA 450)">Kurikulum Merdeka (KMA 450)</option>
                  <option value="Kurikulum 2013 (KMA 183)">Kurikulum 2013 (KMA 183)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Jenis Asesmen</label>
                <input
                  type="text"
                  required
                  value={metaJenisAsesmen}
                  onChange={e => setMetaJenisAsesmen(e.target.value)}
                  placeholder="Contoh: Asesmen Madrasah / PAS"
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Guru Penyusun</label>
                <input
                  type="text"
                  required
                  value={metaPenyusun}
                  onChange={e => setMetaPenyusun(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Alokasi Waktu (Menit)</label>
                <input
                  type="number"
                  min={15}
                  max={300}
                  required
                  value={metaAlokasiWaktu}
                  onChange={e => setMetaAlokasiWaktu(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--cbt-border)] flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowMetaModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-colors"
              >
                Simpan Identitas
              </button>
            </div>
          </form>
        </div>
      )}

      {pendingRegenBankId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-md w-full p-6 border border-[var(--cbt-border-strong)] space-y-4 text-[var(--cbt-text-body)]">
            <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">Konfirmasi Generate Ulang Kisi-Kisi</h3>
            <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
              Beberapa indikator kisi-kisi telah Anda edit manual. Generate ulang penuh akan menimpa seluruh baris dengan hasil otomatis terbaru. Lanjutkan?
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--cbt-border)]">
              <button
                type="button"
                onClick={() => setPendingRegenBankId(null)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl border border-[var(--cbt-border)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const bankId = pendingRegenBankId;
                  setPendingRegenBankId(null);
                  generateKisiKisiForBank(bankId, { forceRegenerate: true });
                }}
                className="px-4 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Ya, Generate Ulang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
