import React, { useState, useEffect, useCallback } from 'react';
import { useCBT } from '../context/CBTContext';
import { ExamResult, ExamSession, Question } from '../types';
import { calculateItemAnalysis } from '../utils/analysisHelper';
import { exportResultsToExcel } from '../utils/excelHelper';
import { generateRekapNilaiPDF } from '../utils/pdfGenerator';
import { QuestionContentRenderer } from './QuestionContentRenderer';
import { stripQuestionFormatting } from '../utils/questionFormatHelper';
import {
  BarChart3,
  Award,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  FileText,
  Search,
  Check,
  Edit,
  Sparkles,
  TrendingUp,
  Download,
  Filter,
  RefreshCw,
  X
} from 'lucide-react';

export const GradingAndAnalysis: React.FC = () => {
  const {
    currentUser,
    exams,
    classes,
    students,
    examResults,
    examSessions,
    questions,
    mediaLibrary,
    madrasah,
    reconcileAndRefreshResults,
    gradeEssayAnswer,
    showToast
  } = useCBT();

  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id || '');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'rekap' | 'essay' | 'analisis'>('rekap');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isReconciling, setIsReconciling] = useState<boolean>(false);

  // Selected Result for Essay Correction
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [essayDraftScores, setEssayDraftScores] = useState<Record<string, number>>({});

  // Auto-select valid exam (preferring exam with results if current selection is unset)
  useEffect(() => {
    if (exams.length === 0) return;
    if (!selectedExamId || !exams.some(e => e.id === selectedExamId)) {
      const examWithResults = exams.find(e => examResults.some(r => r.examId === e.id));
      setSelectedExamId(examWithResults?.id || exams[0].id);
    }
  }, [exams, examResults, selectedExamId]);

  const handleSyncRekap = useCallback(async (silent = false) => {
    setIsReconciling(true);
    try {
      const { reconciledCount } = await reconcileAndRefreshResults();
      if (!silent) {
        if (reconciledCount > 0) {
          showToast(`Berhasil memulihkan & menyinkronkan ${reconciledCount} nilai siswa ke Rekap Nilai!`, 'success');
        } else {
          showToast('Data Rekap Nilai siswa sudah sinkron dengan server.', 'success');
        }
      } else if (reconciledCount > 0) {
        showToast(`${reconciledCount} nilai siswa yang baru selesai otomatis disinkronkan ke Rekap Nilai.`, 'info');
      }
    } finally {
      setIsReconciling(false);
    }
  }, [reconcileAndRefreshResults, showToast]);

  // Automatically reconcile any finished sessions into exam_results when opening this module
  useEffect(() => {
    if (currentUser && currentUser.role !== 'siswa') {
      void handleSyncRekap(true);
    }
  }, [currentUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeExam = exams.find(e => e.id === selectedExamId) || exams[0];

  const resolveClassName = React.useCallback(
    (r: ExamResult): string => {
      const raw = (r.namaKelas || '').trim();
      if (raw && raw !== '-') return raw;
      const st = students.find(s => s.id === r.studentId);
      const fromStudent = (st?.namaKelas || '').trim();
      return fromStudent || 'Tanpa Kelas';
    },
    [students]
  );

  const examResultList = React.useMemo(
    () =>
      examResults
        .filter(r => r.examId === activeExam?.id)
        .map(r => {
          const resolvedClass = resolveClassName(r);
          return resolvedClass === r.namaKelas ? r : { ...r, namaKelas: resolvedClass };
        }),
    [examResults, activeExam?.id, resolveClassName]
  );

  const examSessionList = (Object.values(examSessions) as ExamSession[]).filter(
    s => s.examId === activeExam?.id
  );
  const inProgressSessionsCount = examSessionList.filter(
    s => s.status === 'sedang_mengerjakan'
  ).length;
  const examQuestions = questions.filter(q => q.bankId === activeExam?.bankId);

  // Build unique class list for current exam (from master classes, exam targets, and actual results)
  const classOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    const register = (name?: string) => {
      const clean = (name || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    if (Array.isArray(activeExam?.targetClassNames) && activeExam.targetClassNames.length > 0) {
      activeExam.targetClassNames.forEach(register);
    } else if (Array.isArray(activeExam?.targetClassIds) && activeExam.targetClassIds.length > 0) {
      classes
        .filter(c => activeExam.targetClassIds.includes(c.id))
        .forEach(c => register(c.namaKelas));
    } else {
      classes.forEach(c => register(c.namaKelas));
    }
    examResultList.forEach(r => register(r.namaKelas));
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [classes, activeExam, examResultList]);

  const effectiveSelectedClass =
    selectedClass === 'all' ||
    classOptions.some(c => c.toLowerCase() === selectedClass.trim().toLowerCase())
      ? selectedClass
      : 'all';

  const classScopedResults = React.useMemo(() => {
    if (effectiveSelectedClass === 'all') return examResultList;
    const target = effectiveSelectedClass.trim().toLowerCase();
    return examResultList.filter(r => (r.namaKelas || '').trim().toLowerCase() === target);
  }, [examResultList, effectiveSelectedClass]);

  const selectedResultForGrading = classScopedResults.find(r => r.id === selectedResultId) || null;

  // Psychometric Analysis calculation
  const itemAnalyses = calculateItemAnalysis(examQuestions, examSessionList);

  // Stats calculation (safe numeric guards to prevent NaN)
  const getNumericScore = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  };

  const totalSubmissions = classScopedResults.length;
  const avgScore = totalSubmissions > 0
    ? Math.round(classScopedResults.reduce((acc, r) => acc + getNumericScore(r.nilaiAkhir), 0) / totalSubmissions)
    : 0;
  const highestScore = totalSubmissions > 0
    ? Math.max(...classScopedResults.map(r => getNumericScore(r.nilaiAkhir)))
    : 0;
  const lowestScore = totalSubmissions > 0
    ? Math.min(...classScopedResults.map(r => getNumericScore(r.nilaiAkhir)))
    : 0;
  const passedCount = classScopedResults.filter(r => r.statusLulus === 'LULUS').length;
  const passRate = totalSubmissions > 0 ? Math.round((passedCount / totalSubmissions) * 100) : 0;

  // Per-class summary metrics (for "Seluruh Kelas" overview selector)
  const perClassSummary = React.useMemo(() => {
    return classOptions.map(className => {
      const target = className.trim().toLowerCase();
      const rows = examResultList.filter(r => (r.namaKelas || '').trim().toLowerCase() === target);
      const count = rows.length;
      const avg =
        count > 0
          ? Math.round(rows.reduce((acc, r) => acc + getNumericScore(r.nilaiAkhir), 0) / count)
          : 0;
      const passed = rows.filter(r => r.statusLulus === 'LULUS').length;
      return {
        className,
        count,
        avg,
        passed,
        passRate: count > 0 ? Math.round((passed / count) * 100) : 0
      };
    });
  }, [classOptions, examResultList]);

  // Filtered results
  const filteredResults = classScopedResults.filter(r => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.nisn.includes(q) ||
        r.namaKelas.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Essay questions in active exam
  const essayQuestions = examQuestions.filter(q => q.tipe === 'essay');

  const activeClassLabel = effectiveSelectedClass === 'all' ? 'Seluruh Kelas' : effectiveSelectedClass;

  const handleExportExcel = () => {
    if (!activeExam) return;
    if (classScopedResults.length === 0) {
      showToast(`Belum ada data nilai siswa untuk ${activeClassLabel}.`, 'warning');
      return;
    }
    exportResultsToExcel(classScopedResults, activeExam.namaUjian || 'Ujian', activeClassLabel);
    showToast(`Rekap Nilai Excel (${activeClassLabel}) berhasil diexport!`, 'success');
  };

  const handleExportPDF = () => {
    if (!activeExam) return;
    if (classScopedResults.length === 0) {
      showToast(`Belum ada data nilai siswa untuk ${activeClassLabel}.`, 'warning');
      return;
    }
    generateRekapNilaiPDF(activeExam, classScopedResults, madrasah, activeClassLabel);
    showToast(`Rekap Nilai PDF (${activeClassLabel}) berhasil di-generate!`, 'success');
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl shadow-xs border border-[var(--cbt-border)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-2xl">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--cbt-text-primary)] tracking-tight">Rekap Nilai & Analisis Butir Soal</h1>
            <p className="text-xs text-[var(--cbt-text-secondary)]">
              Koreksi essay manual, analisis daya pembeda (D), tingkat kesukaran (P), dan cetak rekapitulasi nilai.
            </p>
          </div>
        </div>

        {/* Exam & Class Pickers */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeExam?.id || selectedExamId}
            onChange={e => {
              setSelectedExamId(e.target.value);
              setSelectedClass('all');
            }}
            className="px-3 py-2 text-xs font-bold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
            aria-label="Pilih Ujian"
          >
            {exams.map(e => (
              <option key={e.id} value={e.id}>
                {e.namaUjian} ({e.subjectName})
              </option>
            ))}
          </select>

          <select
            value={effectiveSelectedClass}
            onChange={e => setSelectedClass(e.target.value)}
            className="px-3 py-2 text-xs font-bold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
            aria-label="Pilih Kelas Rekap Nilai"
          >
            <option value="all">Seluruh Kelas</option>
            {classOptions.map(className => (
              <option key={className} value={className}>
                Kelas {className}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleSyncRekap(false)}
            disabled={isReconciling}
            className="flex items-center space-x-1.5 px-3 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
            title="Sinkronkan & pulihkan nilai semua peserta yang sudah menyelesaikan ujian"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--cbt-accent-text)] ${isReconciling ? 'animate-spin' : ''}`} />
            <span>{isReconciling ? 'Menyinkronkan...' : 'Sinkronkan Rekap'}</span>
          </button>
        </div>
      </div>

      {inProgressSessionsCount > 0 && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-xs text-[var(--cbt-amber-text)]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Terdapat <strong>{inProgressSessionsCount} peserta</strong> pada ujian ini yang masih berstatus{' '}
              <strong>Sedang Mengerjakan</strong>. Nilai otomatis masuk ke rekap setelah peserta menekan Selesai Ujian, waktu habis, atau diselesaikan Proktor di Monitoring Live.
            </span>
          </div>
        </div>
      )}

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
          <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Peserta Selesai</div>
          <div className="text-2xl font-extrabold text-[var(--cbt-text-primary)] mt-1 font-mono tabular-nums">{totalSubmissions} Siswa</div>
          <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">Terkoreksi otomatis</div>
        </div>
        <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
          <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Rata-Rata Nilai</div>
          <div className="text-2xl font-extrabold text-[var(--cbt-accent-text)] mt-1 font-mono tabular-nums">{avgScore}</div>
          <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">KKM: {activeExam?.nilaiMinimum || 75}</div>
        </div>
        <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
          <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Nilai Tertinggi</div>
          <div className="text-2xl font-extrabold text-[var(--cbt-blue-text)] mt-1 font-mono tabular-nums">{highestScore}</div>
          <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">Skor maksimal</div>
        </div>
        <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
          <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Nilai Terendah</div>
          <div className="text-2xl font-extrabold text-[var(--cbt-amber-text)] mt-1 font-mono tabular-nums">{lowestScore}</div>
          <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">Skor minimal</div>
        </div>
        <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
          <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Ketuntasan (KKM)</div>
          <div className="text-2xl font-extrabold text-[var(--cbt-accent-text)] mt-1 font-mono tabular-nums">{passRate}%</div>
          <div className="text-[11px] text-[var(--cbt-accent-text)] font-bold mt-0.5">{passedCount} Siswa Lulus</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--cbt-border)] gap-3">
        <div className="flex space-x-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('rekap')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'rekap'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            Daftar Rekap Nilai Siswa
          </button>
          <button
            onClick={() => setActiveTab('essay')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap ${
              activeTab === 'essay'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            <span>Koreksi Manual Essay</span>
            {essayQuestions.length > 0 && (
              <span className="px-2 py-0.5 bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] text-[10px] rounded-full">
                {essayQuestions.length} Soal
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('analisis')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'analisis'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            Analisis Psikometrik Soal (Daya Pembeda & Kesukaran)
          </button>
        </div>

        {/* Action Export Buttons */}
        <div className="flex flex-wrap items-center gap-2 pb-2 shrink-0">
          <button
            onClick={handleExportExcel}
            className="flex items-center space-x-1 px-3 py-1.5 bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
            <span>Export Excel</span>
          </button>
          <button
            onClick={handleExportPDF}
            className="flex items-center space-x-1 px-3 py-1.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Cetak PDF Resmi</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Rekap Nilai Table */}
      {activeTab === 'rekap' && (
        <div className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl shadow-xs border border-[var(--cbt-border)] space-y-4">
          {/* Quick Class Choice Cards / Selector */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--cbt-text-primary)]">
                <Filter className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
                <span>Pilihan Rekap Nilai:</span>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
                  {activeClassLabel}
                </span>
              </div>
              {effectiveSelectedClass !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedClass('all')}
                  className="text-[11px] font-semibold text-[var(--cbt-accent-text)] hover:underline cursor-pointer"
                >
                  Tampilkan Seluruh Kelas
                </button>
              )}
            </div>

            {perClassSummary.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedClass('all')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    effectiveSelectedClass === 'all'
                      ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent-border)] shadow-xs'
                      : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)] hover:border-[var(--cbt-border-strong)]'
                  }`}
                >
                  <div className="text-[11px] font-bold text-[var(--cbt-text-primary)] truncate">
                    Seluruh Kelas
                  </div>
                  <div className="text-[10px] text-[var(--cbt-text-muted)] font-mono mt-0.5">
                    {examResultList.length} Siswa Selesai
                  </div>
                </button>
                {perClassSummary.map(item => {
                  const isSelected =
                    effectiveSelectedClass !== 'all' &&
                    effectiveSelectedClass.trim().toLowerCase() === item.className.trim().toLowerCase();
                  return (
                    <button
                      key={item.className}
                      type="button"
                      onClick={() => setSelectedClass(item.className)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent-border)] shadow-xs'
                          : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)] hover:border-[var(--cbt-border-strong)]'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-[var(--cbt-text-primary)] truncate">
                        {item.className}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono mt-0.5">
                        <span className="text-[var(--cbt-text-muted)]">{item.count} Siswa</span>
                        <span className="font-bold text-[var(--cbt-accent-text)]">
                          {item.count > 0 ? `Avg ${item.avg}` : '-'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full max-w-sm">
              <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari siswa, NISN, atau kelas..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:outline-none focus:border-[var(--cbt-accent)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-[var(--cbt-text-muted)] whitespace-nowrap">
                Filter Kelas:
              </label>
              <select
                value={effectiveSelectedClass}
                onChange={e => setSelectedClass(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              >
                <option value="all">Seluruh Kelas</option>
                {classOptions.map(className => (
                  <option key={className} value={className}>
                    {className}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border border-[var(--cbt-border)] rounded-2xl overflow-hidden overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] font-bold border-b border-[var(--cbt-border)]">
                <tr>
                  <th className="p-3">Rank</th>
                  <th className="p-3">Nama Siswa / NISN</th>
                  <th className="p-3">Kelas</th>
                  <th className="p-3 text-center">Benar / Salah</th>
                  <th className="p-3 text-center">Skor PG</th>
                  <th className="p-3 text-center">Skor Essay</th>
                  <th className="p-3 text-center">Nilai Akhir</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cbt-border)]">
                {filteredResults.length > 0 ? (
                  [...filteredResults]
                    .sort((a, b) => getNumericScore(b.nilaiAkhir) - getNumericScore(a.nilaiAkhir))
                    .map((r, idx) => (
                      <tr key={r.id} className="hover:bg-[var(--cbt-bg-subtle)] transition-colors">
                        <td className="p-3 font-bold text-[var(--cbt-text-muted)]">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-[var(--cbt-text-primary)]">{r.studentName}</div>
                          <div className="text-[10px] text-[var(--cbt-text-muted)] font-mono">NISN: {r.nisn}</div>
                        </td>
                        <td className="p-3 font-semibold text-[var(--cbt-text-body)]">{r.namaKelas}</td>
                        <td className="p-3 text-center font-mono tabular-nums">
                          <span className="text-[var(--cbt-accent-text)] font-bold">{getNumericScore(r.benarCount)}B</span> /{' '}
                          <span className="text-[var(--cbt-rose-text)] font-bold">{getNumericScore(r.salahCount)}S</span>
                        </td>
                        <td className="p-3 text-center font-mono font-semibold text-[var(--cbt-text-secondary)] tabular-nums">{getNumericScore(r.nilaiObjektif)}</td>
                        <td className="p-3 text-center font-mono font-semibold text-[var(--cbt-text-secondary)] tabular-nums">{getNumericScore(r.nilaiEssay)}</td>
                        <td className="p-3 text-center font-mono font-extrabold text-sm text-[var(--cbt-accent-text)] tabular-nums">
                          {getNumericScore(r.nilaiAkhir)}
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              r.statusLulus === 'LULUS'
                                ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]'
                                : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]'
                            }`}
                          >
                            {r.statusLulus}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => {
                              setSelectedResultId(r.id);
                              setActiveTab('essay');
                            }}
                            className="p-1.5 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-accent-text)] hover:bg-[var(--cbt-bg-elevated)] rounded-lg transition-colors"
                            title="Koreksi Essay / Periksa Jawaban"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                ) : (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-[var(--cbt-text-muted)]">
                      Belum ada rekap hasil ujian untuk mata pelajaran ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Essay Grading */}
      {activeTab === 'essay' && (
        <div className="space-y-4">
          <div className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl shadow-xs border border-[var(--cbt-border)]">
            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Penilaian Uraian / Essay Manual Guru</h2>
            <p className="text-xs text-[var(--cbt-text-secondary)]">
              Pilih lembar jawaban siswa di bawah untuk memberikan skor essay berdasarkan rubrik penilaian.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Students list */}
            <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--cbt-border)]">
                <h3 className="text-xs font-bold text-[var(--cbt-text-primary)]">Daftar Lembar Jawaban Siswa</h3>
                <span className="text-[10px] font-semibold text-[var(--cbt-accent-text)]">{activeClassLabel}</span>
              </div>
              <div className="space-y-1.5 max-h-[500px] overflow-y-auto">
                {classScopedResults.map(r => (
                  <div
                    key={r.id}
                    onClick={() => setSelectedResultId(r.id)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all text-xs ${
                      selectedResultForGrading?.id === r.id
                        ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent-border)] font-bold text-[var(--cbt-accent-text)]'
                        : 'bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border-[var(--cbt-border)] text-[var(--cbt-text-secondary)]'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--cbt-text-primary)] font-semibold">{r.studentName}</span>
                      <span className="font-mono text-[var(--cbt-accent-text)] font-bold">Skor: {getNumericScore(r.nilaiAkhir)}</span>
                    </div>
                    <div className="text-[10px] text-[var(--cbt-text-muted)] mt-0.5">{r.namaKelas} | NISN: {r.nisn}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Grading Pane */}
            <div className="md:col-span-2 bg-[var(--cbt-bg-card)] p-5 rounded-2xl border border-[var(--cbt-border)] shadow-xs space-y-4">
              {selectedResultForGrading ? (
                <>
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
                    <div>
                      <h3 className="font-bold text-[var(--cbt-text-primary)] text-sm">
                        Koreksi Essay: {selectedResultForGrading.studentName}
                      </h3>
                      <p className="text-xs text-[var(--cbt-text-muted)]">
                        Kelas: {selectedResultForGrading.namaKelas} | Skor Saat Ini:{' '}
                        <strong className="text-[var(--cbt-accent-text)]">{getNumericScore(selectedResultForGrading.nilaiAkhir)}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                    {essayQuestions.length > 0 ? (
                      essayQuestions.map((eq, qIdx) => {
                        const targetSessId = selectedResultForGrading.id.startsWith('res-')
                          ? selectedResultForGrading.id.slice(4)
                          : '';
                        const matchingSession = examSessionList.find(
                          s =>
                            (targetSessId && s.id === targetSessId) ||
                            s.studentId === selectedResultForGrading.studentId
                        );
                        const studentAns = matchingSession?.answers?.[eq.id];
                        const scoreKey = `${selectedResultForGrading.id}_${eq.id}`;
                        const initialScore = getNumericScore(
                          studentAns?.scoreEarned ?? (essayQuestions.length === 1 ? selectedResultForGrading.nilaiEssay : 0)
                        );
                        const currentVal = essayDraftScores[scoreKey] ?? initialScore;

                        return (
                          <div key={eq.id} className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="px-2 py-0.5 bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] font-bold text-xs rounded">
                                Soal Essay #{qIdx + 1}
                              </span>
                              <span className="text-xs font-semibold text-[var(--cbt-text-muted)]">
                                Bobot Maks: {getNumericScore(eq.bobot)} Poin
                              </span>
                            </div>

                            <QuestionContentRenderer
                              text={eq.pertanyaan}
                              mediaLibrary={mediaLibrary}
                              className="text-xs text-[var(--cbt-text-primary)] font-medium"
                              imageMaxHeightClass="max-h-48"
                            />

                            {eq.rubrikEssay && (
                              <div className="p-2.5 bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] rounded-xl text-xs text-[var(--cbt-amber-text)]">
                                <strong>Rubrik Penilaian:</strong> {eq.rubrikEssay}
                              </div>
                            )}

                            <div className="p-3 bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-xl">
                              <div className="text-[10px] text-[var(--cbt-text-muted)] font-bold uppercase mb-1">
                                Jawaban Siswa:
                              </div>
                              <div className="text-xs text-[var(--cbt-text-body)] whitespace-pre-line">
                                {studentAns?.jawaban
                                  ? String(studentAns.jawaban)
                                  : '(Belum ada jawaban essay yang tersimpan pada sesi siswa ini)'}
                              </div>
                            </div>

                            {/* Scoring Input */}
                            <div className="flex items-center space-x-3 pt-2">
                              <label className="text-xs font-bold text-[var(--cbt-text-primary)]">Beri Nilai Essay:</label>
                              <input
                                type="number"
                                min={0}
                                max={eq.bobot}
                                value={currentVal}
                                onChange={e => {
                                  const raw = Number(e.target.value);
                                  const safeVal = Number.isFinite(raw) ? Math.max(0, Math.min(eq.bobot, raw)) : 0;
                                  setEssayDraftScores(prev => ({ ...prev, [scoreKey]: safeVal }));
                                }}
                                onBlur={() => {
                                  gradeEssayAnswer(selectedResultForGrading.id, eq.id, currentVal, '');
                                }}
                                className="w-20 px-3 py-1.5 border border-[var(--cbt-accent)] rounded-xl text-xs font-bold text-center bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)]"
                              />
                              <span className="text-[11px] text-[var(--cbt-text-muted)]">/ {getNumericScore(eq.bobot)} Poin</span>
                              <button
                                type="button"
                                onClick={() => gradeEssayAnswer(selectedResultForGrading.id, eq.id, currentVal, '')}
                                className="px-3 py-1.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-colors"
                              >
                                Simpan Nilai
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-8 text-center text-[var(--cbt-text-muted)]">
                        Tidak ada butir soal bertipe essay pada bank soal ujian ini.
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="p-12 text-center text-[var(--cbt-text-muted)]">
                  Pilih salah satu siswa di kolom kiri untuk melakukan koreksi jawaban essay.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Item Analysis & Psychometrics */}
      {activeTab === 'analisis' && (
        <div className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl shadow-xs border border-[var(--cbt-border)] space-y-4">
          <div className="pb-3 border-b border-[var(--cbt-border)]">
            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Analisis Kualitas & Psikometrik Butir Soal</h2>
            <p className="text-xs text-[var(--cbt-text-secondary)]">
              Evaluasi validitas soal menggunakan Indeks Kesukaran (P) dan Indeks Daya Pembeda (D) antara kelompok atas dan bawah.
            </p>
          </div>

          <div className="border border-[var(--cbt-border)] rounded-2xl overflow-hidden overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] font-bold border-b border-[var(--cbt-border)]">
                <tr>
                  <th className="p-3">No</th>
                  <th className="p-3">Tipe Soal</th>
                  <th className="p-3">Ringkasan Soal</th>
                  <th className="p-3 text-center">Indeks Kesukaran (P)</th>
                  <th className="p-3 text-center">Status Kesukaran</th>
                  <th className="p-3 text-center">Daya Pembeda (D)</th>
                  <th className="p-3 text-center">Status Butir Soal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cbt-border)]">
                {itemAnalyses.map((ia, idx) => (
                  <tr key={ia.questionId} className="hover:bg-[var(--cbt-bg-subtle)] transition-colors">
                    <td className="p-3 font-bold text-[var(--cbt-text-muted)]">Soal #{idx + 1}</td>
                    <td className="p-3 uppercase font-semibold text-[var(--cbt-accent-text)]">
                      {ia.tipe.replace(/_/g, ' ')}
                    </td>
                    <td className="p-3 max-w-xs truncate text-[var(--cbt-text-primary)] font-medium">
                      {stripQuestionFormatting(ia.pertanyaan)}
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-[var(--cbt-text-primary)] tabular-nums">
                      {ia.difficultyIndex.toFixed(2)}
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          ia.difficultyLabel === 'Mudah' || ia.difficultyLabel === 'Sangat Mudah'
                            ? 'bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)]'
                            : ia.difficultyLabel === 'Sedang'
                            ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]'
                            : 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]'
                        }`}
                      >
                        {ia.difficultyLabel}
                      </span>
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-[var(--cbt-text-primary)] tabular-nums">
                      {ia.discriminationIndex.toFixed(2)}
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          ia.discriminationLabel === 'Sangat Baik' || ia.discriminationLabel === 'Baik'
                            ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]'
                            : ia.discriminationLabel === 'Cukup'
                            ? 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]'
                            : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]'
                        }`}
                      >
                        {ia.discriminationLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
