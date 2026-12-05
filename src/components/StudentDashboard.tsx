import React, { useState, useMemo, useEffect } from 'react';
import { useCBT } from '../context/CBTContext';
import { Exam, ExamSession } from '../types';
import { ExamRunner } from './ExamRunner';
import { MobileWifiGuideModal } from './MobileWifiGuideModal';
import { offlineSyncManager } from '../utils/offlineSyncManager';
import { useOnlineStatus, useServiceWorkerStatus } from '../hooks/useOnlineStatus';
import {
  CalendarCheck,
  Award,
  Play,
  KeyRound,
  CheckCircle2,
  Sparkles,
  Info,
  Smartphone,
  TrendingUp,
  BarChart3,
  Target,
  Clock,
  BookOpen,
  GraduationCap,
  Layers,
  ChevronRight,
  AlertCircle,
  Database,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';

interface StudentDashboardProps {
  onStartExam?: (examId: string, token: string) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({ onStartExam }) => {
  const {
    currentUser,
    students,
    exams,
    questionBanks,
    subjects,
    questions,
    examResults,
    examSessions,
    madrasah,
    startExam,
    cacheExamOffline,
    logout,
    showToast
  } = useCBT();
  const isOnline = useOnlineStatus();
  const swStatus = useServiceWorkerStatus();
  const [cachedExamIds, setCachedExamIds] = useState<string[]>([]);

  // Find the student profile matching currentUser
  const currentStudent = useMemo(() => {
    if (!students || students.length === 0) return undefined;
    if (!currentUser) return students[0];
    return (
      students.find(
        s =>
          (s.userId && s.userId === currentUser.id) ||
          (currentUser.studentId && s.id === currentUser.studentId) ||
          (currentUser.username && s.username?.toLowerCase() === currentUser.username.toLowerCase()) ||
          (currentUser.name && s.nama?.toLowerCase() === currentUser.name.toLowerCase())
      ) || students[0]
    );
  }, [students, currentUser]);

  const isStudentActive = currentStudent ? currentStudent.status === 'aktif' : true;

  // Active exam session being taken right now (if not handled by App.tsx)
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [activeToken, setActiveToken] = useState<string>('');

  // Token input modal state
  const [selectedExamForToken, setSelectedExamForToken] = useState<Exam | null>(null);
  const [inputToken, setInputToken] = useState<string>('');
  const [showMobileGuide, setShowMobileGuide] = useState<boolean>(false);

  // Filter exams available for student's class (and optional session), hiding nonaktif subjects
  const availableExams = useMemo(() => {
    return (exams || []).filter(e => {
      if (e.status === 'arsip') return false;
      const linkedBank = questionBanks.find(b => b.id === e.bankId);
      const linkedSubj = subjects.find(
        s =>
          (linkedBank && s.id === linkedBank.subjectId) ||
          s.namaMataPelajaran.trim().toLowerCase() === (e.subjectName || '').trim().toLowerCase()
      );
      if (linkedSubj?.status === 'nonaktif') {
        const hasResult = (examResults || []).some(
          r => r.examId === e.id && (!currentStudent || r.studentId === currentStudent.id)
        );
        if (!hasResult) return false;
      }
      if (!currentStudent) return true;

      if (Array.isArray(e.targetSesi) && e.targetSesi.length > 0 && currentStudent.sesi) {
        if (!e.targetSesi.includes(currentStudent.sesi)) return false;
      }

      const hasClassIds = Array.isArray(e.targetClassIds) && e.targetClassIds.length > 0;
      const hasClassNames = Array.isArray(e.targetClassNames) && e.targetClassNames.length > 0;
      if (!hasClassIds && !hasClassNames) return true;

      const matchById = hasClassIds && e.targetClassIds.includes(currentStudent.classId);
      const matchByName =
        hasClassNames &&
        Boolean(currentStudent.namaKelas) &&
        e.targetClassNames.some(
          name => name.trim().toLowerCase() === currentStudent.namaKelas.trim().toLowerCase()
        );

      return matchById || matchByName;
    });
  }, [exams, questionBanks, subjects, examResults, currentStudent]);

  const studentResults = useMemo(() => {
    return (examResults || []).filter(r => r.studentId === currentStudent?.id);
  }, [examResults, currentStudent?.id]);

  // Compute performance metrics
  const completedCount = studentResults.length;
  const averageGrade = useMemo(() => {
    if (completedCount === 0) return 0;
    const sum = studentResults.reduce((acc, r) => {
      const val = Number(r.nilaiAkhir);
      return acc + (Number.isFinite(val) ? val : 0);
    }, 0);
    return Math.round((sum / completedCount) * 10) / 10;
  }, [studentResults, completedCount]);

  const passedCount = useMemo(() => {
    return studentResults.filter(r => {
      const score = Number(r.nilaiAkhir);
      const kkm = Number(r.kkm);
      return r.statusLulus === 'LULUS' || (Number.isFinite(score) ? score : 0) >= (Number.isFinite(kkm) ? kkm : 75);
    }).length;
  }, [studentResults]);

  const passRate = completedCount > 0 ? Math.round((passedCount / completedCount) * 100) : 0;
  const totalExamsCount = availableExams.length;
  const completionProgress = totalExamsCount > 0 ? Math.round((completedCount / totalExamsCount) * 100) : 0;

  const upcomingExams = useMemo(() => {
    return availableExams.filter(exam => !studentResults.some(r => r.examId === exam.id));
  }, [availableExams, studentResults]);

  // Pre-cache all active exams & questions into IndexedDB so students can continue offline if Wi-Fi drops
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const activeList = availableExams.filter(e => e.status === 'aktif');
      for (const ex of activeList) {
        await cacheExamOffline(ex.id);
      }
      const allCached = await offlineSyncManager.getAllCachedExams();
      if (!cancelled) {
        setCachedExamIds(allCached.map(c => c.examId));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [availableExams, cacheExamOffline]);

  const getExistingSession = (examId: string) => {
    if (!currentStudent) return undefined;
    const directKey = `sess-${currentStudent.id}-${examId}`;
    return (
      examSessions[directKey] ||
      (Object.values(examSessions) as ExamSession[]).find(
        s => s.studentId === currentStudent.id && s.examId === examId
      )
    );
  };

  const requestFullscreenOnGesture = () => {
    try {
      const docEl = document.documentElement;
      if (!document.fullscreenElement && typeof docEl.requestFullscreen === 'function') {
        docEl.requestFullscreen().catch(() => {
          // Ditangani oleh ExamRunner fallback jika iframe / browser memblokir
        });
      }
    } catch {
      // Abaikan jika browser memblokir fullscreen
    }
  };

  const launchExamRunner = (examId: string, token: string) => {
    requestFullscreenOnGesture();
    if (onStartExam) {
      onStartExam(examId, token);
    } else {
      setActiveExamId(examId);
      setActiveToken(token);
    }
  };

  const [deviceLockAlert, setDeviceLockAlert] = useState<string>('');
  const [violationLockAlert, setViolationLockAlert] = useState<string>('');
  const [isStartingExam, setIsStartingExam] = useState<boolean>(false);

  const handleStartExamClick = async (exam: Exam) => {
    setDeviceLockAlert('');
    setViolationLockAlert('');
    if (!isStudentActive) {
      showToast(
        'Status peserta Anda sedang NONAKTIF. Hanya siswa berstatus AKTIF yang dapat mengikuti ujian. Silakan hubungi Operator Madrasah atau Proktor.',
        'error'
      );
      return;
    }
    const existingSession = getExistingSession(exam.id);

    if (
      existingSession &&
      (existingSession.status === 'selesai' || existingSession.status === 'waktu_habis')
    ) {
      if (existingSession.terminatedByViolation) {
        const msg =
          existingSession.terminationReason ||
          'Ujian Anda telah dihentikan otomatis karena keluar browser/fullscreen atau belah layar. Hubungi Super Admin atau Operator CBT untuk mereset sesi ujian agar dapat mengikuti ujian kembali.';
        setViolationLockAlert(msg);
        showToast(msg, 'error');
      } else {
        showToast('Anda sudah menyelesaikan ujian ini.', 'info');
      }
      return;
    }

    if (existingSession && existingSession.status === 'sedang_mengerjakan') {
      if (currentStudent) {
        setIsStartingExam(true);
        const res = await startExam(exam.id, existingSession.tokenUsed || '', currentStudent.id);
        setIsStartingExam(false);
        if (!res.success) {
          if (res.code === 'DEVICE_LOCKED') {
            setDeviceLockAlert(res.message);
          } else if (res.code === 'TERMINATED_BY_VIOLATION') {
            setViolationLockAlert(res.message);
          }
          showToast(res.message, 'error');
          return;
        }
      }
      launchExamRunner(exam.id, existingSession.tokenUsed || '');
      return;
    }

    if (!exam.useToken) {
      if (!currentStudent) {
        showToast('Profil siswa tidak ditemukan.', 'error');
        return;
      }
      setIsStartingExam(true);
      const res = await startExam(exam.id, '', currentStudent.id);
      setIsStartingExam(false);
      if (!res.success) {
        if (res.code === 'DEVICE_LOCKED') {
          setDeviceLockAlert(res.message);
        } else if (res.code === 'TERMINATED_BY_VIOLATION') {
          setViolationLockAlert(res.message);
        }
        showToast(res.message, 'error');
        return;
      }
      launchExamRunner(exam.id, '');
      showToast(`Selamat mengerjakan ujian ${exam.namaUjian}.`, 'success');
      return;
    }

    setSelectedExamForToken(exam);
    setInputToken('');
  };

  const handleConfirmToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExamForToken) return;
    if (!isStudentActive) {
      showToast(
        'Status peserta Anda sedang NONAKTIF dan tidak memenuhi syarat mengikuti ujian.',
        'error'
      );
      setSelectedExamForToken(null);
      return;
    }
    if (!currentStudent) {
      showToast('Profil siswa tidak ditemukan.', 'error');
      return;
    }

    setIsStartingExam(true);
    const res = await startExam(selectedExamForToken.id, inputToken, currentStudent.id);
    setIsStartingExam(false);

    if (!res.success) {
      if (res.code === 'DEVICE_LOCKED') {
        setDeviceLockAlert(res.message);
        setSelectedExamForToken(null);
      } else if (res.code === 'TERMINATED_BY_VIOLATION') {
        setViolationLockAlert(res.message);
        setSelectedExamForToken(null);
      }
      showToast(res.message, 'error');
      return;
    }

    const examId = selectedExamForToken.id;
    const examTitle = selectedExamForToken.namaUjian;
    const usedTok = inputToken.trim().toUpperCase();
    setSelectedExamForToken(null);
    launchExamRunner(examId, usedTok);
    showToast(`Token valid! Selamat mengerjakan ujian ${examTitle}.`, 'success');
  };

  if (activeExamId) {
    return (
      <ExamRunner
        examId={activeExamId}
        token={activeToken}
        onExit={() => setActiveExamId(null)}
        onComplete={() => {
          setActiveExamId(null);
          logout();
        }}
      />
    );
  }

  // Predikat Nilai helper
  const getGradePredikat = (score: number) => {
    if (score >= 88) return { label: 'A (Sangat Baik)', color: 'text-[var(--cbt-accent-text)]', bg: 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent-border)]' };
    if (score >= 75) return { label: 'B (Baik / Tuntas)', color: 'text-[var(--cbt-blue-text)]', bg: 'bg-[var(--cbt-blue-bg)] border-[var(--cbt-blue-border)]' };
    if (score >= 60) return { label: 'C (Cukup)', color: 'text-[var(--cbt-amber-text)]', bg: 'bg-[var(--cbt-amber-bg)] border-[var(--cbt-amber-border)]' };
    return { label: 'D (Perlu Bimbingan)', color: 'text-[var(--cbt-rose-text)]', bg: 'bg-[var(--cbt-rose-bg)] border-[var(--cbt-rose-border)]' };
  };

  const predikat = getGradePredikat(averageGrade);

  return (
    <div className="space-y-6">
      {/* Student Welcome Banner */}
      <div className="bg-[var(--cbt-bg-shell)] border border-[var(--cbt-border-strong)] rounded-2xl p-5 sm:p-8 text-[var(--cbt-text-body)] shadow-sm relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2.5">
            <div className="inline-flex items-center space-x-2 px-3 py-1 bg-[var(--cbt-bg-card)] rounded-full text-xs font-mono font-semibold text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--cbt-amber-text)]" />
              <span>PORTAL ASESMEN SISWA MADRASAH</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-[var(--cbt-text-primary)]">
              Ahlan Wa Sahlan, {currentStudent?.nama}!
            </h1>
            <p className="text-xs sm:text-sm text-[var(--cbt-text-secondary)] max-w-xl leading-relaxed">
              Selamat datang di sistem CBT {madrasah.namaMadrasah}. Pantau rekap capaian belajar, progres ujian terjadwal, dan riwayat nilai asesmen Anda secara transparan.
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowMobileGuide(true)}
                className="inline-flex items-center space-x-2 text-xs font-semibold text-[var(--cbt-accent-text)] bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-accent-border)] px-3.5 py-2 rounded-xl transition-all shadow-xs"
              >
                <Smartphone className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                <span>Panduan Akses HP & Scan Barcode QR</span>
              </button>
            </div>
          </div>

          {/* Student ID Card Badge */}
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-xl border border-[var(--cbt-border-strong)] text-xs space-y-1.5 shrink-0 min-w-[240px] shadow-xs">
            <div className="flex justify-between">
              <span className="text-[var(--cbt-text-muted)]">NISN:</span>
              <span className="font-mono font-bold text-[var(--cbt-text-primary)]">{currentStudent?.nisn}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--cbt-text-muted)]">Kelas / Rombel:</span>
              <span className="font-bold text-[var(--cbt-text-primary)]">{currentStudent?.namaKelas}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--cbt-text-muted)]">Nomor Peserta:</span>
              <span className="font-mono font-bold text-[var(--cbt-amber-text)]">{currentStudent?.nomorPeserta}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--cbt-text-muted)]">Ruang Ujian:</span>
              <span className="font-bold text-[var(--cbt-accent-text)]">{currentStudent?.ruangId || 'LAB-01'}</span>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-[var(--cbt-border)]">
              <span className="text-[var(--cbt-text-muted)]">Status Ujian:</span>
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] border ${
                  isStudentActive
                    ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                    : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                }`}
              >
                {isStudentActive ? 'AKTIF (Bisa Ujian)' : 'NONAKTIF (Diblokir)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Inactive Student Eligibility Warning */}
      {!isStudentActive && (
        <div className="p-4 bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] rounded-2xl flex items-start gap-3 text-xs text-[var(--cbt-rose-text)] shadow-xs">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-sm">Akun Peserta Berstatus Nonaktif — Tidak Dapat Mengikuti Ujian</div>
            <p className="leading-relaxed">
              Syarat mengikuti ujian CBT adalah akun peserta berstatus <strong>AKTIF</strong>. Saat ini status Anda tercatat <strong>NONAKTIF</strong> oleh operator madrasah. Silakan hubungi Proktor atau Operator Madrasah untuk mengaktifkan kembali akun Anda.
            </p>
          </div>
        </div>
      )}

      {/* Visual Performance Summary Matrix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Rata-Rata Nilai */}
        <div className="bg-[var(--cbt-bg-card)] rounded-2xl p-5 border border-[var(--cbt-border)] shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--cbt-text-secondary)]">Rata-Rata Nilai</span>
            <div className="w-8 h-8 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] flex items-center justify-center">
              <Award className="w-4 h-4 text-[var(--cbt-accent-text)]" />
            </div>
          </div>

          <div>
            <div className="flex items-baseline space-x-2">
              <span className="text-3xl font-extrabold font-mono text-[var(--cbt-text-primary)]">
                {completedCount > 0 ? averageGrade : '—'}
              </span>
              <span className="text-xs text-[var(--cbt-text-muted)] font-mono">/ 100</span>
            </div>

            {/* Score progress bar */}
            <div className="mt-2.5 space-y-1">
              <div className="w-full bg-[var(--cbt-bg-elevated)] h-2 rounded-full overflow-hidden relative">
                <div
                  className="h-full bg-linear-to-r from-emerald-600 to-emerald-400 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, averageGrade)}%` }}
                />
                {/* KKM 75 Benchmark Marker */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-500 z-10"
                  style={{ left: '75%' }}
                  title="Batas KKM (75)"
                />
              </div>
              <div className="flex justify-between text-[10px] text-[var(--cbt-text-muted)]">
                <span>0</span>
                <span className="text-[var(--cbt-amber-text)] font-mono font-semibold">KKM 75</span>
                <span>100</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--cbt-border)] flex items-center justify-between">
            <span className="text-[11px] text-[var(--cbt-text-muted)]">Predikat:</span>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${predikat.bg} ${predikat.color}`}>
              {completedCount > 0 ? predikat.label : 'Belum Ada Data'}
            </span>
          </div>
        </div>

        {/* Card 2: Tingkat Kelulusan */}
        <div className="bg-[var(--cbt-bg-card)] rounded-2xl p-5 border border-[var(--cbt-border)] shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--cbt-text-secondary)]">Tingkat Kelulusan</span>
            <div className="w-8 h-8 rounded-xl bg-[var(--cbt-blue-bg)] border border-[var(--cbt-blue-border)] flex items-center justify-center">
              <Target className="w-4 h-4 text-[var(--cbt-blue-text)]" />
            </div>
          </div>

          <div>
            <div className="flex items-baseline space-x-2">
              <span className="text-3xl font-extrabold font-mono text-[var(--cbt-blue-text)]">
                {completedCount > 0 ? `${passRate}%` : '0%'}
              </span>
              <span className="text-xs text-[var(--cbt-text-muted)]">Tuntas KKM</span>
            </div>

            <div className="mt-2.5 space-y-1">
              <div className="w-full bg-[var(--cbt-bg-elevated)] h-2 rounded-full overflow-hidden">
                <div
                  className="h-full bg-linear-to-r from-sky-600 to-sky-400 rounded-full transition-all duration-500"
                  style={{ width: `${passRate}%` }}
                />
              </div>
              <div className="text-[10px] text-[var(--cbt-text-muted)] text-right font-mono">
                {passedCount} dari {completedCount} Ujian Tuntas
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--cbt-border)] flex items-center justify-between text-[11px]">
            <span className="text-[var(--cbt-text-muted)]">Status Asesmen:</span>
            <span className={`font-semibold ${passRate >= 75 ? 'text-[var(--cbt-accent-text)]' : 'text-[var(--cbt-amber-text)]'}`}>
              {passRate >= 75 ? 'Memuaskan' : 'Perlu Peningkatan'}
            </span>
          </div>
        </div>

        {/* Card 3: Progres Ujian Semester */}
        <div className="bg-[var(--cbt-bg-card)] rounded-2xl p-5 border border-[var(--cbt-border)] shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--cbt-text-secondary)]">Progres Kurikulum</span>
            <div className="w-8 h-8 rounded-xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-[var(--cbt-amber-text)]" />
            </div>
          </div>

          <div>
            <div className="flex items-baseline space-x-2">
              <span className="text-3xl font-extrabold font-mono text-[var(--cbt-text-primary)]">
                {completedCount}
              </span>
              <span className="text-xs text-[var(--cbt-text-muted)] font-mono">/ {totalExamsCount} Ujian</span>
            </div>

            <div className="mt-2.5 space-y-1">
              <div className="w-full bg-[var(--cbt-bg-elevated)] h-2 rounded-full overflow-hidden">
                <div
                  className="h-full bg-linear-to-r from-amber-600 to-amber-400 rounded-full transition-all duration-500"
                  style={{ width: `${completionProgress}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-[var(--cbt-text-muted)]">
                <span>Selesai</span>
                <span className="text-[var(--cbt-amber-text)] font-mono font-bold">{completionProgress}%</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--cbt-border)] flex items-center justify-between text-[11px]">
            <span className="text-[var(--cbt-text-muted)]">Sisa Ujian:</span>
            <span className="font-bold text-[var(--cbt-text-primary)] font-mono">{upcomingExams.length} Mata Pelajaran</span>
          </div>
        </div>

        {/* Card 4: Ujian Mendatang */}
        <div className="bg-[var(--cbt-bg-card)] rounded-2xl p-5 border border-[var(--cbt-border)] shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--cbt-text-secondary)]">Jadwal Terdekat</span>
            <div className="w-8 h-8 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] flex items-center justify-center">
              <CalendarCheck className="w-4 h-4 text-[var(--cbt-accent-text)]" />
            </div>
          </div>

          <div>
            {upcomingExams.length > 0 ? (
              <div className="space-y-1">
                <span className="text-base font-bold text-[var(--cbt-text-primary)] line-clamp-1">
                  {upcomingExams[0].namaUjian}
                </span>
                <div className="text-xs font-medium text-[var(--cbt-accent-text)]">
                  {upcomingExams[0].subjectName}
                </div>
                <div className="text-[11px] text-[var(--cbt-text-muted)] flex items-center gap-1 font-mono pt-1">
                  <Clock className="w-3 h-3 text-[var(--cbt-amber-text)]" />
                  <span>{upcomingExams[0].tanggalMulai} • {upcomingExams[0].durasiMenit} Menit</span>
                </div>
              </div>
            ) : (
              <div className="py-2 text-center text-xs text-[var(--cbt-text-muted)]">
                Semua mata ujian telah selesai dikerjakan.
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[var(--cbt-border)] flex items-center justify-between text-[11px]">
            <span className="text-[var(--cbt-text-muted)]">Status Pelaksanaan:</span>
            <span className="font-semibold text-[var(--cbt-accent-text)]">
              {upcomingExams.some(e => e.status === 'aktif') ? 'Ujian Aktif Tersedia' : 'Menunggu Sesi'}
            </span>
          </div>
        </div>
      </div>

      {/* Visual Performance History & Progress Chart */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl border border-[var(--cbt-border)] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--cbt-border)]">
          <div className="flex items-center space-x-2">
            <BarChart3 className="w-4 h-4 text-[var(--cbt-accent-text)]" />
            <h2 className="text-sm font-bold text-[var(--cbt-text-primary)] uppercase tracking-wider">
              Grafik Riwayat & Capaian Nilai Siswa
            </h2>
          </div>
          <div className="flex items-center space-x-4 text-xs">
            <div className="flex items-center space-x-1.5">
              <span className="w-3 h-3 rounded bg-[var(--cbt-accent)]" />
              <span className="text-[var(--cbt-text-secondary)]">Nilai Ujian</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <span className="w-3 h-0.5 bg-amber-500" />
              <span className="text-[var(--cbt-amber-text)] font-mono font-semibold">Batas KKM (75)</span>
            </div>
          </div>
        </div>

        {studentResults.length > 0 ? (
          <div className="space-y-4">
            {/* Progress Bars Chart View */}
            <div className="space-y-3 pt-2">
              {studentResults.map((r, idx) => {
                const score = r.nilaiAkhir || 0;
                const isPass = score >= (r.kkm || 75);
                const percentage = Math.min(100, Math.max(5, score));

                return (
                  <div key={r.id || idx} className="p-3.5 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl hover:border-[var(--cbt-border-strong)] transition-all space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div>
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <span className="text-xs font-bold text-[var(--cbt-text-primary)]">{r.examName}</span>
                          <span className="text-[10px] text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded font-medium">
                            {r.subjectName}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--cbt-text-muted)] font-mono mt-0.5">
                          Diselesaikan: {r.finishedAt || '-'} • Benar: {r.benarCount}/{r.totalSoal} Soal
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 self-end sm:self-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            isPass
                              ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                              : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                          }`}
                        >
                          {isPass ? 'LULUS KKM' : 'REMIDI'}
                        </span>
                        <div className="text-right">
                          <span className="text-lg font-extrabold font-mono text-[var(--cbt-accent-text)]">
                            {score}
                          </span>
                          <span className="text-[10px] text-[var(--cbt-text-muted)] font-mono block">KKM: {r.kkm || 75}</span>
                        </div>
                      </div>
                    </div>

                    {/* Visual Stepped / Linear Bar with KKM Marker */}
                    <div className="relative pt-1">
                      <div className="w-full bg-[var(--cbt-bg-elevated)] h-3.5 rounded-lg overflow-hidden relative">
                        <div
                          className={`h-full rounded-lg transition-all duration-700 ${
                            isPass
                              ? 'bg-linear-to-r from-emerald-600 via-teal-500 to-emerald-400'
                              : 'bg-linear-to-r from-rose-600 to-rose-400'
                          }`}
                          style={{ width: `${percentage}%` }}
                        />
                        {/* KKM 75 Reference Line Indicator */}
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-amber-500 z-20"
                          style={{ left: `${r.kkm || 75}%` }}
                          title={`Ambang Batas KKM (${r.kkm || 75})`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Performance Analysis Note */}
            <div className="p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl flex items-start space-x-2.5 text-xs text-[var(--cbt-text-secondary)]">
              <Info className="w-4 h-4 text-[var(--cbt-accent-text)] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold text-[var(--cbt-text-primary)]">Catatan Evaluasi Pembelajaran Siswa:</span>
                <p className="leading-relaxed text-[11px]">
                  Rata-rata nilai keseluruhan Anda adalah <strong className="text-[var(--cbt-accent-text)] font-mono">{averageGrade}</strong> dengan predikat <strong className="text-[var(--cbt-text-primary)]">{predikat.label}</strong>. Pertahankan konsistensi belajar Anda pada mata ujian berikutnya.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] flex items-center justify-center mx-auto text-[var(--cbt-text-muted)]">
              <BarChart3 className="w-6 h-6 text-[var(--cbt-text-muted)]" />
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-[var(--cbt-text-primary)] text-sm">Belum Ada Riwayat Ujian</h4>
              <p className="text-xs text-[var(--cbt-text-muted)] max-w-md mx-auto">
                Grafik performa dan rekap nilai otomatis terisi setelah Anda menyelesaikan ujian pada daftar jadwal di bawah.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Device Lock Warning Banner (Server-Side Session Lock) */}
      {deviceLockAlert && (
        <div className="p-4 bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] rounded-2xl flex items-start justify-between gap-3 text-xs text-[var(--cbt-rose-text)] shadow-xs">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sm">Sesi Terkunci di Perangkat Lain</div>
              <p className="leading-relaxed">{deviceLockAlert}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDeviceLockAlert('')}
            className="px-2 py-1 rounded-lg hover:bg-black/10 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Violation Auto-Termination Banner */}
      {violationLockAlert && (
        <div className="p-4 bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] rounded-2xl flex items-start justify-between gap-3 text-xs text-[var(--cbt-rose-text)] shadow-xs">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sm">Ujian Dihentikan Otomatis (Pelanggaran Layar)</div>
              <p className="leading-relaxed">{violationLockAlert}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setViolationLockAlert('')}
            className="px-2 py-1 rounded-lg hover:bg-black/10 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Available & Upcoming Exams Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <CalendarCheck className="w-4 h-4 text-[var(--cbt-accent-text)]" />
            <h2 className="text-sm font-bold text-[var(--cbt-text-primary)] uppercase tracking-wider">Jadwal Ujian Tersedia & Mendatang</h2>
          </div>
          <div className="flex items-center space-x-2">
            <span
              className="inline-flex items-center space-x-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]"
              title="Service Worker & IndexedDB menyimpan soal dan jawaban secara lokal jika koneksi Wi-Fi terputus"
            >
              <Database className="w-3 h-3" />
              <span>
                {swStatus.swReady
                  ? 'Mode Luring Siap (SW + IndexedDB)'
                  : 'Cache Lokal IndexedDB Aktif'}
              </span>
            </span>
            <span className="text-xs font-mono text-[var(--cbt-text-muted)]">
              {availableExams.length} Mata Ujian Terdaftar
            </span>
          </div>
        </div>

        {availableExams.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availableExams.map(exam => {
              const existingSession = getExistingSession(exam.id);
              const isSessionFinished =
                existingSession?.status === 'selesai' || existingSession?.status === 'waktu_habis';
              const isTerminatedByViolation = Boolean(
                isSessionFinished && existingSession?.terminatedByViolation
              );
              const isCompleted =
                studentResults.some(r => r.examId === exam.id) || isSessionFinished;
              const isInProgress = !isCompleted && existingSession?.status === 'sedang_mengerjakan';
              const isAktif = exam.status === 'aktif';

              return (
                <div
                  key={exam.id}
                  className="bg-[var(--cbt-bg-card)] rounded-2xl p-5 border border-[var(--cbt-border)] shadow-sm flex flex-col justify-between space-y-4 hover:border-[var(--cbt-accent-border)] transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] border border-[var(--cbt-border-strong)] px-2 py-0.5 rounded">
                        {exam.kodeUjian}
                      </span>
                      {isTerminatedByViolation ? (
                        <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Dihentikan (Pelanggaran)
                        </span>
                      ) : isCompleted ? (
                        <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)] flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Sudah Selesai
                        </span>
                      ) : isAktif ? (
                        <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--cbt-accent)] animate-pulse" />
                          Sedang Berlangsung
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border border-[var(--cbt-border)] capitalize">
                          {exam.status === 'draft'
                            ? 'Akan Datang (Terjadwal)'
                            : exam.status === 'selesai'
                            ? 'Selesai / Ditutup'
                            : exam.status}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-[var(--cbt-text-primary)] mt-2">
                      {exam.namaUjian}
                    </h3>
                    <div className="text-xs font-semibold text-[var(--cbt-accent-text)] mt-0.5">
                      {exam.subjectName} • {exam.jenisUjian}
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-3 p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-xs text-[var(--cbt-text-secondary)]">
                      <div>
                        <span className="text-[10px] text-[var(--cbt-text-muted)] block">Jadwal Pelaksanaan</span>
                        <span className="font-semibold text-[var(--cbt-text-primary)]">
                          {exam.tanggalMulai} ({exam.jamMulai} - {exam.jamSelesai})
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--cbt-text-muted)] block">Alokasi Waktu & Soal</span>
                        <span className="font-semibold text-[var(--cbt-text-primary)]">
                          {exam.durasiMenit} Menit (
                          {exam.jumlahSoal && exam.jumlahSoal > 0
                            ? exam.jumlahSoal
                            : questions.filter(q => q.bankId === exam.bankId).length}{' '}
                          Soal)
                        </span>
                      </div>
                    </div>
                  </div>

                  {isTerminatedByViolation ? (
                    <div className="p-3 bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] rounded-xl text-center text-xs text-[var(--cbt-rose-text)] space-y-1">
                      <div className="font-bold">Ujian Dihentikan Otomatis &amp; Terkunci</div>
                      <p className="text-[11px] leading-relaxed">
                        {existingSession?.terminationReason ||
                          'Terdeteksi keluar browser / fullscreen atau belah layar.'}{' '}
                        Hubungi <strong>Super Admin</strong> atau <strong>Operator CBT</strong> untuk reset sesi agar bisa ujian kembali.
                      </p>
                    </div>
                  ) : isCompleted ? (
                    <div className="p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-center text-xs text-[var(--cbt-text-muted)]">
                      Hasil lembar jawaban Anda telah tersimpan di server.
                    </div>
                  ) : isAktif ? (
                      <div className="space-y-2">
                        {cachedExamIds.includes(exam.id) && (
                          <div className="flex items-center justify-center space-x-1.5 text-[11px] font-semibold text-[var(--cbt-accent-text)]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>
                              {isOnline
                                ? 'Paket soal tersimpan di IndexedDB (Siap dikerjakan luring jika Wi-Fi putus)'
                                : 'Mode Luring Aktif — Paket soal siap dari IndexedDB'}
                            </span>
                          </div>
                        )}
                        <button
                          onClick={() => handleStartExamClick(exam)}
                          disabled={isStartingExam || !isStudentActive}
                          className={`w-full py-3 text-xs font-bold rounded-xl shadow-sm flex items-center justify-center space-x-2 transition-all min-h-[44px] ${
                            !isStudentActive
                              ? 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] cursor-not-allowed'
                              : 'bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] disabled:opacity-60 text-white active:scale-98'
                          }`}
                        >
                          {!isStudentActive ? (
                            <ShieldAlert className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-white" />
                          )}
                          <span>
                            {!isStudentActive
                              ? 'Tidak Dapat Mengikuti Ujian (Status Nonaktif)'
                              : isStartingExam
                              ? 'Memverifikasi Server & Kunci Perangkat...'
                              : isInProgress
                              ? 'Lanjutkan Kerjakan Ujian'
                              : 'Mulai Kerjakan Ujian'}
                          </span>
                        </button>
                      </div>
                  ) : (
                    <button
                      disabled
                      className="w-full py-3 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border border-[var(--cbt-border)] text-xs font-bold rounded-xl cursor-not-allowed min-h-[44px]"
                    >
                      {exam.status === 'selesai' ? 'Ujian Telah Ditutup' : 'Ujian Belum Dibuka'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl p-8 border border-[var(--cbt-border)] text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] flex items-center justify-center mx-auto text-[var(--cbt-text-muted)]">
              <CalendarCheck className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-[var(--cbt-text-primary)]">
              Belum Ada Jadwal Ujian untuk Kelas Anda
            </h3>
            <p className="text-xs text-[var(--cbt-text-muted)] max-w-md mx-auto">
              Belum ditemukan jadwal ujian yang ditargetkan untuk rombel{' '}
              <span className="font-semibold text-[var(--cbt-text-primary)]">{currentStudent?.namaKelas || '-'}</span>. Silakan hubungi proktor atau guru mata pelajaran apabila jadwal belum muncul.
            </p>
          </div>
        )}
      </div>

      {/* Detailed Exam Results Table */}
      {studentResults.length > 0 && (
        <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl border border-[var(--cbt-border)] shadow-sm space-y-4">
          <div className="flex items-center space-x-2 pb-3 border-b border-[var(--cbt-border)]">
            <Award className="w-4 h-4 text-[var(--cbt-amber-text)]" />
            <h2 className="text-sm font-bold text-[var(--cbt-text-primary)] uppercase tracking-wider">Tabel Rincian Lembar Jawaban & Nilai</h2>
          </div>

          <div className="border border-[var(--cbt-border)] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[500px]">
              <thead className="bg-[var(--cbt-bg-shell)] text-[var(--cbt-text-secondary)] font-bold border-b border-[var(--cbt-border)]">
                <tr>
                  <th className="p-3">Mata Ujian</th>
                  <th className="p-3">Waktu Selesai</th>
                  <th className="p-3 text-center">Jawaban Benar</th>
                  <th className="p-3 text-center">Nilai Akhir</th>
                  <th className="p-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cbt-border)]">
                {studentResults.map(r => (
                  <tr key={r.id} className="hover:bg-[var(--cbt-bg-subtle)] transition-colors">
                    <td className="p-3 font-bold text-[var(--cbt-text-primary)]">{r.examName}</td>
                    <td className="p-3 text-[var(--cbt-text-muted)] font-mono">{r.finishedAt || '-'}</td>
                    <td className="p-3 text-center">
                      <span className="font-bold text-[var(--cbt-accent-text)] font-mono">{r.benarCount}</span> / {r.totalSoal}
                    </td>
                    <td className="p-3 text-center font-mono font-extrabold text-sm text-[var(--cbt-accent-text)]">
                      {r.nilaiAkhir}
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          r.statusLulus === 'LULUS'
                            ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                            : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                        }`}
                      >
                        {r.statusLulus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tata Tertib & Rules Card */}
      <div className="bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-2xl p-5 space-y-3 text-xs">
        <div className="flex items-center space-x-2 font-bold text-[var(--cbt-amber-text)]">
          <Info className="w-4 h-4 text-[var(--cbt-amber-text)]" />
          <span className="uppercase tracking-wider">Tata Tertib & Petunjuk Pengerjaan CBT Madrasah</span>
        </div>
        <ul className="list-disc list-inside space-y-1.5 text-[var(--cbt-text-secondary)] text-[11px] leading-relaxed">
          <li>Pastikan perangkat HP/laptop Anda terhubung ke jaringan Wi-Fi CBT Madrasah yang sama dengan komputer server.</li>
          <li>Masukkan <strong className="text-[var(--cbt-text-primary)]">Token Ujian</strong> yang diberikan oleh Bapak/Ibu Pengawas Ruang.</li>
          <li>Jawaban Anda otomatis tersimpan (autosave) secara berkala setiap detik ke server lokal dan IndexedDB.</li>
          <li>Dilarang membuka tab baru, browser lain, atau aplikasi selain jendela ujian CBT.</li>
          <li>Jika terjadi kendala sinyal atau baterai HP habis, segera hubungi Proktor Ruang untuk melanjutkan ujian.</li>
        </ul>
      </div>

      {/* Modal: Input Token */}
      {selectedExamForToken && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleConfirmToken}
            className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-sm w-full p-6 border border-[var(--cbt-border-strong)] space-y-4 animate-in fade-in zoom-in-95 duration-150 text-[var(--cbt-text-body)]"
          >
            <div className="text-center space-y-1">
              <div className="w-12 h-12 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-xl flex items-center justify-center mx-auto mb-2">
                <KeyRound className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">Masukkan Token Ujian</h3>
              <p className="text-xs text-[var(--cbt-text-muted)]">
                {selectedExamForToken.namaUjian}
              </p>
            </div>

            <div>
              <input
                type="text"
                required
                autoFocus
                value={inputToken}
                onChange={e => setInputToken(e.target.value.toUpperCase())}
                placeholder="CONTOH: CBT-2026-01"
                className="w-full px-4 py-3 text-center font-mono font-bold text-lg uppercase tracking-widest bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] focus:border-[var(--cbt-accent)] rounded-xl focus:outline-none text-[var(--cbt-accent-text)] placeholder-[var(--cbt-text-muted)]"
              />
              <div className="text-[10px] text-center text-[var(--cbt-text-muted)] mt-1.5">
                (Mintalah token resmi kepada pengawas di ruang ujian)
              </div>
            </div>

            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedExamForToken(null)}
                className="flex-1 py-2.5 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-secondary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-sm transition-all"
              >
                Konfirmasi & Mulai
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Wi-Fi Guide Modal */}
      <MobileWifiGuideModal
        isOpen={showMobileGuide}
        onClose={() => setShowMobileGuide(false)}
      />
    </div>
  );
};

