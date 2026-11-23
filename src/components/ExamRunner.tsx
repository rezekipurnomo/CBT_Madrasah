import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useCBT } from '../context/CBTContext';
import { ExamSession, Question, StudentAnswer } from '../types';
import { offlineSyncManager } from '../utils/offlineSyncManager';
import { QRCodeDisplay } from './QRCodeDisplay';
import { ThemeSwitcher } from './ThemeSwitcher';
import confetti from 'canvas-confetti';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Send,
  Sparkles,
  School,
  FileText,
  Maximize2,
  Minimize2,
  Check,
  AlertCircle,
  Wifi,
  WifiOff,
  Grid,
  X,
  Smartphone,
  RefreshCw,
  Download,
  ShieldCheck,
  HardDrive,
  Database,
  QrCode,
  Volume2,
  VolumeX,
  BellRing
} from 'lucide-react';

interface ExamRunnerProps {
  examId: string;
  token: string;
  onExit: () => void;
  onComplete?: () => void;
}

export const ExamRunner: React.FC<ExamRunnerProps> = ({ examId, token, onExit, onComplete }) => {
  const {
    currentUser,
    students,
    exams,
    questions,
    examSessions,
    saveStudentAnswer,
    toggleFlagAnswer,
    finishExamSession,
    syncOfflineQueue,
    exportEmergencySessionBackup,
    logout,
    showToast
  } = useCBT();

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
  const exam = exams.find(e => e.id === examId);

  // Find or determine student's active session
  const directSessionId = `sess-${currentStudent?.id}-${examId}`;
  const matchedExistingSession =
    examSessions[directSessionId] ||
    (Object.values(examSessions) as ExamSession[]).find(
      s => s.studentId === currentStudent?.id && s.examId === examId
    );
  const sessionId = matchedExistingSession?.id || directSessionId;
  const session = matchedExistingSession || {
    id: sessionId,
    examId: examId,
    studentId: currentStudent?.id || 'std-1',
    studentName: currentStudent?.nama || 'Siswa Peserta',
    nisn: currentStudent?.nisn || '0089123456',
    namaKelas: currentStudent?.namaKelas || 'Kelas 9A',
    roomName: currentStudent?.ruangId || 'LAB-01',
    status: 'sedang_mengerjakan' as const,
    startedAt: '07:30:00',
    remainingSeconds: (Number(exam?.durasiMenit) || 60) * 60,
    totalQuestions: Number(exam?.jumlahSoal) || 10,
    totalAnswered: 0,
    answers: {},
    questionOrder: (questions || [])
      .filter(q => !exam?.bankId || q.bankId === exam.bankId)
      .map(q => q.id),
    ipAddress: '192.168.0.105',
    deviceInfo: 'CBT Mobile Secure'
  };

  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    const saved = localStorage.getItem(`CBT_MADRASAH_CURR_Q_INDEX_${sessionId}`);
    return saved ? parseInt(saved, 10) || 0 : 0;
  });

  useEffect(() => {
    localStorage.setItem(`CBT_MADRASAH_CURR_Q_INDEX_${sessionId}`, currentIndex.toString());
  }, [currentIndex, sessionId]);

  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xlarge'>('normal');
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [confirmChecked, setConfirmChecked] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<string>('Tersimpan di Server');
  const [saveTime, setSaveTime] = useState<string>(new Date().toLocaleTimeString('id-ID'));
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  // Local countdown
  const [timeLeft, setTimeLeft] = useState<number>(() => {
    const secs = Number(session?.remainingSeconds);
    return Number.isFinite(secs) && secs >= 0 ? secs : 3600;
  });

  // Offline sync states
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState<boolean>(false);
  const [emergencyBackupData, setEmergencyBackupData] = useState<{ fileName: string; jsonData: string } | null>(null);
  const [isExamFinished, setIsExamFinished] = useState<boolean>(false);
  const [redirectCountdown, setRedirectCountdown] = useState<number>(2);
  const [isAlertMuted, setIsAlertMuted] = useState<boolean>(false);
  const [hasDismissedLowTimeBanner, setHasDismissedLowTimeBanner] = useState<boolean>(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const triggeredAlertMilestonesRef = useRef<Set<number>>(new Set());

  const isCompletedState =
    isExamFinished ||
    session?.status === 'selesai' ||
    session?.status === 'waktu_habis';

  const completeAndReturnToLogin = useCallback(() => {
    localStorage.removeItem(`CBT_MADRASAH_CURR_Q_INDEX_${sessionId}`);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    if (onComplete) {
      onComplete();
    } else {
      onExit();
      logout();
    }
  }, [sessionId, onComplete, onExit, logout]);

  useEffect(() => {
    if (!isCompletedState) return;
    setRedirectCountdown(2);

    const countdownInterval = setInterval(() => {
      setRedirectCountdown(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const redirectTimer = setTimeout(() => {
      completeAndReturnToLogin();
    }, 2000);

    return () => {
      clearInterval(countdownInterval);
      clearTimeout(redirectTimer);
    };
  }, [isCompletedState, completeAndReturnToLogin]);

  // Check pending offline items count
  const checkPendingQueue = useCallback(async () => {
    try {
      const items = await offlineSyncManager.getPendingQueue(sessionId);
      setPendingQueueCount(items.length);
    } catch (e) {
      // ignore
    }
  }, [sessionId]);

  // Sync offline queue to server/session state
  const handleTriggerSync = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const res = await syncOfflineQueue(sessionId);
      if (res.syncedCount > 0) {
        showToast(`Berhasil menyinkronkan ${res.syncedCount} jawaban ke server!`, 'success');
        setSaveStatus('Tersinkronisasi ke Server');
        setSaveTime(new Date().toLocaleTimeString('id-ID'));
      }
      await checkPendingQueue();
    } catch (e) {
      console.warn('Sync failed:', e);
    } finally {
      setIsSyncing(false);
    }
  }, [sessionId, isSyncing, syncOfflineQueue, showToast, checkPendingQueue]);

  // Online / Offline listener and auto-sync triggers
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      showToast('Koneksi Wi-Fi ke Server Terhubung Kembali! Menyinkronkan jawaban...', 'success');
      handleTriggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
      showToast('PERINGATAN: Wi-Fi Terputus! Jawaban tersimpan di memori HP Anda.', 'warning');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check
    checkPendingQueue();

    // Auto-sync interval (every 8 seconds if online and there are pending items)
    const syncInterval = setInterval(() => {
      checkPendingQueue();
      if (navigator.onLine) {
        handleTriggerSync();
      }
    }, 8000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(syncInterval);
    };
  }, [showToast, handleTriggerSync, checkPendingQueue]);

  // Generate Emergency Backup
  const handleOpenEmergencyModal = async () => {
    const backup = await exportEmergencySessionBackup(sessionId);
    setEmergencyBackupData(backup);
    setShowEmergencyModal(true);
  };

  const handleDownloadBackupFile = () => {
    if (!emergencyBackupData) return;
    const blob = new Blob([emergencyBackupData.jsonData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = emergencyBackupData.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Berkas cadangan darurat (.cbt) berhasil diunduh!', 'success');
  };

  const playTimeWarningAudio = useCallback((forcePlay = false) => {
    if (isAlertMuted && !forcePlay) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const playTone = (freq: number, startOffset: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.18, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      // Two-pulse attention chime
      playTone(880, 0, 0.18);
      playTone(660, 0.22, 0.24);
    } catch {
      // Ignore Web Audio errors if blocked by browser policy
    }
  }, [isAlertMuted]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const isLowTimeWarning = !isCompletedState && timeLeft > 0 && timeLeft < 300;

  // Trigger audio + toast alert when remaining time drops below 5 minutes and at final milestones
  useEffect(() => {
    if (!isLowTimeWarning) return;

    const milestones = [299, 120, 60, 30];
    for (const milestone of milestones) {
      if (timeLeft <= milestone && !triggeredAlertMilestonesRef.current.has(milestone)) {
        triggeredAlertMilestonesRef.current.add(milestone);
        if (milestone === 299) {
          showToast('Peringatan: Sisa waktu ujian kurang dari 5 menit!', 'warning');
        }
        playTimeWarningAudio();
        break;
      }
    }
  }, [isLowTimeWarning, timeLeft, playTimeWarningAudio, showToast]);

  useEffect(() => {
    if (!session || session.status === 'selesai' || session.status === 'waktu_habis') {
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          finishExamSession(sessionId, true);
          setIsExamFinished(true);
          showToast('Waktu ujian telah habis! Jawaban Anda otomatis dikumpulkan ke server.', 'warning');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [sessionId, session?.status, finishExamSession, showToast]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  };

  const sessionQuestions = useMemo(() => {
    if (!session || !Array.isArray(session.questionOrder)) return [];
    return session.questionOrder
      .map(qId => (questions || []).find(q => q.id === qId))
      .filter((q): q is Question => q !== undefined);
  }, [session, questions]);

  const currentQuestion: Question | undefined = sessionQuestions[currentIndex];
  const currentAnswer: StudentAnswer | undefined = currentQuestion ? session?.answers[currentQuestion.id] : undefined;

  const handleSelectPGOption = (optionId: string) => {
    if (!currentQuestion) return;
    saveStudentAnswer(sessionId, currentQuestion.id, optionId);
    setSaveStatus('Tersimpan');
    setSaveTime(new Date().toLocaleTimeString('id-ID'));
  };

  const handleTogglePGKompleks = (optionId: string) => {
    if (!currentQuestion) return;
    const prevArr: string[] = Array.isArray(currentAnswer?.jawaban) ? currentAnswer.jawaban : [];
    let updatedArr: string[];
    if (prevArr.includes(optionId)) {
      updatedArr = prevArr.filter(id => id !== optionId);
    } else {
      updatedArr = [...prevArr, optionId];
    }
    saveStudentAnswer(sessionId, currentQuestion.id, updatedArr);
    setSaveStatus('Tersimpan');
    setSaveTime(new Date().toLocaleTimeString('id-ID'));
  };

  const handleTrueFalseChange = (statementId: string, value: boolean) => {
    if (!currentQuestion) return;
    const prevObj = (typeof currentAnswer?.jawaban === 'object' && currentAnswer?.jawaban !== null) ? currentAnswer.jawaban : {};
    const updatedObj = {
      ...prevObj,
      [statementId]: value
    };
    saveStudentAnswer(sessionId, currentQuestion.id, updatedObj);
    setSaveStatus('Tersimpan');
    setSaveTime(new Date().toLocaleTimeString('id-ID'));
  };

  const handleMatchingChange = (premiseId: string, matchValue: string) => {
    if (!currentQuestion) return;
    const prevObj = (typeof currentAnswer?.jawaban === 'object' && currentAnswer?.jawaban !== null) ? currentAnswer.jawaban : {};
    const updatedObj = {
      ...prevObj,
      [premiseId]: matchValue
    };
    saveStudentAnswer(sessionId, currentQuestion.id, updatedObj);
    setSaveStatus('Tersimpan');
    setSaveTime(new Date().toLocaleTimeString('id-ID'));
  };

  const handleShortAnswerChange = (text: string) => {
    if (!currentQuestion) return;
    saveStudentAnswer(sessionId, currentQuestion.id, text);
    setSaveStatus('Tersimpan');
    setSaveTime(new Date().toLocaleTimeString('id-ID'));
  };

  const handleEssayChange = (text: string) => {
    if (!currentQuestion) return;
    saveStudentAnswer(sessionId, currentQuestion.id, text);
    setSaveStatus('Tersimpan');
    setSaveTime(new Date().toLocaleTimeString('id-ID'));
  };

  const handleFinishSubmit = () => {
    finishExamSession(sessionId, false);
    setShowConfirmModal(false);
    setIsExamFinished(true);
    confetti({
      particleCount: 120,
      spread: 70,
      origin: { y: 0.6 }
    });
    showToast('Alhamdulillah, ujian berhasil diselesaikan & dikumpulkan!', 'success');
  };

  const formatTime = (secs: number) => {
    const safeSecs = Number.isFinite(secs) && secs >= 0 ? Math.floor(secs) : 0;
    const hours = Math.floor(safeSecs / 3600);
    const minutes = Math.floor((safeSecs % 3600) / 60);
    const seconds = safeSecs % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  if (!exam) {
    return (
      <div className="min-h-screen bg-[var(--cbt-bg-canvas)] flex items-center justify-center p-4">
        <div className="bg-[var(--cbt-bg-card)] p-6 rounded-2xl border border-[var(--cbt-border-strong)] max-w-md text-center text-[var(--cbt-text-body)] shadow-sm">
          <AlertTriangle className="w-12 h-12 text-[var(--cbt-amber-text)] mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[var(--cbt-text-primary)]">Sesi Ujian Tidak Ditemukan</h2>
          <p className="text-sm text-[var(--cbt-text-secondary)] mt-2">Sesi ini mungkin telah berakhir atau telah dipindahkan oleh pengawas.</p>
          <button
            onClick={onExit}
            className="mt-5 px-5 py-2 bg-[var(--cbt-accent)] text-white text-sm font-semibold rounded-xl hover:bg-[var(--cbt-accent-hover)]"
          >
            Kembali ke Beranda
          </button>
        </div>
      </div>
    );
  }

  if (isCompletedState) {
    return (
      <div className="min-h-screen bg-[var(--cbt-bg-canvas)] flex items-center justify-center p-4">
        <div className="bg-[var(--cbt-bg-card)] p-6 sm:p-8 rounded-2xl border border-[var(--cbt-accent-border)] max-w-md w-full text-center text-[var(--cbt-text-body)] shadow-lg space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] flex items-center justify-center mx-auto text-[var(--cbt-accent-text)]">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[var(--cbt-text-primary)]">Ujian Telah Selesai</h2>
            <p className="text-xs sm:text-sm text-[var(--cbt-text-secondary)] leading-relaxed">
              Alhamdulillah, seluruh jawaban Anda untuk ujian{' '}
              <strong className="text-[var(--cbt-text-primary)]">{exam.namaUjian}</strong> telah berhasil dikumpulkan ke server.
            </p>
          </div>
          <div className="p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-xs text-[var(--cbt-text-muted)]">
            Mengalihkan kembali ke halaman login dalam{' '}
            <span className="font-mono font-bold text-[var(--cbt-accent-text)]">{redirectCountdown}</span> detik...
          </div>
          <button
            type="button"
            onClick={completeAndReturnToLogin}
            className="w-full py-2.5 px-5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition-all"
          >
            Kembali ke Halaman Login Sekarang
          </button>
        </div>
      </div>
    );
  }

  const answeredCount = (Object.values(session.answers) as StudentAnswer[]).filter(a => a.isAnswered).length;
  const flaggedCount = (Object.values(session.answers) as StudentAnswer[]).filter(a => a.isFlagged).length;
  const unansweredCount = (session.totalQuestions || sessionQuestions.length) - answeredCount;

  const getFontSizeClass = () => {
    switch (fontSize) {
      case 'large':
        return 'text-lg leading-relaxed';
      case 'xlarge':
        return 'text-xl leading-loose';
      default:
        return 'text-sm sm:text-base leading-normal';
    }
  };

  return (
    <div className="min-h-screen bg-[var(--cbt-bg-canvas)] text-[var(--cbt-text-body)] flex flex-col select-none antialiased overscroll-contain">
      {/* Offline Alert Banner if Wi-Fi Drops on Phone */}
      {!isOnline && (
        <div className="bg-rose-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center space-x-2 sticky top-0 z-50 animate-pulse">
          <WifiOff className="w-4 h-4" />
          <span>PERINGATAN WI-FI: Sambungan ke server terputus. Jawaban tetap tersimpan di HP. Segera hubungi proktor jika belum terhubung.</span>
        </div>
      )}

      {/* Visual & Audio Low Time Alert Banner (< 5 minutes remaining) */}
      {isLowTimeWarning && !hasDismissedLowTimeBanner && (
        <div
          role="alert"
          aria-live="assertive"
          className="bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-b border-[var(--cbt-rose-border)] px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 z-45"
        >
          <div className="flex items-center space-x-2">
            <BellRing className="w-4 h-4 shrink-0 animate-bounce" />
            <span>
              PERINGATAN WAKTU: Sisa waktu ujian kurang dari 5 menit ({formatTime(timeLeft)})! Segera periksa dan kumpulkan jawaban Anda.
            </span>
          </div>
          <div className="flex items-center space-x-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const nextMuted = !isAlertMuted;
                setIsAlertMuted(nextMuted);
                if (!nextMuted) {
                  playTimeWarningAudio(true);
                }
              }}
              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[var(--cbt-bg-card)] border border-[var(--cbt-rose-border)] text-[var(--cbt-rose-text)] hover:opacity-90 transition-opacity text-[11px] font-semibold"
              title={isAlertMuted ? 'Aktifkan Suara Peringatan' : 'Bisukan Suara Peringatan'}
            >
              {isAlertMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isAlertMuted ? 'Suara Dibisukan' : 'Bisukan Suara'}</span>
            </button>
            <button
              type="button"
              onClick={() => setHasDismissedLowTimeBanner(true)}
              className="p-1 rounded-lg hover:bg-[var(--cbt-bg-card)]/60 text-[var(--cbt-rose-text)]"
              title="Tutup Banner"
              aria-label="Tutup peringatan waktu"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 bg-[var(--cbt-bg-shell)] text-[var(--cbt-text-primary)] shadow-sm border-b border-[var(--cbt-border)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          {/* Madrasah Logo & Exam Title */}
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--cbt-bg-card)] border border-[var(--cbt-accent-border)] flex items-center justify-center font-bold text-[var(--cbt-accent-text)] shrink-0">
              <School className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-bold text-[var(--cbt-text-primary)] leading-tight truncate max-w-[140px] sm:max-w-md">
                {exam.namaUjian}
              </h1>
              <div className="text-[10px] sm:text-[11px] text-[var(--cbt-text-muted)] flex items-center space-x-1.5 truncate">
                <span>{session.studentName}</span>
                <span>•</span>
                <span className="font-mono font-semibold text-[var(--cbt-accent-text)]">{session.nisn}</span>
              </div>
            </div>
          </div>

          {/* Center/Right: Timer countdown & Action Buttons */}
          <div className="flex items-center space-x-2 shrink-0">
            {/* Compact Theme Switcher */}
            <ThemeSwitcher compact />

            {/* Server-Synched Countdown Timer */}
            <div
              className={`flex items-center space-x-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl font-mono font-bold border transition-all text-xs sm:text-sm ${
                isLowTimeWarning
                  ? 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)] ring-2 ring-[var(--cbt-rose-border)] animate-pulse'
                  : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-amber-text)] border-[var(--cbt-border-strong)]'
              }`}
              title={isLowTimeWarning ? 'Sisa waktu kurang dari 5 menit' : 'Sisa waktu pengerjaan'}
            >
              <Clock
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                  isLowTimeWarning ? 'text-[var(--cbt-rose-text)]' : 'text-[var(--cbt-amber-text)]'
                }`}
              />
              <span className="tracking-wider">{formatTime(timeLeft)}</span>
              {isLowTimeWarning && (
                <span className="hidden sm:inline-block text-[10px] font-sans font-extrabold uppercase px-1.5 py-0.5 rounded bg-[var(--cbt-bg-card)] border border-[var(--cbt-rose-border)]">
                  &lt; 5 Mnt
                </span>
              )}
            </div>

            {/* Mobile Question Grid Toggle Button */}
            <button
              onClick={() => setIsMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] transition-colors flex items-center gap-1 text-xs font-bold min-h-[38px]"
              title="Daftar Nomor Soal"
            >
              <Grid className="w-4 h-4" />
              <span className="hidden xs:inline">Soal</span>
            </button>

            {/* Fullscreen Button */}
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] transition-colors hidden sm:block"
              title="Layar Penuh (Fullscreen)"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Selesai Ujian Button */}
            <button
              onClick={() => setShowConfirmModal(true)}
              className="flex items-center space-x-1 sm:space-x-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-sm transition-all active:scale-95 min-h-[38px]"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Selesai Ujian</span>
              <span className="sm:hidden">Selesai</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Examination Work Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-2.5 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Left Column: Active Question Container (8 Cols) */}
        <section className="lg:col-span-8 flex flex-col bg-[var(--cbt-bg-card)] rounded-2xl shadow-sm border border-[var(--cbt-border)] overflow-hidden">
          {/* Question Header Bar */}
          <div className="px-4 sm:px-5 py-3 bg-[var(--cbt-bg-shell)] border-b border-[var(--cbt-border)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-1 bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] font-bold text-xs rounded-lg uppercase tracking-wider">
                No. {currentIndex + 1}
              </span>
              <span className="text-[11px] font-medium text-[var(--cbt-text-secondary)] bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] px-2 py-0.5 rounded-md">
                Bobot: {currentQuestion?.bobot || 10}
              </span>
              <span className="text-[10px] sm:text-xs font-semibold text-[var(--cbt-text-body)] bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] px-2 py-0.5 rounded-md uppercase truncate max-w-[120px] sm:max-w-none">
                {currentQuestion?.tipe.replace(/_/g, ' ')}
              </span>
            </div>

            {/* Autosave & Sync Status */}
            <div className="flex items-center space-x-2">
              {pendingQueueCount > 0 ? (
                <button
                  onClick={handleTriggerSync}
                  disabled={isSyncing}
                  className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] text-[10px] sm:text-[11px] font-bold transition-all hover:opacity-90"
                  title="Klik untuk sinkronkan jawaban ke server sekarang"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{pendingQueueCount} di HP (Sinkronkan)</span>
                </button>
              ) : isOnline ? (
                <div className="flex items-center space-x-1.5 text-[10px] sm:text-[11px] text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded-lg font-medium font-mono">
                  <span className="w-2 h-2 rounded-full bg-[var(--cbt-accent)]" />
                  <span>Tersinkron di Server</span>
                </div>
              ) : (
                <div className="flex items-center space-x-1.5 text-[10px] sm:text-[11px] text-[var(--cbt-rose-text)] bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] px-2 py-0.5 rounded-lg font-medium font-mono">
                  <WifiOff className="w-3 h-3 text-[var(--cbt-rose-text)]" />
                  <span>Offline (Tersimpan Lokal)</span>
                </div>
              )}

              {/* Emergency Backup Button */}
              <button
                onClick={handleOpenEmergencyModal}
                className="p-1.5 rounded-lg bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-[10px] font-bold flex items-center space-x-1"
                title="Cadangan Jawaban Darurat untuk Pengawas/Proktor"
              >
                <Download className="w-3 h-3 text-[var(--cbt-accent-text)]" />
                <span className="hidden sm:inline">Backup Darurat</span>
              </button>
            </div>
          </div>

          {/* Question Body Content */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5">
            {currentQuestion ? (
              <>
                {/* Question Text */}
                <div className={`text-[var(--cbt-text-primary)] font-medium whitespace-pre-line ${getFontSizeClass()}`}>
                  {currentQuestion.pertanyaan}
                </div>

                {/* Math / Formula Rendering Box if available */}
                {currentQuestion.rumusMath && (
                  <div className="p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl font-mono text-xs sm:text-sm text-[var(--cbt-text-secondary)] overflow-x-auto">
                    <div className="text-[10px] uppercase font-bold text-[var(--cbt-text-muted)] mb-1">Rumus / Formula:</div>
                    <code className="text-[var(--cbt-accent-text)] font-semibold">{currentQuestion.rumusMath}</code>
                  </div>
                )}

                {/* Media Image if available */}
                {currentQuestion.mediaUrl && currentQuestion.mediaType === 'image' && (
                  <div className="my-3 rounded-xl overflow-hidden border border-[var(--cbt-border-strong)] max-w-md bg-[var(--cbt-bg-subtle)]">
                    <img
                      src={currentQuestion.mediaUrl}
                      alt="Gambar Soal"
                      referrerPolicy="no-referrer"
                      className="w-full object-cover"
                    />
                  </div>
                )}

                <hr className="border-[var(--cbt-border)] my-3 sm:my-4" />

                {/* Question Interactive Options based on Type */}

                {/* 1. Pilihan Ganda (Single Choice) */}
                {currentQuestion.tipe === 'pilihan_ganda' && (
                  <div className="space-y-2.5">
                    {currentQuestion.options?.map(opt => {
                      const isSelected = currentAnswer?.jawaban === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => handleSelectPGOption(opt.id)}
                          className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-all flex items-start space-x-3 min-h-[50px] active:scale-[0.99] ${
                            isSelected
                              ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent)] shadow-xs text-[var(--cbt-text-primary)] font-medium'
                              : 'bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border-[var(--cbt-border)] text-[var(--cbt-text-body)]'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 border transition-all ${
                              isSelected
                                ? 'bg-[var(--cbt-accent)] text-white border-[var(--cbt-accent)] shadow-xs'
                                : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border-strong)]'
                            }`}
                          >
                            {opt.id}
                          </span>
                          <span className={`pt-0.5 sm:pt-1 ${getFontSizeClass()}`}>{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 2. Pilihan Ganda Kompleks (Multi Choice Checkboxes) */}
                {currentQuestion.tipe === 'pilihan_ganda_kompleks' && (
                  <div className="space-y-2.5">
                    <div className="text-xs text-[var(--cbt-text-muted)] italic mb-1">
                      * Pilih satu atau lebih jawaban yang menurut Anda benar.
                    </div>
                    {currentQuestion.options?.map(opt => {
                      const checkedArr: string[] = Array.isArray(currentAnswer?.jawaban) ? currentAnswer.jawaban : [];
                      const isChecked = checkedArr.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          onClick={() => handleTogglePGKompleks(opt.id)}
                          className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-all flex items-start space-x-3 min-h-[50px] active:scale-[0.99] ${
                            isChecked
                              ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent)] shadow-xs text-[var(--cbt-text-primary)] font-medium'
                              : 'bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border-[var(--cbt-border)] text-[var(--cbt-text-body)]'
                          }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0 border transition-all ${
                              isChecked
                                ? 'bg-[var(--cbt-accent)] text-white border-[var(--cbt-accent)] shadow-xs'
                                : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border-strong)]'
                            }`}
                          >
                            {isChecked ? <Check className="w-4 h-4" /> : opt.id}
                          </div>
                          <span className={`pt-0.5 ${getFontSizeClass()}`}>{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 3. Benar / Salah Statement Table */}
                {currentQuestion.tipe === 'benar_salah' && (
                  <div className="space-y-3">
                    <div className="text-xs text-[var(--cbt-text-muted)] italic mb-2">
                      * Tentukan kebenaran (Benar atau Salah) untuk setiap butir pernyataan di bawah ini:
                    </div>
                    <div className="border border-[var(--cbt-border)] rounded-xl overflow-hidden shadow-xs">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-[var(--cbt-bg-shell)] text-[var(--cbt-text-secondary)] font-semibold border-b border-[var(--cbt-border)]">
                          <tr>
                            <th className="p-2.5 sm:p-3 w-8 text-center">No</th>
                            <th className="p-2.5 sm:p-3">Pernyataan</th>
                            <th className="p-2.5 sm:p-3 w-20 sm:w-24 text-center text-[var(--cbt-accent-text)]">BENAR</th>
                            <th className="p-2.5 sm:p-3 w-20 sm:w-24 text-center text-[var(--cbt-rose-text)]">SALAH</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--cbt-border)]">
                          {currentQuestion.trueFalseStatements?.map((stmt, idx) => {
                            const val = currentAnswer?.jawaban?.[stmt.id];
                            return (
                              <tr key={stmt.id} className="hover:bg-[var(--cbt-bg-subtle)] transition-colors">
                                <td className="p-2.5 sm:p-3 text-center font-bold text-[var(--cbt-text-muted)]">{idx + 1}</td>
                                <td className="p-2.5 sm:p-3 text-[var(--cbt-text-primary)]">{stmt.statement}</td>
                                <td className="p-2.5 sm:p-3 text-center">
                                  <input
                                    type="radio"
                                    name={`tf-${stmt.id}`}
                                    checked={val === true}
                                    onChange={() => handleTrueFalseChange(stmt.id, true)}
                                    className="w-5 h-5 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                                  />
                                </td>
                                <td className="p-2.5 sm:p-3 text-center">
                                  <input
                                    type="radio"
                                    name={`tf-${stmt.id}`}
                                    checked={val === false}
                                    onChange={() => handleTrueFalseChange(stmt.id, false)}
                                    className="w-5 h-5 text-rose-600 focus:ring-rose-500 cursor-pointer accent-rose-600"
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 4. Menjodohkan (Matching Premise to Target Match) */}
                {currentQuestion.tipe === 'menjodohkan' && (
                  <div className="space-y-3">
                    <div className="text-xs text-[var(--cbt-text-muted)] italic mb-2">
                      * Pilih pasangan rumus / definisi yang tepat pada setiap premis:
                    </div>
                    <div className="space-y-2.5">
                      {currentQuestion.matchingPairs?.map((pair, idx) => {
                        const allMatchOptions = currentQuestion.matchingPairs?.map(p => p.match) || [];
                        const selectedVal = currentAnswer?.jawaban?.[pair.id] || '';
                        return (
                          <div
                            key={pair.id}
                            className="p-3 sm:p-3.5 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-center"
                          >
                            <div className="sm:col-span-6 font-semibold text-[var(--cbt-text-primary)] text-xs sm:text-sm">
                              {idx + 1}. {pair.premise}
                            </div>
                            <div className="sm:col-span-6">
                              <select
                                value={selectedVal}
                                onChange={e => handleMatchingChange(pair.id, e.target.value)}
                                className="w-full px-3 py-2.5 text-xs sm:text-sm bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-lg focus:border-[var(--cbt-accent)] focus:outline-none"
                              >
                                <option value="">-- Pilih Pasangan Jawaban --</option>
                                {allMatchOptions.map((opt, oIdx) => (
                                  <option key={oIdx} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 5. Isian Singkat */}
                {currentQuestion.tipe === 'isian_singkat' && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[var(--cbt-text-secondary)]">
                      Tuliskan Jawaban Singkat Anda:
                    </label>
                    <input
                      type="text"
                      value={currentAnswer?.jawaban || ''}
                      onChange={e => handleShortAnswerChange(e.target.value)}
                      placeholder="Ketik jawaban di sini..."
                      className="w-full px-4 py-3 border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] rounded-xl text-base font-semibold text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:border-[var(--cbt-accent)] focus:outline-none"
                    />
                  </div>
                )}

                {/* 6. Essay */}
                {currentQuestion.tipe === 'essay' && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[var(--cbt-text-secondary)] flex items-center justify-between">
                      <span>Uraian / Jawaban Essay Lengkap:</span>
                      <span className="text-[11px] text-[var(--cbt-text-muted)] font-mono">
                        {String(currentAnswer?.jawaban || '').length} Karakter
                      </span>
                    </label>
                    <textarea
                      rows={6}
                      value={currentAnswer?.jawaban || ''}
                      onChange={e => handleEssayChange(e.target.value)}
                      placeholder="Tuliskan uraian langkah perhitungan atau penjelasan lengkap Anda di sini..."
                      className="w-full p-3.5 sm:p-4 border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] rounded-xl text-sm text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:border-[var(--cbt-accent)] focus:outline-none leading-relaxed"
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-12 text-[var(--cbt-text-muted)]">Pilih nomor soal dari daftar di sebelah kanan.</div>
            )}
          </div>

          {/* Bottom Navigation Controls Bar */}
          <div className="p-3 sm:p-4 bg-[var(--cbt-bg-shell)] border-t border-[var(--cbt-border)] flex items-center justify-between gap-2">
            {/* Prev Button */}
            <button
              onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
              disabled={currentIndex === 0}
              className={`flex items-center space-x-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-semibold transition-all min-h-[44px] ${
                currentIndex === 0
                  ? 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] cursor-not-allowed border border-[var(--cbt-border)] opacity-60'
                  : 'bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] shadow-xs active:scale-95'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden xs:inline">Sebelumnya</span>
            </button>

            {/* Ragu-ragu Checkbox Toggle */}
            {currentQuestion && (
              <button
                onClick={() => toggleFlagAnswer(sessionId, currentQuestion.id)}
                className={`flex items-center space-x-1.5 px-3 sm:px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all min-h-[44px] ${
                  currentAnswer?.isFlagged
                    ? 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border-[var(--cbt-amber-border)] shadow-xs'
                    : 'bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border-strong)]'
                }`}
              >
                <Bookmark className="w-4 h-4" />
                <span>{currentAnswer?.isFlagged ? 'Ragu ✓' : 'Ragu-ragu'}</span>
              </button>
            )}

            {/* Next Button */}
            <button
              onClick={() => setCurrentIndex(prev => Math.min(sessionQuestions.length - 1, prev + 1))}
              disabled={currentIndex === sessionQuestions.length - 1}
              className={`flex items-center space-x-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-semibold transition-all min-h-[44px] ${
                currentIndex === sessionQuestions.length - 1
                  ? 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] cursor-not-allowed border border-[var(--cbt-border)] opacity-60'
                  : 'bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white shadow-sm active:scale-95'
              }`}
            >
              <span className="hidden xs:inline">Berikutnya</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Right Column: Question Number Palette Grid & Font Controls (Desktop 4 Cols) */}
        <aside className="hidden lg:flex lg:col-span-4 flex-col space-y-4">
          {/* Font Size & Tool Box */}
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl shadow-sm border border-[var(--cbt-border)] flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--cbt-text-secondary)]">Ukuran Teks:</span>
            <div className="flex items-center space-x-1 bg-[var(--cbt-bg-subtle)] p-1 rounded-xl border border-[var(--cbt-border)]">
              <button
                onClick={() => setFontSize('normal')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                  fontSize === 'normal'
                    ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] shadow-xs'
                    : 'text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
                }`}
              >
                A
              </button>
              <button
                onClick={() => setFontSize('large')}
                className={`px-2.5 py-1 rounded-lg font-bold text-sm transition-colors ${
                  fontSize === 'large'
                    ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] shadow-xs'
                    : 'text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
                }`}
              >
                A+
              </button>
              <button
                onClick={() => setFontSize('xlarge')}
                className={`px-2.5 py-1 rounded-lg font-bold text-base transition-colors ${
                  fontSize === 'xlarge'
                    ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] shadow-xs'
                    : 'text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
                }`}
              >
                A++
              </button>
            </div>
          </div>

          {/* Question Palette Card */}
          <div className="bg-[var(--cbt-bg-card)] p-4 sm:p-5 rounded-2xl shadow-sm border border-[var(--cbt-border)] flex-1 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <h2 className="font-bold text-[var(--cbt-text-primary)] text-sm flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                <span className="uppercase tracking-wider">Nomor Soal</span>
              </h2>
              <span className="text-xs font-semibold text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded-full font-mono">
                {answeredCount} / {session.totalQuestions || sessionQuestions.length} Dijawab
              </span>
            </div>

            {/* Grid of Numbers */}
            <div className="grid grid-cols-5 gap-2.5 my-4 overflow-y-auto max-h-[340px] pr-1">
              {sessionQuestions.map((q, idx) => {
                const ans = session.answers[q.id];
                const isCurrent = idx === currentIndex;
                const isAnswered = ans?.isAnswered;
                const isFlagged = ans?.isFlagged;

                let bgClass =
                  'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] border-[var(--cbt-border)]';
                if (isFlagged) {
                  bgClass =
                    'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] font-bold border-[var(--cbt-amber-border)] shadow-xs';
                } else if (isAnswered) {
                  bgClass =
                    'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] font-bold border-[var(--cbt-accent-border)] shadow-xs';
                }

                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`relative h-11 rounded-xl text-xs font-bold border flex flex-col items-center justify-center transition-all ${bgClass} ${
                      isCurrent ? 'ring-2 ring-[var(--cbt-accent)] ring-offset-2 ring-offset-[var(--cbt-bg-card)] scale-105 z-10' : ''
                    }`}
                  >
                    <span>{idx + 1}</span>
                    {ans?.jawaban && typeof ans.jawaban === 'string' && ans.jawaban.length <= 2 && (
                      <span className="text-[9px] opacity-85">{ans.jawaban}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend / Keterangan Warna */}
            <div className="pt-3 border-t border-[var(--cbt-border)] space-y-1.5 text-[11px] text-[var(--cbt-text-secondary)] mt-auto">
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded-md bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)]" />
                <span>Sudah Dijawab ({answeredCount})</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded-md bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)]" />
                <span>Ragu-ragu ({flaggedCount})</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="w-3.5 h-3.5 rounded-md bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)]" />
                <span>Belum Dijawab ({unansweredCount})</span>
              </div>
            </div>
          </div>
        </aside>
      </main>

      {/* MOBILE DRAWER: Question Palette (Bottom Sheet on Smartphones) */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col justify-end lg:hidden animate-in fade-in duration-150">
          <div className="bg-[var(--cbt-bg-card)] border-t border-[var(--cbt-border-strong)] rounded-t-3xl p-5 max-h-[80vh] overflow-y-auto flex flex-col space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <div className="flex items-center space-x-2">
                <FileText className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                <h3 className="font-bold text-[var(--cbt-text-primary)] text-sm">Daftar Nomor Soal</h3>
              </div>

              <button
                onClick={() => setIsMobileDrawerOpen(false)}
                className="p-1.5 rounded-xl bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-text-primary)] border border-[var(--cbt-border)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Font Size selector */}
            <div className="flex items-center justify-between text-xs py-1">
              <span className="text-[var(--cbt-text-secondary)] font-semibold">Ukuran Teks:</span>
              <div className="flex items-center space-x-1 bg-[var(--cbt-bg-subtle)] p-1 rounded-xl border border-[var(--cbt-border)]">
                <button
                  onClick={() => setFontSize('normal')}
                  className={`px-3 py-1 rounded-lg font-bold ${
                    fontSize === 'normal' ? 'bg-[var(--cbt-accent)] text-white' : 'text-[var(--cbt-text-muted)]'
                  }`}
                >
                  A
                </button>
                <button
                  onClick={() => setFontSize('large')}
                  className={`px-3 py-1 rounded-lg font-bold ${
                    fontSize === 'large' ? 'bg-[var(--cbt-accent)] text-white' : 'text-[var(--cbt-text-muted)]'
                  }`}
                >
                  A+
                </button>
                <button
                  onClick={() => setFontSize('xlarge')}
                  className={`px-3 py-1 rounded-lg font-bold ${
                    fontSize === 'xlarge' ? 'bg-[var(--cbt-accent)] text-white' : 'text-[var(--cbt-text-muted)]'
                  }`}
                >
                  A++
                </button>
              </div>
            </div>

            {/* Mobile Grid */}
            <div className="grid grid-cols-5 gap-2.5 py-2">
              {sessionQuestions.map((q, idx) => {
                const ans = session.answers[q.id];
                const isCurrent = idx === currentIndex;
                const isAnswered = ans?.isAnswered;
                const isFlagged = ans?.isFlagged;

                let bgClass = 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border)]';
                if (isFlagged) {
                  bgClass = 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] font-bold border-[var(--cbt-amber-border)]';
                } else if (isAnswered) {
                  bgClass = 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] font-bold border-[var(--cbt-accent-border)]';
                }

                return (
                  <button
                    key={q.id}
                    onClick={() => {
                      setCurrentIndex(idx);
                      setIsMobileDrawerOpen(false);
                    }}
                    className={`h-12 rounded-xl text-xs font-bold border flex flex-col items-center justify-center ${bgClass} ${
                      isCurrent ? 'ring-2 ring-[var(--cbt-accent)] scale-105 z-10' : ''
                    }`}
                  >
                    <span>{idx + 1}</span>
                    {ans?.jawaban && typeof ans.jawaban === 'string' && ans.jawaban.length <= 2 && (
                      <span className="text-[9px] opacity-85">{ans.jawaban}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Mobile Legends */}
            <div className="pt-2 border-t border-[var(--cbt-border)] flex items-center justify-around text-[10px] text-[var(--cbt-text-secondary)]">
              <span className="text-[var(--cbt-accent-text)] font-semibold">● {answeredCount} Dijawab</span>
              <span className="text-[var(--cbt-amber-text)] font-semibold">● {flaggedCount} Ragu</span>
              <span className="text-[var(--cbt-text-muted)] font-semibold">● {unansweredCount} Kosong</span>
            </div>

            <button
              onClick={() => setIsMobileDrawerOpen(false)}
              className="w-full py-3 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white font-bold rounded-xl text-xs"
            >
              Tutup & Lanjutkan Soal No. {currentIndex + 1}
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Modal to Selesai Ujian */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 border border-[var(--cbt-border-strong)] animate-in fade-in zoom-in-95 duration-150 text-[var(--cbt-text-body)]">
            <div className="flex items-center space-x-3 text-[var(--cbt-accent-text)] mb-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-[var(--cbt-accent-text)]" />
              </div>
              <div>
                <h3 className="font-bold text-base sm:text-lg text-[var(--cbt-text-primary)]">Konfirmasi Selesai Ujian</h3>
                <p className="text-xs text-[var(--cbt-text-muted)]">Periksa kembali rekapitulasi pengerjaan Anda</p>
              </div>
            </div>

            {/* Summary Statistics Card */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 p-3.5 sm:p-4 bg-[var(--cbt-bg-subtle)] rounded-xl border border-[var(--cbt-border)] my-4 text-center">
              <div className="p-2 bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] rounded-lg">
                <div className="text-lg sm:text-xl font-bold text-[var(--cbt-accent-text)] font-mono">{answeredCount}</div>
                <div className="text-[10px] font-semibold text-[var(--cbt-accent-text)]">Sudah Dijawab</div>
              </div>
              <div className="p-2 bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] rounded-lg">
                <div className="text-lg sm:text-xl font-bold text-[var(--cbt-amber-text)] font-mono">{flaggedCount}</div>
                <div className="text-[10px] font-semibold text-[var(--cbt-amber-text)]">Ragu-ragu</div>
              </div>
              <div className="p-2 bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] rounded-lg">
                <div className="text-lg sm:text-xl font-bold text-[var(--cbt-rose-text)] font-mono">{unansweredCount}</div>
                <div className="text-[10px] font-semibold text-[var(--cbt-rose-text)]">Belum Dijawab</div>
              </div>
            </div>

            {unansweredCount > 0 && (
              <div className="p-3 bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] rounded-xl flex items-start space-x-2 text-xs text-[var(--cbt-amber-text)] mb-4">
                <AlertCircle className="w-4 h-4 text-[var(--cbt-amber-text)] shrink-0 mt-0.5" />
                <span>
                  Peringatan: Masih terdapat <strong>{unansweredCount} butir soal yang belum Anda jawab</strong>. Anda disarankan memeriksa kembali sebelum mengumpulkan.
                </span>
              </div>
            )}

            {/* Integrity Checkbox */}
            <label className="flex items-start space-x-2.5 p-3 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] text-xs text-[var(--cbt-text-secondary)] cursor-pointer mb-5">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={e => setConfirmChecked(e.target.checked)}
                className="w-4 h-4 text-[var(--cbt-accent)] rounded-md focus:ring-[var(--cbt-accent)] mt-0.5 accent-[var(--cbt-accent)]"
              />
              <span>
                Saya telah memeriksa seluruh jawaban saya dan yakin ingin mengakhiri sesi ujian CBT ini secara final.
              </span>
            </label>

            {/* Modal Buttons */}
            <div className="flex items-center justify-end space-x-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl transition-colors border border-transparent hover:border-[var(--cbt-border-strong)]"
              >
                Batal, Kembali
              </button>
              <button
                disabled={!confirmChecked}
                onClick={handleFinishSubmit}
                className={`px-5 py-2.5 text-xs font-bold rounded-xl shadow-md transition-all ${
                  confirmChecked
                    ? 'bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white cursor-pointer active:scale-95'
                    : 'bg-[var(--cbt-bg-subtle)] cursor-not-allowed text-[var(--cbt-text-muted)] border border-[var(--cbt-border)]'
                }`}
              >
                Ya, Kumpulkan Jawaban
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Answer Backup Modal */}
      {showEmergencyModal && emergencyBackupData && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 border border-[var(--cbt-border-strong)] animate-in fade-in zoom-in-95 duration-150 text-[var(--cbt-text-body)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)] mb-4">
              <div className="flex items-center space-x-3 text-[var(--cbt-accent-text)]">
                <div className="w-10 h-10 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-[var(--cbt-accent-text)]" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">Cadangan Jawaban Darurat Siswa</h3>
                  <p className="text-xs text-[var(--cbt-text-muted)]">Protokol Pemulihan Offline CBT Madrasah</p>
                </div>
              </div>
              <button
                onClick={() => setShowEmergencyModal(false)}
                className="p-1.5 rounded-xl bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-text-primary)] border border-[var(--cbt-border)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--cbt-text-muted)]">Nama Siswa:</span>
                  <span className="font-semibold text-[var(--cbt-text-primary)]">{session.studentName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--cbt-text-muted)]">NISN / ID:</span>
                  <span className="font-mono text-[var(--cbt-accent-text)] font-semibold">{session.nisn}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--cbt-text-muted)]">Total Jawaban Tersimpan:</span>
                  <span className="font-bold text-[var(--cbt-text-primary)]">{answeredCount} dari {session.totalQuestions} Soal</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--cbt-text-muted)]">Status Sinkronisasi:</span>
                  <span className={pendingQueueCount === 0 ? 'text-[var(--cbt-accent-text)] font-semibold' : 'text-[var(--cbt-amber-text)] font-semibold'}>
                    {pendingQueueCount === 0 ? 'Tersinkron Penuh' : `${pendingQueueCount} Jawaban Tersimpan Lokal di HP`}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] rounded-xl text-xs text-[var(--cbt-accent-text)] space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-[var(--cbt-accent-text)]">
                  <Database className="w-4 h-4" />
                  <span>Petunjuk untuk Peserta & Proktor:</span>
                </div>
                <p className="leading-relaxed">
                  Jika jaringan Wi-Fi lab terputus lama atau perangkat HP mengalami kendala baterai, unduh berkas cadangan ini (<strong>.cbt</strong>) atau perlihatkan kepada Pengawas/Proktor untuk diimpor ke Server Utama.
                </p>
              </div>

              {/* QR Code section for instant optical verification */}
              <div className="bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl p-3 flex flex-col items-center justify-center">
                <div className="text-[11px] font-semibold text-[var(--cbt-text-secondary)] mb-2 flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
                  <span>Kode Verifikasi Sesi & Checksum Pengawas</span>
                </div>
                <div className="p-2 bg-white rounded-xl border border-[var(--cbt-border)]">
                  <QRCodeDisplay
                    url={`CBT-MADRASAH:${session.studentId}:${examId}:${answeredCount}:${session.nisn}`}
                    size={130}
                  />
                </div>
                <div className="text-[10px] text-[var(--cbt-text-muted)] mt-2 font-mono truncate max-w-full">
                  HASH: {session.id.substring(0, 24)}...
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2.5 mt-5 pt-3 border-t border-[var(--cbt-border)]">
              <button
                onClick={() => setShowEmergencyModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl transition-colors"
              >
                Tutup
              </button>
              <button
                onClick={handleDownloadBackupFile}
                className="flex items-center space-x-1.5 px-4 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-md transition-all active:scale-95"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Berkas Jawaban (.cbt)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
