import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useCBT } from '../context/CBTContext';
import { ExamResult, ExamSession, ExamType } from '../types';
import { calculateItemAnalysis } from '../utils/analysisHelper';
import { exportResultsToExcel, exportStudentAllSubjectsToExcel } from '../utils/excelHelper';
import {
  generateRekapNilaiPDF,
  generateRekapAllSubjectsPDF,
  generateStudentTranscriptPDF,
  generateStudentRaportPDF,
  type RaportSignatories
} from '../utils/pdfGenerator';
import {
  buildStudentAllSubjectsRecap,
  type StudentAllSubjectsRow
} from '../utils/studentRecapHelper';
import { QuestionContentRenderer } from './QuestionContentRenderer';
import { stripQuestionFormatting } from '../utils/questionFormatHelper';
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  Search,
  Edit,
  Filter,
  RefreshCw,
  Eye,
  Users,
  BookOpen,
  Award,
  CheckCircle2,
  AlertCircle,
  X
} from 'lucide-react';

export const GradingAndAnalysis: React.FC = () => {
  const {
    currentUser,
    exams,
    classes,
    subjects,
    students,
    examResults,
    examSessions,
    questions,
    mediaLibrary,
    madrasah,
    rooms,
    academicYears,
    semesters,
    updateMadrasah,
    reconcileAndRefreshResults,
    gradeEssayAnswer,
    showToast
  } = useCBT();

  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id || '');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'rekap' | 'rekap_siswa' | 'essay' | 'analisis'>('rekap');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isReconciling, setIsReconciling] = useState<boolean>(false);

  // State for Cross-Subject Student Recap ("Rekap Per Siswa - Semua Mapel")
  const [allSubjClass, setAllSubjClass] = useState<string>('all');
  const [allSubjExamType, setAllSubjExamType] = useState<string>('all');
  const [allSubjScope, setAllSubjScope] = useState<'active_or_tested' | 'tested_only'>('active_or_tested');
  const [allSubjOnlyScored, setAllSubjOnlyScored] = useState<boolean>(false);
  const [allSubjSearch, setAllSubjSearch] = useState<string>('');
  const [selectedStudentRecapRow, setSelectedStudentRecapRow] = useState<StudentAllSubjectsRow | null>(null);
  const [showModalSignatories, setShowModalSignatories] = useState<boolean>(false);
  const [raportSignatories, setRaportSignatories] = useState<RaportSignatories>(() => ({
    proktorNama: madrasah.proktorNama || '',
    proktorNip: madrasah.proktorNip || '',
    teknisiNama: madrasah.teknisiNama || '',
    teknisiNip: madrasah.teknisiNip || '',
    pengawasNama: madrasah.pengawasNama || '',
    pengawasNip: madrasah.pengawasNip || '',
    kepalaNama: madrasah.kepalaMadrasah || '',
    kepalaNip: madrasah.nipKepalaMadrasah || '',
    kepalaJabatanLabel: 'Kepala Sekolah / Madrasah'
  }));

  useEffect(() => {
    setRaportSignatories(prev => ({
      ...prev,
      proktorNama: prev.proktorNama || madrasah.proktorNama || '',
      proktorNip: prev.proktorNip || madrasah.proktorNip || '',
      teknisiNama: prev.teknisiNama || madrasah.teknisiNama || '',
      teknisiNip: prev.teknisiNip || madrasah.teknisiNip || '',
      pengawasNama: prev.pengawasNama || madrasah.pengawasNama || '',
      pengawasNip: prev.pengawasNip || madrasah.pengawasNip || '',
      kepalaNama: prev.kepalaNama || madrasah.kepalaMadrasah || '',
      kepalaNip: prev.kepalaNip || madrasah.nipKepalaMadrasah || ''
    }));
  }, [madrasah]);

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

  // Master class options for all-subjects student recap
  const allSubjClassOptions = useMemo(() => {
    const map = new Map<string, string>();
    const add = (name?: string) => {
      const clean = (name || '').trim();
      if (!clean || clean === '-') return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    classes.forEach(c => add(c.namaKelas));
    students.forEach(s => add(s.namaKelas));
    examResults.forEach(r => add(r.namaKelas));
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [classes, students, examResults]);

  const availableExamTypes = useMemo(() => {
    const set = new Set<ExamType>();
    exams.forEach(e => {
      if (e.jenisUjian) set.add(e.jenisUjian);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [exams]);

  const effectiveAllSubjClass =
    allSubjClass === 'all' ||
    allSubjClassOptions.some(c => c.toLowerCase() === allSubjClass.trim().toLowerCase())
      ? allSubjClass
      : 'all';

  const allSubjectsRecap = useMemo(
    () =>
      buildStudentAllSubjectsRecap({
        students,
        subjects,
        exams,
        examResults,
        selectedClass: effectiveAllSubjClass,
        selectedExamType: allSubjExamType,
        subjectScope: allSubjScope,
        searchQuery: allSubjSearch,
        onlyWithScores: allSubjOnlyScored
      }),
    [
      students,
      subjects,
      exams,
      examResults,
      effectiveAllSubjClass,
      allSubjExamType,
      allSubjScope,
      allSubjSearch,
      allSubjOnlyScored
    ]
  );

  const allSubjClassLabel =
    effectiveAllSubjClass === 'all' ? 'Seluruh Kelas' : `Kelas ${effectiveAllSubjClass}`;
  const allSubjExamTypeLabel =
    allSubjExamType === 'all' ? 'Semua Jenis Ujian' : allSubjExamType;

  const handleExportExcel = () => {
    if (activeTab === 'rekap_siswa') {
      if (allSubjectsRecap.filteredRows.length === 0) {
        showToast(`Belum ada data siswa untuk ${allSubjClassLabel}.`, 'warning');
        return;
      }
      exportStudentAllSubjectsToExcel({
        recap: allSubjectsRecap,
        madrasah,
        classLabel: allSubjClassLabel,
        examTypeLabel: allSubjExamTypeLabel
      });
      showToast(`Rekap Nilai Semua Mapel Excel (${allSubjClassLabel}) berhasil diexport!`, 'success');
      return;
    }

    if (!activeExam) return;
    if (classScopedResults.length === 0) {
      showToast(`Belum ada data nilai siswa untuk ${activeClassLabel}.`, 'warning');
      return;
    }
    exportResultsToExcel(classScopedResults, activeExam.namaUjian || 'Ujian', activeClassLabel);
    showToast(`Rekap Nilai Excel (${activeClassLabel}) berhasil diexport!`, 'success');
  };

  const handleExportPDF = () => {
    if (activeTab === 'rekap_siswa') {
      if (allSubjectsRecap.filteredRows.length === 0) {
        showToast(`Belum ada data siswa untuk ${allSubjClassLabel}.`, 'warning');
        return;
      }
      generateRekapAllSubjectsPDF({
        recap: allSubjectsRecap,
        madrasah,
        classLabel: allSubjClassLabel,
        examTypeLabel: allSubjExamTypeLabel
      });
      showToast(`PDF Rekap Nilai Semua Mapel (${allSubjClassLabel}) berhasil di-generate!`, 'success');
      return;
    }

    if (!activeExam) return;
    if (classScopedResults.length === 0) {
      showToast(`Belum ada data nilai siswa untuk ${activeClassLabel}.`, 'warning');
      return;
    }
    generateRekapNilaiPDF(activeExam, classScopedResults, madrasah, activeClassLabel);
    showToast(`Rekap Nilai PDF (${activeClassLabel}) berhasil di-generate!`, 'success');
  };

  const activeAcademicYearLabel =
    academicYears.find(ay => ay.statusAktif)?.tahunPelajaran || academicYears[0]?.tahunPelajaran || '-';
  const activeSemesterLabel =
    semesters.find(s => s.statusAktif)?.semester || semesters[0]?.semester || '-';

  const handleExportBatchRaportPDF = () => {
    if (allSubjectsRecap.filteredRows.length === 0) {
      showToast(`Belum ada data siswa untuk ${allSubjClassLabel}.`, 'warning');
      return;
    }
    generateStudentRaportPDF({
      studentRows: allSubjectsRecap.filteredRows,
      subjectColumns: allSubjectsRecap.subjectColumns,
      madrasah,
      examTypeLabel: allSubjExamTypeLabel,
      tahunPelajaran: activeAcademicYearLabel,
      semester: activeSemesterLabel,
      studentsMeta: students,
      rooms,
      signatories: raportSignatories
    });
    showToast(
      `PDF Raport Nilai (${allSubjectsRecap.filteredRows.length} siswa • ${allSubjClassLabel}) berhasil di-generate!`,
      'success'
    );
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

        {/* Exam / Scope Pickers */}
        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'rekap_siswa' ? (
            <>
              <select
                value={allSubjExamType}
                onChange={e => setAllSubjExamType(e.target.value)}
                className="px-3 py-2 text-xs font-bold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                aria-label="Filter Jenis Ujian Semua Mapel"
              >
                <option value="all">Semua Jenis Ujian</option>
                {availableExamTypes.map(typeName => (
                  <option key={typeName} value={typeName}>
                    {typeName}
                  </option>
                ))}
              </select>

              <select
                value={effectiveAllSubjClass}
                onChange={e => setAllSubjClass(e.target.value)}
                className="px-3 py-2 text-xs font-bold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                aria-label="Filter Kelas Rekap Semua Mapel"
              >
                <option value="all">Seluruh Kelas</option>
                {allSubjClassOptions.map(className => (
                  <option key={className} value={className}>
                    Kelas {className}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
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
            </>
          )}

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

      {activeTab !== 'rekap_siswa' && inProgressSessionsCount > 0 && (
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
      {activeTab === 'rekap_siswa' ? (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Total Siswa</div>
            <div className="text-2xl font-extrabold text-[var(--cbt-text-primary)] mt-1 font-mono tabular-nums">
              {allSubjectsRecap.summary.totalStudents} Siswa
            </div>
            <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">
              {allSubjectsRecap.summary.studentsWithScores} sudah bernilai
            </div>
          </div>
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Jumlah Mapel</div>
            <div className="text-2xl font-extrabold text-[var(--cbt-blue-text)] mt-1 font-mono tabular-nums">
              {allSubjectsRecap.summary.totalSubjects} Mapel
            </div>
            <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">{allSubjExamTypeLabel}</div>
          </div>
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Rata-Rata Kolektif</div>
            <div className="text-2xl font-extrabold text-[var(--cbt-accent-text)] mt-1 font-mono tabular-nums">
              {allSubjectsRecap.summary.collectiveAverage}
            </div>
            <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">{allSubjClassLabel}</div>
          </div>
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Rata-Rata Tertinggi</div>
            <div className="text-2xl font-extrabold text-[var(--cbt-amber-text)] mt-1 font-mono tabular-nums">
              {allSubjectsRecap.summary.highestAverage}
            </div>
            <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5 truncate" title={allSubjectsRecap.summary.highestStudentName}>
              {allSubjectsRecap.summary.highestStudentName}
            </div>
          </div>
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl border border-[var(--cbt-border)] shadow-xs">
            <div className="text-xs text-[var(--cbt-text-muted)] font-medium">Tuntas Semua Mapel</div>
            <div className="text-2xl font-extrabold text-[var(--cbt-accent-text)] mt-1 font-mono tabular-nums">
              {allSubjectsRecap.summary.allPassedRate}%
            </div>
            <div className="text-[11px] text-[var(--cbt-accent-text)] font-bold mt-0.5">
              {allSubjectsRecap.summary.allPassedCount} Siswa Tuntas
            </div>
          </div>
        </div>
      ) : (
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
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--cbt-border)] gap-3">
        <div className="flex space-x-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('rekap')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'rekap'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            Rekap Nilai Per Ujian
          </button>
          <button
            onClick={() => setActiveTab('rekap_siswa')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'rekap_siswa'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Rekap Per Siswa (Semua Mapel)</span>
            <span className="px-2 py-0.5 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] text-[10px] rounded-full">
              {allSubjectsRecap.subjectColumns.length} Mapel
            </span>
          </button>
          <button
            onClick={() => setActiveTab('essay')}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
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
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'analisis'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            Analisis Psikometrik Soal
          </button>
        </div>

        {/* Action Export Buttons */}
        <div className="flex flex-wrap items-center gap-2 pb-2 shrink-0">
          <button
            onClick={handleExportExcel}
            className="flex items-center space-x-1 px-3 py-1.5 bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
            <span>Export Excel</span>
          </button>
          <button
            onClick={handleExportPDF}
            className="flex items-center space-x-1 px-3 py-1.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{activeTab === 'rekap_siswa' ? 'PDF Matriks' : 'Cetak PDF Resmi'}</span>
          </button>
          {activeTab === 'rekap_siswa' && (
            <button
              type="button"
              onClick={handleExportBatchRaportPDF}
              className="flex items-center space-x-1 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
              title="Cetak Raport Nilai PDF per siswa (multi-halaman) dengan tanda tangan Proktor, Teknisi, Pengawas, dan Kepala Sekolah/Madrasah"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Cetak Raport Siswa (PDF)</span>
            </button>
          )}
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

      {/* TAB 1B: Rekapitulasi Nilai Per Siswa (Semua Mata Pelajaran) */}
      {activeTab === 'rekap_siswa' && (
        <div className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl shadow-xs border border-[var(--cbt-border)] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--cbt-text-primary)] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                <span>Rekapitulasi Nilai Per Siswa — Semua Mata Pelajaran</span>
              </h2>
              <p className="text-xs text-[var(--cbt-text-secondary)]">
                Ringkasan nilai seluruh mata pelajaran per peserta didik lengkap dengan peringkat, rata-rata, status KKM, dan detail riwayat ujian.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={allSubjSearch}
                  onChange={e => setAllSubjSearch(e.target.value)}
                  placeholder="Cari nama / NISN / NIS / kelas..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:outline-none focus:border-[var(--cbt-accent)] w-56"
                />
              </div>

              <select
                value={allSubjScope}
                onChange={e => setAllSubjScope(e.target.value as 'active_or_tested' | 'tested_only')}
                className="px-3 py-1.5 text-xs font-semibold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                aria-label="Cakupan Kolom Mapel"
              >
                <option value="active_or_tested">Semua Mapel Aktif ({allSubjectsRecap.subjectColumns.length})</option>
                <option value="tested_only">Hanya Mapel yang Diujikan</option>
              </select>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-xs font-semibold text-[var(--cbt-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allSubjOnlyScored}
                  onChange={e => setAllSubjOnlyScored(e.target.checked)}
                  className="w-3.5 h-3.5 accent-emerald-600 rounded"
                />
                <span>Hanya Sudah Bernilai</span>
              </label>
            </div>
          </div>

          <div className="border border-[var(--cbt-border)] rounded-2xl overflow-hidden overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] font-bold border-b border-[var(--cbt-border)]">
                <tr>
                  <th className="p-3 text-center whitespace-nowrap w-[52px] min-w-[52px] max-w-[52px] sticky left-0 bg-[var(--cbt-bg-subtle)] z-10 border-r border-[var(--cbt-border)]">
                    Rank
                  </th>
                  <th className="p-3 whitespace-nowrap min-w-[190px] sticky left-[52px] bg-[var(--cbt-bg-subtle)] z-10 border-r border-[var(--cbt-border)]">
                    Nama Siswa / NISN
                  </th>
                  <th className="p-3 whitespace-nowrap">Kelas</th>
                  {allSubjectsRecap.subjectColumns.map(col => (
                    <th
                      key={col.key}
                      className="p-3 text-center whitespace-nowrap min-w-[96px]"
                      title={col.kode ? `${col.name} (${col.kode})` : col.name}
                    >
                      <div className="font-bold text-[var(--cbt-text-primary)] max-w-[120px] truncate mx-auto">
                        {col.name}
                      </div>
                      {col.kode && (
                        <div className="text-[10px] font-mono font-normal text-[var(--cbt-text-muted)]">
                          {col.kode}
                        </div>
                      )}
                    </th>
                  ))}
                  <th className="p-3 text-center whitespace-nowrap bg-[var(--cbt-bg-subtle)] border-l border-[var(--cbt-border)]">
                    Mapel
                  </th>
                  <th className="p-3 text-center whitespace-nowrap">Total</th>
                  <th className="p-3 text-center whitespace-nowrap">Rata-Rata</th>
                  <th className="p-3 text-center whitespace-nowrap">Ketuntasan</th>
                  <th className="p-3 text-center whitespace-nowrap">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cbt-border)]">
                {allSubjectsRecap.filteredRows.length > 0 ? (
                  allSubjectsRecap.filteredRows.map(row => (
                    <tr
                      key={row.studentId}
                      onClick={() => setSelectedStudentRecapRow(row)}
                      className="hover:bg-[var(--cbt-bg-subtle)] transition-colors cursor-pointer group"
                    >
                      <td className="p-3 text-center font-bold text-[var(--cbt-text-muted)] w-[52px] min-w-[52px] max-w-[52px] sticky left-0 bg-[var(--cbt-bg-card)] group-hover:bg-[var(--cbt-bg-subtle)] border-r border-[var(--cbt-border)]">
                        {row.rank === 1
                          ? '🥇'
                          : row.rank === 2
                          ? '🥈'
                          : row.rank === 3
                          ? '🥉'
                          : row.rank ?? '-'}
                      </td>
                      <td className="p-3 sticky left-[52px] bg-[var(--cbt-bg-card)] group-hover:bg-[var(--cbt-bg-subtle)] border-r border-[var(--cbt-border)]">
                        <div className="font-bold text-[var(--cbt-text-primary)] truncate max-w-[180px]">
                          {row.studentName}
                        </div>
                        <div className="text-[10px] text-[var(--cbt-text-muted)] font-mono">
                          NISN: {row.nisn}
                        </div>
                      </td>
                      <td className="p-3 font-semibold text-[var(--cbt-text-body)] whitespace-nowrap">
                        {row.namaKelas}
                      </td>
                      {allSubjectsRecap.subjectColumns.map(col => {
                        const cell = row.cellsBySubject[col.key];
                        const hasScore = cell && cell.score !== null;
                        return (
                          <td
                            key={col.key}
                            className="p-3 text-center font-mono tabular-nums"
                            title={
                              hasScore
                                ? cell.results.map(r => `${r.examName}: ${r.nilaiAkhir} (KKM ${r.kkm})`).join('\n')
                                : 'Belum mengikuti ujian'
                            }
                          >
                            {hasScore ? (
                              <div className="inline-flex flex-col items-center">
                                <span
                                  className={`px-2 py-0.5 rounded-md font-bold text-xs ${
                                    cell.passed
                                      ? 'text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)]'
                                      : 'text-[var(--cbt-rose-text)] bg-[var(--cbt-rose-bg)]'
                                  }`}
                                >
                                  {cell.score}
                                </span>
                                {cell.examCount > 1 && (
                                  <span className="text-[9px] text-[var(--cbt-text-muted)] mt-0.5">
                                    ({cell.examCount}x ujian)
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[var(--cbt-text-muted)]">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="p-3 text-center font-mono text-[var(--cbt-text-secondary)] border-l border-[var(--cbt-border)] tabular-nums">
                        {row.subjectsTaken}/{row.totalSubjects}
                      </td>
                      <td className="p-3 text-center font-mono font-bold text-[var(--cbt-text-primary)] tabular-nums">
                        {row.subjectsTaken > 0 ? row.totalScore : '-'}
                      </td>
                      <td className="p-3 text-center font-mono font-extrabold text-sm text-[var(--cbt-accent-text)] tabular-nums">
                        {row.subjectsTaken > 0 ? row.averageScore : '-'}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {row.subjectsTaken === 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border border-[var(--cbt-border)]">
                            Belum Ada Nilai
                          </span>
                        ) : row.allPassed ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
                            Tuntas Semua
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
                            Remedial ({row.remedialCount})
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStudentRecapRow(row);
                          }}
                          className="p-1.5 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-accent-text)] hover:bg-[var(--cbt-bg-elevated)] rounded-lg transition-colors cursor-pointer"
                          title="Lihat Rincian Nilai Semua Mapel Siswa"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={8 + allSubjectsRecap.subjectColumns.length}
                      className="p-8 text-center text-[var(--cbt-text-muted)]"
                    >
                      Tidak ada data siswa yang sesuai dengan filter terpilih.
                    </td>
                  </tr>
                )}
              </tbody>
              {allSubjectsRecap.filteredRows.length > 0 && (
                <tfoot className="bg-[var(--cbt-bg-subtle)] border-t-2 border-[var(--cbt-border-strong)] font-bold text-xs">
                  <tr>
                    <td colSpan={3} className="p-3 text-[var(--cbt-text-primary)] whitespace-nowrap">
                      Rata-Rata Kelas per Mata Pelajaran
                    </td>
                    {allSubjectsRecap.subjectColumns.map(col => {
                      const avg = allSubjectsRecap.summary.subjectAverages[col.key];
                      return (
                        <td
                          key={col.key}
                          className="p-3 text-center font-mono text-[var(--cbt-accent-text)] tabular-nums"
                        >
                          {avg !== null && avg !== undefined ? avg : '-'}
                        </td>
                      );
                    })}
                    <td className="p-3 text-center font-mono text-[var(--cbt-text-muted)] border-l border-[var(--cbt-border)]">
                      -
                    </td>
                    <td className="p-3 text-center font-mono text-[var(--cbt-text-muted)]">-</td>
                    <td className="p-3 text-center font-mono text-[var(--cbt-accent-text)] tabular-nums">
                      {allSubjectsRecap.summary.collectiveAverage}
                    </td>
                    <td colSpan={2} className="p-3 text-center text-[11px] text-[var(--cbt-text-secondary)]">
                      {allSubjectsRecap.summary.allPassedCount} Tuntas
                    </td>
                  </tr>
                </tfoot>
              )}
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

      {/* Modal Detail Rekapitulasi Nilai Per Siswa */}
      {selectedStudentRecapRow && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden text-[var(--cbt-text-body)]">
            <div className="p-5 border-b border-[var(--cbt-border)] bg-[var(--cbt-bg-shell)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--cbt-text-primary)]">
                    Transkrip &amp; Rekap Nilai: {selectedStudentRecapRow.studentName}
                  </h3>
                  <p className="text-xs text-[var(--cbt-text-muted)] font-mono">
                    NIS: {selectedStudentRecapRow.nis} • NISN: {selectedStudentRecapRow.nisn} • Kelas: {selectedStudentRecapRow.namaKelas}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentRecapRow(null)}
                className="p-2 rounded-xl text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)]"
                aria-label="Tutup detail nilai siswa"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)]">
                  <div className="text-[11px] text-[var(--cbt-text-muted)]">Peringkat</div>
                  <div className="text-lg font-extrabold font-mono text-[var(--cbt-text-primary)] mt-0.5">
                    {selectedStudentRecapRow.rank ? `#${selectedStudentRecapRow.rank}` : '-'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)]">
                  <div className="text-[11px] text-[var(--cbt-text-muted)]">Mapel Dinilai</div>
                  <div className="text-lg font-extrabold font-mono text-[var(--cbt-blue-text)] mt-0.5">
                    {selectedStudentRecapRow.subjectsTaken} / {selectedStudentRecapRow.totalSubjects}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)]">
                  <div className="text-[11px] text-[var(--cbt-text-muted)]">Total Nilai</div>
                  <div className="text-lg font-extrabold font-mono text-[var(--cbt-text-primary)] mt-0.5">
                    {selectedStudentRecapRow.subjectsTaken > 0 ? selectedStudentRecapRow.totalScore : '-'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)]">
                  <div className="text-[11px] text-[var(--cbt-text-muted)]">Rata-Rata</div>
                  <div className="text-lg font-extrabold font-mono text-[var(--cbt-accent-text)] mt-0.5">
                    {selectedStudentRecapRow.subjectsTaken > 0 ? selectedStudentRecapRow.averageScore : '-'}
                  </div>
                </div>
              </div>

              <div className="border border-[var(--cbt-border)] rounded-2xl overflow-hidden overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] font-bold border-b border-[var(--cbt-border)]">
                    <tr>
                      <th className="p-3">No</th>
                      <th className="p-3">Mata Pelajaran</th>
                      <th className="p-3">Ujian yang Diikuti</th>
                      <th className="p-3 text-center">KKM</th>
                      <th className="p-3 text-center">Nilai</th>
                      <th className="p-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--cbt-border)]">
                    {allSubjectsRecap.subjectColumns.map((col, idx) => {
                      const cell = selectedStudentRecapRow.cellsBySubject[col.key];
                      const hasScore = cell && cell.score !== null;
                      return (
                        <tr key={col.key} className="hover:bg-[var(--cbt-bg-subtle)]">
                          <td className="p-3 font-bold text-[var(--cbt-text-muted)]">{idx + 1}</td>
                          <td className="p-3 font-bold text-[var(--cbt-text-primary)]">
                            {col.name}
                            {col.kode && (
                              <span className="ml-1.5 text-[10px] font-mono font-normal text-[var(--cbt-text-muted)]">
                                ({col.kode})
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-[var(--cbt-text-secondary)]">
                            {hasScore ? (
                              <div className="space-y-1">
                                {cell.results.map((r) => (
                                  <div key={r.id} className="flex items-center justify-between gap-2 text-[11px]">
                                    <span>{r.examName}</span>
                                    <span className="font-mono font-semibold text-[var(--cbt-text-primary)]">
                                      PG {r.nilaiObjektif} + Essay {r.nilaiEssay} = {r.nilaiAkhir}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[var(--cbt-text-muted)] italic">Belum mengikuti ujian</span>
                            )}
                          </td>
                          <td className="p-3 text-center font-mono">{hasScore ? cell.kkm : '-'}</td>
                          <td className="p-3 text-center font-mono font-extrabold text-sm">
                            {hasScore ? (
                              <span className={cell.passed ? 'text-[var(--cbt-accent-text)]' : 'text-[var(--cbt-rose-text)]'}>
                                {cell.score}
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="p-3 text-center">
                            {!hasScore ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border border-[var(--cbt-border)]">
                                Belum Ujian
                              </span>
                            ) : cell.passed ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
                                <CheckCircle2 className="w-3 h-3" />
                                Tuntas
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
                                Remedial
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="border border-[var(--cbt-border)] rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowModalSignatories(prev => !prev)}
                  className="w-full px-4 py-2.5 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] flex items-center justify-between text-xs font-bold text-[var(--cbt-text-primary)] cursor-pointer"
                >
                  <span>Penandatangan Raport (Proktor, Teknisi, Pengawas &amp; Kepala Sekolah/Madrasah)</span>
                  <span className="text-[11px] font-semibold text-[var(--cbt-accent-text)]">
                    {showModalSignatories ? 'Sembunyikan' : 'Atur Nama & NIP'}
                  </span>
                </button>
                {showModalSignatories && (
                  <div className="p-4 bg-[var(--cbt-bg-card)] border-t border-[var(--cbt-border)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Nama Proktor</label>
                      <input
                        type="text"
                        placeholder="Nama Proktor"
                        value={raportSignatories.proktorNama || ''}
                        onChange={e => setRaportSignatories(prev => ({ ...prev, proktorNama: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">NIP Proktor (Opsional)</label>
                      <input
                        type="text"
                        placeholder="NIP / ID Proktor"
                        value={raportSignatories.proktorNip || ''}
                        onChange={e => setRaportSignatories(prev => ({ ...prev, proktorNip: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Nama Teknisi</label>
                      <input
                        type="text"
                        placeholder="Nama Teknisi"
                        value={raportSignatories.teknisiNama || ''}
                        onChange={e => setRaportSignatories(prev => ({ ...prev, teknisiNama: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">NIP Teknisi (Opsional)</label>
                      <input
                        type="text"
                        placeholder="NIP / ID Teknisi"
                        value={raportSignatories.teknisiNip || ''}
                        onChange={e => setRaportSignatories(prev => ({ ...prev, teknisiNip: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Nama Pengawas</label>
                      <input
                        type="text"
                        placeholder="Kosongkan utk otomatis dari Pengawas Ruang"
                        value={raportSignatories.pengawasNama || ''}
                        onChange={e => setRaportSignatories(prev => ({ ...prev, pengawasNama: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">NIP Pengawas (Opsional)</label>
                      <input
                        type="text"
                        placeholder="NIP Pengawas"
                        value={raportSignatories.pengawasNip || ''}
                        onChange={e => setRaportSignatories(prev => ({ ...prev, pengawasNip: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Kepala Sekolah / Madrasah</label>
                      <input
                        type="text"
                        value={raportSignatories.kepalaNama || ''}
                        onChange={e => setRaportSignatories(prev => ({ ...prev, kepalaNama: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">NIP Kepala</label>
                      <input
                        type="text"
                        value={raportSignatories.kepalaNip || ''}
                        onChange={e => setRaportSignatories(prev => ({ ...prev, kepalaNip: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          updateMadrasah({
                            proktorNama: raportSignatories.proktorNama || '',
                            proktorNip: raportSignatories.proktorNip || '',
                            teknisiNama: raportSignatories.teknisiNama || '',
                            teknisiNip: raportSignatories.teknisiNip || '',
                            pengawasNama: raportSignatories.pengawasNama || '',
                            pengawasNip: raportSignatories.pengawasNip || '',
                            kepalaMadrasah: raportSignatories.kepalaNama || madrasah.kepalaMadrasah,
                            nipKepalaMadrasah: raportSignatories.kepalaNip || madrasah.nipKepalaMadrasah
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] font-bold hover:opacity-90 cursor-pointer"
                      >
                        Simpan Sebagai Default Profil
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-[var(--cbt-border)] bg-[var(--cbt-bg-shell)] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  generateStudentTranscriptPDF({
                    studentRow: selectedStudentRecapRow,
                    subjectColumns: allSubjectsRecap.subjectColumns,
                    madrasah,
                    examTypeLabel: allSubjExamTypeLabel
                  });
                  showToast(`Transkrip ringkas ${selectedStudentRecapRow.studentName} berhasil diunduh!`, 'success');
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Transkrip Ringkas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  generateStudentRaportPDF({
                    studentRows: [selectedStudentRecapRow],
                    subjectColumns: allSubjectsRecap.subjectColumns,
                    madrasah,
                    examTypeLabel: allSubjExamTypeLabel,
                    tahunPelajaran: activeAcademicYearLabel,
                    semester: activeSemesterLabel,
                    studentsMeta: students,
                    rooms,
                    signatories: raportSignatories
                  });
                  showToast(`Raport Nilai ${selectedStudentRecapRow.studentName} berhasil diunduh!`, 'success');
                }}
                className="flex items-center gap-1.5 px-4 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Cetak Raport Siswa (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedStudentRecapRow(null)}
                className="px-4 py-2 bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
