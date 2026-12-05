import React, { useState, useEffect, useRef } from 'react';
import { useCBT } from '../context/CBTContext';
import { ExamSession, StudentAnswer, SessionStatus } from '../types';
import { EmergencyCbtImportModal } from './EmergencyCbtImportModal';
import {
  Activity,
  Search,
  Filter,
  RefreshCw,
  Clock,
  UserCheck,
  AlertCircle,
  RotateCcw,
  PlusCircle,
  CheckCircle2,
  XCircle,
  Laptop,
  Eye,
  Send,
  HardDriveUpload,
  ShieldCheck,
  HardDrive,
  ShieldAlert,
  KeyRound,
  Wifi,
  Lock,
  BellRing,
  CheckCheck,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';

export const LiveMonitoring: React.FC = () => {
  const {
    currentUser,
    exams,
    examSessions,
    rooms,
    students,
    unlockStudentDevice,
    resetStudentSession,
    addTimeSession,
    finishExamSession,
    liveViolationAlerts,
    unreadViolationCount,
    markViolationAlertRead,
    markAllViolationAlertsRead,
    dismissViolationAlert,
    clearAllViolationAlerts,
    wsConnected
  } = useCBT();

  const isSuperAdmin = currentUser?.role === 'super_admin';
  const canResetSession = currentUser?.role === 'super_admin' || currentUser?.role === 'admin';

  const [selectedExamId, setSelectedExamId] = useState<string>('all');
  const [selectedRoom, setSelectedRoom] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSessionForView, setSelectedSessionForView] = useState<ExamSession | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    type: 'reset' | 'finish' | 'unlock';
    session: ExamSession;
  } | null>(null);
  const [resetMode, setResetMode] = useState<'keep_progress' | 'full_reset'>('keep_progress');
  const [actionFeedback, setActionFeedback] = useState<{
    message: string;
    tone: 'success' | 'info' | 'warning';
  } | null>(null);
  const [isAutoRefresh, setIsAutoRefresh] = useState<boolean>(true);
  const [isAlertSoundMuted, setIsAlertSoundMuted] = useState<boolean>(false);
  const [alertFilter, setAlertFilter] = useState<'all' | 'terminated'>('all');
  const [showEmergencyImportModal, setShowEmergencyImportModal] = useState<boolean>(false);
  const prevAlertIdsRef = useRef<Set<string>>(new Set(liveViolationAlerts.map(a => a.id)));

  const playViolationAlertSound = () => {
    if (isAlertSoundMuted) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [880, 1046].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.13);
      });
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 600);
    } catch {
      // Abaikan jika browser memblokir autoplay audio
    }
  };

  useEffect(() => {
    if (!canResetSession) return;
    const newlyArrived = liveViolationAlerts.some(
      a => !a.read && !prevAlertIdsRef.current.has(a.id)
    );
    prevAlertIdsRef.current = new Set(liveViolationAlerts.map(a => a.id));
    if (newlyArrived) {
      playViolationAlertSound();
    }
  }, [liveViolationAlerts, canResetSession]);

  const notifyAction = (message: string, tone: 'success' | 'info' | 'warning' = 'success') => {
    setActionFeedback({ message, tone });
  };

  useEffect(() => {
    if (!actionFeedback) return;
    const timer = setTimeout(() => setActionFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [actionFeedback]);

  // Auto-refresh pulse
  const [ticker, setTicker] = useState<number>(0);
  useEffect(() => {
    if (!isAutoRefresh) return;
    const interval = setInterval(() => {
      setTicker(prev => prev + 1);
    }, 3000);
    return () => clearInterval(interval);
  }, [isAutoRefresh]);

  const allSessions = Object.values(examSessions) as ExamSession[];

  const studentById = React.useMemo(
    () => new Map(students.map((st) => [st.id, st])),
    [students]
  );

  const normalizeRoomToken = (val?: string) => (val || '').trim().toLowerCase();

  const findMatchedRoom = (rawRoom?: string) => {
    const clean = normalizeRoomToken(rawRoom);
    if (!clean) return undefined;
    return rooms.find(
      (r) =>
        normalizeRoomToken(r.id) === clean ||
        normalizeRoomToken(r.nomorRuang) === clean ||
        normalizeRoomToken(r.namaRuang) === clean
    );
  };

  const resolveSessionRoom = (session: ExamSession) => {
    const student = studentById.get(session.studentId);
    const bySessionRoom = findMatchedRoom(session.roomName);
    if (bySessionRoom) {
      return {
        room: bySessionRoom,
        rawLabel: session.roomName || bySessionRoom.nomorRuang
      };
    }
    const byStudentRoom = findMatchedRoom(student?.ruangId);
    if (byStudentRoom) {
      return {
        room: byStudentRoom,
        rawLabel: session.roomName || student?.ruangId || byStudentRoom.nomorRuang
      };
    }
    const fallbackRaw = (session.roomName || student?.ruangId || '').trim();
    return {
      room: undefined,
      rawLabel: fallbackRaw || '-'
    };
  };

  const extraSessionRooms = React.useMemo(() => {
    const extras = new Map<string, string>();
    for (const sess of allSessions) {
      const resolved = resolveSessionRoom(sess);
      if (!resolved.room && resolved.rawLabel && resolved.rawLabel !== '-') {
        const key = normalizeRoomToken(resolved.rawLabel);
        if (!extras.has(key)) {
          extras.set(key, resolved.rawLabel);
        }
      }
    }
    return Array.from(extras.entries()).map(([key, label]) => ({ key, label }));
  }, [allSessions, rooms, studentById]);

  // Filtered Sessions
  const filteredSessions = allSessions.filter(s => {
    if (selectedExamId !== 'all' && s.examId !== selectedExamId) return false;
    if (selectedRoom !== 'all') {
      const resolved = resolveSessionRoom(s);
      if (selectedRoom.startsWith('raw:')) {
        const targetRaw = selectedRoom.slice(4);
        if (normalizeRoomToken(resolved.rawLabel) !== targetRaw) return false;
      } else {
        const targetRoom = rooms.find(r => r.id === selectedRoom);
        if (targetRoom) {
          if (resolved.room?.id !== targetRoom.id) {
            const student = studentById.get(s.studentId);
            const targetKeys = new Set(
              [targetRoom.id, targetRoom.nomorRuang, targetRoom.namaRuang]
                .map(normalizeRoomToken)
                .filter(Boolean)
            );
            const sessionKey = normalizeRoomToken(s.roomName);
            const studentKey = normalizeRoomToken(student?.ruangId);
            if (!targetKeys.has(sessionKey) && !targetKeys.has(studentKey)) {
              return false;
            }
          }
        } else if (normalizeRoomToken(s.roomName) !== normalizeRoomToken(selectedRoom)) {
          return false;
        }
      }
    }
    if (selectedStatus !== 'all' && s.status !== selectedStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        s.studentName.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.namaKelas.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Statistics counters
  const activeCount = allSessions.filter(s => s.status === 'sedang_mengerjakan').length;
  const completedCount = allSessions.filter(s => s.status === 'selesai' || s.status === 'waktu_habis').length;
  const terminatedLockCount = allSessions.filter(
    s => s.terminatedByViolation && (s.status === 'selesai' || s.status === 'waktu_habis')
  ).length;
  const totalCount = allSessions.length;

  const formatViolationTypeLabel = (type: string) => {
    switch (type) {
      case 'split_screen':
        return 'Belah Layar';
      case 'tab_switch':
        return 'Pindah Tab / Keluar Browser';
      case 'window_blur':
        return 'Keluar Jendela Ujian';
      case 'fullscreen_exit':
        return 'Keluar Fullscreen';
      case 'copy_paste':
        return 'Copy / Paste';
      case 'devtools_shortcut':
        return 'Shortcut Terlarang';
      default:
        return type.replace(/_/g, ' ');
    }
  };

  const displayedAlerts =
    alertFilter === 'terminated'
      ? liveViolationAlerts.filter(a => a.autoFinished)
      : liveViolationAlerts;

  const formatSeconds = (sec: number) => {
    const safeSec = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
    if (safeSec <= 0) return '00:00';
    const m = Math.floor(safeSec / 60);
    const s = safeSec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getStatusBadge = (status: SessionStatus, terminatedByViolation?: boolean) => {
    if (terminatedByViolation && (status === 'selesai' || status === 'waktu_habis')) {
      return (
        <span
          className="inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]"
          title="Ujian dihentikan otomatis karena pelanggaran keluar browser/belah layar. Membutuhkan reset Super Admin / Operator CBT."
        >
          <ShieldAlert className="w-3 h-3 mr-1 text-[var(--cbt-rose-text)]" />
          Dihentikan (Reset)
        </span>
      );
    }
    switch (status) {
      case 'sedang_mengerjakan':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--cbt-accent)] animate-pulse mr-1.5" />
            Mengerjakan
          </span>
        );
      case 'selesai':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)]">
            <CheckCircle2 className="w-3 h-3 mr-1 text-[var(--cbt-blue-text)]" />
            Selesai
          </span>
        );
      case 'waktu_habis':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">
            <Clock className="w-3 h-3 mr-1 text-[var(--cbt-amber-text)]" />
            Waktu Habis
          </span>
        );
      case 'terputus':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
            <XCircle className="w-3 h-3 mr-1 text-[var(--cbt-rose-text)]" />
            Terputus
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-muted)] border border-[var(--cbt-border-strong)]">
            Belum Mulai
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl shadow-xs border border-[var(--cbt-border)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
              <Activity className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[var(--cbt-text-primary)] tracking-tight">
                Monitoring Ujian Realtime
              </h1>
              <p className="text-xs text-[var(--cbt-text-secondary)]">
                Pantau progres pengerjaan, status koneksi LAN, dan kendalikan sesi siswa secara langsung.
              </p>
            </div>
          </div>
        </div>

        {/* Live Stats Badges & Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[11px] font-bold ${
              wsConnected
                ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                : 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border-[var(--cbt-amber-border)]'
            }`}
            title={wsConnected ? 'Terhubung real-time via WebSocket ke Server LAN' : 'Mode sinkronisasi fallback polling'}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{wsConnected ? 'WebSocket Live' : 'Polling LAN'}</span>
          </div>

          {/* Super Admin Only: Emergency .cbt Backup Import Modal Trigger */}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setShowEmergencyImportModal(true)}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-[var(--cbt-amber-bg)] hover:opacity-90 text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
              title="Khusus Super Admin: Impor berkas CBT darurat (.cbt) yang diunduh dari akun siswa"
            >
              <HardDriveUpload className="w-3.5 h-3.5 text-[var(--cbt-amber-text)]" />
              <span>Impor CBT Darurat (.cbt)</span>
            </button>
          )}

          <div className="px-4 py-2 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-center min-w-[90px]">
            <div className="text-lg font-extrabold text-[var(--cbt-accent-text)] font-mono tabular-nums">{activeCount}</div>
            <div className="text-[10px] font-semibold text-[var(--cbt-text-muted)] uppercase tracking-wide">Aktif</div>
          </div>
          <div className="px-4 py-2 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-center min-w-[90px]">
            <div className="text-lg font-extrabold text-[var(--cbt-blue-text)] font-mono tabular-nums">{completedCount}</div>
            <div className="text-[10px] font-semibold text-[var(--cbt-text-muted)] uppercase tracking-wide">Selesai</div>
          </div>
          {canResetSession && (
            <div
              className={`px-4 py-2 rounded-xl text-center min-w-[95px] border ${
                terminatedLockCount > 0
                  ? 'bg-[var(--cbt-rose-bg)] border-[var(--cbt-rose-border)]'
                  : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)]'
              }`}
              title="Jumlah siswa yang dihentikan otomatis karena pelanggaran dan menunggu reset Super Admin / Operator CBT"
            >
              <div
                className={`text-lg font-extrabold font-mono tabular-nums ${
                  terminatedLockCount > 0 ? 'text-[var(--cbt-rose-text)]' : 'text-[var(--cbt-text-primary)]'
                }`}
              >
                {terminatedLockCount}
              </div>
              <div
                className={`text-[10px] font-semibold uppercase tracking-wide ${
                  terminatedLockCount > 0 ? 'text-[var(--cbt-rose-text)]' : 'text-[var(--cbt-text-muted)]'
                }`}
              >
                Terkunci
              </div>
            </div>
          )}
          <div className="px-4 py-2 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-center min-w-[90px]">
            <div className="text-lg font-extrabold text-[var(--cbt-text-primary)] font-mono tabular-nums">{totalCount}</div>
            <div className="text-[10px] font-semibold text-[var(--cbt-text-muted)] uppercase tracking-wide">Total</div>
          </div>
        </div>
      </div>

      {/* Filter & Controls Bar */}
      <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl shadow-xs border border-[var(--cbt-border)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
        {/* Search */}
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 text-[var(--cbt-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Cari nama siswa / NISN / kelas..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:border-[var(--cbt-accent)] focus:outline-none"
          />
        </div>

        {/* Exam Filter */}
        <div className="lg:col-span-3">
          <select
            value={selectedExamId}
            onChange={e => setSelectedExamId(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
          >
            <option value="all">Semua Ujian Aktif</option>
            {exams.map(e => (
              <option key={e.id} value={e.id}>
                {e.namaUjian}
              </option>
            ))}
          </select>
        </div>

        {/* Room Filter */}
        <div className="lg:col-span-2">
          <select
            value={selectedRoom}
            onChange={e => setSelectedRoom(e.target.value)}
            aria-label="Filter Ruang Ujian"
            className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
          >
            <option value="all">Semua Ruang</option>
            {rooms.map(r => (
              <option key={r.id} value={r.id}>
                {r.nomorRuang} — {r.namaRuang}
              </option>
            ))}
            {extraSessionRooms.map(extra => (
              <option key={`raw:${extra.key}`} value={`raw:${extra.key}`}>
                {extra.label}
              </option>
            ))}
          </select>
        </div>

        {/* Status Filter */}
        <div className="lg:col-span-2">
          <select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
          >
            <option value="all">Semua Status</option>
            <option value="sedang_mengerjakan">Sedang Mengerjakan</option>
            <option value="selesai">Selesai</option>
            <option value="waktu_habis">Waktu Habis</option>
            <option value="terputus">Terputus</option>
          </select>
        </div>

        {/* Auto Refresh Toggle */}
        <div className="lg:col-span-1 flex justify-end">
          <button
            onClick={() => setIsAutoRefresh(!isAutoRefresh)}
            className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1 border transition-all ${
              isAutoRefresh
                ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                : 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border-[var(--cbt-border)]'
            }`}
            title={isAutoRefresh ? 'Auto Refresh Aktif (Tiap 3 detik)' : 'Auto Refresh Nonaktif'}
          >
            <RefreshCw className={`w-4 h-4 ${isAutoRefresh ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Action Feedback Banner */}
      {actionFeedback && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold animate-in fade-in duration-150 ${
            actionFeedback.tone === 'success'
              ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
              : actionFeedback.tone === 'warning'
              ? 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border-[var(--cbt-amber-border)]'
              : 'bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border-[var(--cbt-blue-border)]'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="opacity-75 hover:opacity-100 px-1.5 py-0.5 rounded-lg"
            aria-label="Tutup notifikasi"
          >
            ✕
          </button>
        </div>
      )}

      {/* Live Cheating Notifications Panel (Super Admin & Operator CBT Only) */}
      {canResetSession && (
        <div
          className={`rounded-2xl border shadow-xs overflow-hidden transition-all ${
            unreadViolationCount > 0
              ? 'bg-[var(--cbt-rose-bg)]/45 border-[var(--cbt-rose-border)]'
              : 'bg-[var(--cbt-bg-card)] border-[var(--cbt-border)]'
          }`}
        >
          <div className="px-4 py-3 sm:px-5 border-b border-[var(--cbt-border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--cbt-bg-card)]/90">
            <div className="flex items-center gap-2.5">
              <div
                className={`p-2 rounded-xl border ${
                  liveViolationAlerts.length > 0
                    ? 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                    : 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border-[var(--cbt-border)]'
                }`}
              >
                <BellRing className={`w-4 h-4 ${unreadViolationCount > 0 ? 'animate-bounce' : ''}`} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xs sm:text-sm font-bold text-[var(--cbt-text-primary)]">
                    Notifikasi Kecurangan Siswa (Live)
                  </h2>
                  {unreadViolationCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-600 text-white tabular-nums animate-pulse">
                      {unreadViolationCount} Baru
                    </span>
                  )}
                  {liveViolationAlerts.length > 0 && unreadViolationCount === 0 && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] border border-[var(--cbt-border)] tabular-nums">
                      {liveViolationAlerts.length} Tercatat
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--cbt-text-muted)]">
                  Peringatan real-time khusus Super Admin &amp; Operator CBT saat siswa keluar browser, belah layar, atau melakukan pelanggaran.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {liveViolationAlerts.length > 0 && (
                <div className="inline-flex rounded-xl border border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAlertFilter('all')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      alertFilter === 'all'
                        ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] shadow-xs'
                        : 'text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
                    }`}
                  >
                    Semua ({liveViolationAlerts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertFilter('terminated')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      alertFilter === 'terminated'
                        ? 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] shadow-xs'
                        : 'text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
                    }`}
                  >
                    Dihentikan ({liveViolationAlerts.filter(a => a.autoFinished).length})
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsAlertSoundMuted(prev => !prev)}
                className="p-1.5 rounded-xl border border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-text-primary)] transition-colors"
                title={isAlertSoundMuted ? 'Aktifkan Suara Notifikasi Kecurangan' : 'Bisukan Suara Notifikasi'}
              >
                {isAlertSoundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              {unreadViolationCount > 0 && (
                <button
                  type="button"
                  onClick={markAllViolationAlertsRead}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[11px] font-semibold text-[var(--cbt-text-primary)] transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
                  <span>Tandai Dibaca</span>
                </button>
              )}

              {liveViolationAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllViolationAlerts}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-rose-bg)] hover:text-[var(--cbt-rose-text)] hover:border-[var(--cbt-rose-border)] text-[11px] font-semibold text-[var(--cbt-text-muted)] transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Bersihkan</span>
                </button>
              )}
            </div>
          </div>

          {displayedAlerts.length > 0 ? (
            <div className="p-3 sm:p-4 space-y-2 max-h-64 overflow-y-auto">
              {displayedAlerts.map(alert => {
                const targetSession = examSessions[alert.sessionId];
                return (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                      !alert.read
                        ? 'bg-[var(--cbt-bg-card)] border-[var(--cbt-rose-border)] shadow-xs'
                        : 'bg-[var(--cbt-bg-card)]/70 border-[var(--cbt-border)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-1 shrink-0">
                        <span
                          className={`block w-2.5 h-2.5 rounded-full ${
                            !alert.read
                              ? 'bg-rose-500 animate-ping'
                              : alert.autoFinished
                              ? 'bg-rose-500/70'
                              : 'bg-amber-500/70'
                          }`}
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[var(--cbt-text-primary)]">
                            {alert.studentName}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--cbt-text-muted)]">
                            ({alert.nisn} • {alert.namaKelas})
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
                            {formatViolationTypeLabel(alert.type)}
                          </span>
                          {alert.autoFinished ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white">
                              Ujian Dihentikan • Butuh Reset
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">
                              Pelanggaran #{alert.violationCount}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--cbt-text-secondary)] leading-snug">
                          {alert.message}
                        </p>
                        <div className="text-[10px] font-mono text-[var(--cbt-text-muted)]">
                          Waktu kejadian: {alert.timestamp}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {targetSession && (
                        <button
                          type="button"
                          onClick={() => {
                            markViolationAlertRead(alert.id);
                            setSelectedSessionForView(targetSession);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[11px] font-semibold text-[var(--cbt-text-primary)] transition-colors cursor-pointer"
                          title="Lihat detail log pelanggaran & jawaban siswa"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail</span>
                        </button>
                      )}
                      {targetSession && (
                        <button
                          type="button"
                          onClick={() => {
                            markViolationAlertRead(alert.id);
                            setPendingConfirm({ type: 'reset', session: targetSession });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                          title="Reset sesi agar siswa dapat ujian kembali"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Sesi</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => dismissViolationAlert(alert.id)}
                        className="p-1.5 rounded-lg text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)] transition-colors cursor-pointer"
                        title="Tutup notifikasi ini"
                        aria-label="Tutup notifikasi kecurangan"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-4 py-3 text-xs text-[var(--cbt-text-muted)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--cbt-accent-text)] shrink-0" />
              <span>
                {alertFilter === 'terminated'
                  ? 'Tidak ada notifikasi siswa yang dihentikan otomatis saat ini.'
                  : 'Belum ada notifikasi kecurangan siswa. Setiap upaya keluar browser, pindah tab, atau belah layar akan langsung muncul di sini.'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Participants Live Table */}
      <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-xs border border-[var(--cbt-border)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] font-bold border-b border-[var(--cbt-border)]">
              <tr>
                <th className="p-3.5">No</th>
                <th className="p-3.5">Nama Peserta / NISN</th>
                <th className="p-3.5">Kelas & Ruang</th>
                <th className="p-3.5">IP & Perangkat</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-center">Pelanggaran</th>
                <th className="p-3.5 text-center">Sisa Waktu</th>
                <th className="p-3.5 text-center">Jawaban</th>
                <th className="p-3.5 text-center">Aksi Proktor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cbt-border)]">
              {filteredSessions.length > 0 ? (
                filteredSessions.map((s, idx) => {
                  const totalQ = Number(s.totalQuestions) || 0;
                  const totalA = Number(s.totalAnswered) || 0;
                  const percent = totalQ > 0 ? Math.round((totalA / totalQ) * 100) : 0;
                  const violationsCount = Number(s.violationCount) || (s.violations?.length ?? 0);
                  const isDeviceLocked = s.status === 'sedang_mengerjakan' && Boolean(s.deviceLocked ?? s.deviceLockId);
                  return (
                    <tr key={s.id} className="hover:bg-[var(--cbt-bg-subtle)] transition-colors">
                      <td className="p-3.5 font-bold text-[var(--cbt-text-muted)]">{idx + 1}</td>
                      <td className="p-3.5">
                        <div className="font-bold text-[var(--cbt-text-primary)]">{s.studentName}</div>
                        <div className="text-[11px] text-[var(--cbt-text-muted)] font-mono">NISN: {s.nisn}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-[var(--cbt-text-body)]">{s.namaKelas}</div>
                        <div className="text-[11px] text-[var(--cbt-accent-text)] font-medium">
                          {(() => {
                            const resolved = resolveSessionRoom(s);
                            return resolved.room
                              ? `${resolved.room.nomorRuang} (${resolved.room.namaRuang})`
                              : resolved.rawLabel;
                          })()}
                        </div>
                      </td>
                      <td className="p-3.5 font-mono text-[11px] text-[var(--cbt-text-secondary)]">
                        <div className="flex items-center gap-1.5">
                          <span>{s.ipAddress || '-'}</span>
                          {isDeviceLocked && (
                            <span
                              className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)]"
                              title={`Terkunci di perangkat: ${s.deviceLockId}`}
                            >
                              TERKUNCI
                            </span>
                          )}
                          {s.status === 'sedang_mengerjakan' && !isDeviceLocked && (
                            <span
                              className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]"
                              title="Siap dilanjutkan di perangkat pengganti"
                            >
                              SIAP PINDAH
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--cbt-text-muted)] truncate max-w-[140px]">{s.deviceInfo || 'Browser LAN'}</div>
                      </td>
                      <td className="p-3.5 text-center">{getStatusBadge(s.status, s.terminatedByViolation)}</td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedSessionForView(s)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold font-mono border cursor-pointer transition-colors ${
                            violationsCount >= 3
                              ? 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                              : violationsCount > 0
                              ? 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border-[var(--cbt-amber-border)]'
                              : 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border-[var(--cbt-border)]'
                          }`}
                          title="Klik untuk melihat detail log pelanggaran dan jawaban"
                        >
                          <ShieldAlert className="w-3 h-3" />
                          <span>{violationsCount}x</span>
                        </button>
                      </td>
                      <td className="p-3.5 text-center font-mono font-bold tabular-nums">
                        <span className={s.remainingSeconds < 300 && s.status === 'sedang_mengerjakan' ? 'text-[var(--cbt-rose-text)]' : 'text-[var(--cbt-text-primary)]'}>
                          {s.status === 'sedang_mengerjakan' ? formatSeconds(s.remainingSeconds) : '-'}
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="font-bold text-[var(--cbt-text-primary)] font-mono tabular-nums">
                          {s.totalAnswered} / {s.totalQuestions}
                        </div>
                        <div className="w-16 bg-[var(--cbt-bg-elevated)] h-1.5 rounded-full mx-auto mt-1 overflow-hidden border border-[var(--cbt-border)]">
                          <div
                            className="bg-[var(--cbt-accent)] h-full rounded-full transition-all"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center space-x-1.5">
                          {/* View Answers & Violations */}
                          <button
                            type="button"
                            onClick={() => setSelectedSessionForView(s)}
                            className="p-1.5 rounded-lg text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-accent-text)] transition-colors border border-transparent hover:border-[var(--cbt-border-strong)] cursor-pointer"
                            title="Lihat Log Jawaban & Pelanggaran Siswa"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Switch Device / Buka Kunci Perangkat (Non-destructive) */}
                          {s.status === 'sedang_mengerjakan' && (
                            <button
                              type="button"
                              onClick={() => setPendingConfirm({ type: 'unlock', session: s })}
                              className="p-1.5 rounded-lg text-[var(--cbt-blue-text)] hover:bg-[var(--cbt-blue-bg)] transition-colors border border-transparent hover:border-[var(--cbt-blue-border)] cursor-pointer"
                              title="Pindah Perangkat (Buka Kunci Device tanpa Menghapus Jawaban)"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                          )}

                          {/* Reset Session (Only Super Admin / Operator CBT) */}
                          {canResetSession ? (
                            <button
                              type="button"
                              onClick={() => {
                                setResetMode('keep_progress');
                                setPendingConfirm({ type: 'reset', session: s });
                              }}
                              className={`p-1.5 rounded-lg transition-colors border cursor-pointer ${
                                s.terminatedByViolation
                                  ? 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)] hover:opacity-90'
                                  : 'text-[var(--cbt-amber-text)] hover:bg-[var(--cbt-amber-bg)] border-transparent hover:border-[var(--cbt-amber-border)]'
                              }`}
                              title={
                                s.terminatedByViolation
                                  ? 'Reset Sesi Terkunci agar Siswa Dapat Melanjutkan Tanpa Menghapus Progres (Super Admin / Operator)'
                                  : 'Reset Ulang Sesi Ujian (Tanpa Hapus Progres / Reset Total)'
                              }
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="p-1.5 rounded-lg text-[var(--cbt-text-muted)] opacity-45 cursor-not-allowed border border-transparent"
                              title="Reset sesi hanya dapat dilakukan oleh Super Admin atau Operator CBT"
                            >
                              <Lock className="w-4 h-4" />
                            </button>
                          )}

                          {/* Add 15 Mins Time */}
                          {s.status === 'sedang_mengerjakan' && (
                            <button
                              type="button"
                              onClick={() => {
                                addTimeSession(s.id, 15);
                                notifyAction(`Waktu ujian ${s.studentName} berhasil ditambah +15 menit.`, 'success');
                              }}
                              className="p-1.5 rounded-lg text-[var(--cbt-accent-text)] hover:bg-[var(--cbt-accent-soft)] transition-colors border border-transparent hover:border-[var(--cbt-accent-border)] cursor-pointer"
                              title="Tambah Waktu +15 Menit"
                            >
                              <PlusCircle className="w-4 h-4" />
                            </button>
                          )}

                          {/* Force Finish */}
                          {s.status === 'sedang_mengerjakan' && (
                            <button
                              type="button"
                              onClick={() => setPendingConfirm({ type: 'finish', session: s })}
                              className="p-1.5 rounded-lg text-[var(--cbt-rose-text)] hover:bg-[var(--cbt-rose-bg)] transition-colors border border-transparent hover:border-[var(--cbt-rose-border)] cursor-pointer"
                              title="Paksa Kumpulkan Ujian"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-[var(--cbt-text-muted)]">
                    Tidak ada data peserta ujian yang sesuai dengan kriteria filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Student Answers Modal */}
      {selectedSessionForView && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-[var(--cbt-border-strong)] max-h-[85vh] flex flex-col animate-in fade-in zoom-in-95 duration-150 text-[var(--cbt-text-body)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <div>
                <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">
                  Detail Lembar Jawaban: {selectedSessionForView.studentName}
                </h3>
                <p className="text-xs text-[var(--cbt-text-muted)] font-mono">
                  NISN: {selectedSessionForView.nisn} | Kelas: {selectedSessionForView.namaKelas}
                </p>
              </div>
              <button
                onClick={() => setSelectedSessionForView(null)}
                className="p-2 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              {selectedSessionForView.terminatedByViolation && (
                <div className="p-3.5 bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] rounded-xl text-xs text-[var(--cbt-rose-text)] space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Ujian Dihentikan Otomatis Karena Pelanggaran</span>
                  </div>
                  <p className="leading-relaxed">
                    {selectedSessionForView.terminationReason ||
                      'Siswa keluar dari browser/fullscreen atau membuka belah layar.'}
                  </p>
                  <p className="text-[11px] opacity-90">
                    Siswa terkunci dan tidak dapat melanjutkan ujian sampai di-reset oleh <strong>Super Admin</strong> atau <strong>Operator CBT</strong>.
                  </p>
                </div>
              )}

              {/* Violation Log Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--cbt-text-primary)]">
                  <span className="flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-[var(--cbt-rose-text)]" />
                    <span>Log Pelanggaran Anti-Curang ({selectedSessionForView.violations?.length || 0}x)</span>
                  </span>
                  {selectedSessionForView.deviceLockId && (
                    <span className="text-[10px] font-mono text-[var(--cbt-text-muted)]">
                      Device ID: {selectedSessionForView.deviceLockId.slice(0, 12)}...
                    </span>
                  )}
                </div>

                {(selectedSessionForView.violations || []).length > 0 ? (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {(selectedSessionForView.violations || []).map((v, vIdx) => (
                      <div
                        key={v.id || vIdx}
                        className="p-2.5 bg-[var(--cbt-rose-bg)]/50 border border-[var(--cbt-rose-border)] rounded-xl text-[11px] flex items-start justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-[var(--cbt-rose-text)] uppercase text-[10px]">
                            {v.type.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[var(--cbt-text-primary)]">{v.message}</div>
                        </div>
                        <span className="font-mono text-[10px] text-[var(--cbt-text-muted)] shrink-0">
                          {v.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-[11px] text-[var(--cbt-text-muted)]">
                    Belum ada pelanggaran tercatat untuk peserta ini.
                  </div>
                )}
              </div>

              {/* Saved Answers Section */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--cbt-text-primary)]">
                  Lembar Jawaban Tersimpan di Server ({(Object.values(selectedSessionForView.answers || {}) as StudentAnswer[]).length})
                </div>
                {(Object.values(selectedSessionForView.answers || {}) as StudentAnswer[]).length > 0 ? (
                  (Object.values(selectedSessionForView.answers || {}) as StudentAnswer[]).map((ans, idx) => (
                    <div key={idx} className="p-3.5 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-xs">
                      <div className="flex items-center justify-between font-semibold text-[var(--cbt-text-secondary)] mb-1">
                        <span>Soal #{idx + 1} ({(ans.tipe || 'soal').replace(/_/g, ' ')})</span>
                        <span className={ans.isAnswered ? 'text-[var(--cbt-accent-text)] font-bold' : 'text-[var(--cbt-text-muted)]'}>
                          {ans.isAnswered ? '✓ Terjawab' : '○ Belum Dijawab'}
                        </span>
                      </div>
                      <div className="text-[var(--cbt-text-primary)] font-mono bg-[var(--cbt-bg-card)] p-2.5 rounded-lg border border-[var(--cbt-border-strong)] mt-1">
                        {typeof ans.jawaban === 'object'
                          ? JSON.stringify(ans.jawaban, null, 2)
                          : String(ans.jawaban || '(Kosong)')}
                      </div>
                      <div className="text-[10px] text-[var(--cbt-text-muted)] mt-1 font-mono">
                        Terakhir disimpan: {ans.savedAt || '-'}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center text-xs text-[var(--cbt-text-muted)]">
                    Belum ada jawaban yang tersimpan untuk sesi peserta ini.
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--cbt-border)] flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedSessionForView(null)}
                className="px-4 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl hover:bg-[var(--cbt-bg-elevated)]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Proctor Action Confirmation Modal */}
      {pendingConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-md w-full p-5 sm:p-6 border border-[var(--cbt-border-strong)] animate-in fade-in zoom-in-95 duration-150 text-[var(--cbt-text-body)] space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2.5 rounded-xl border shrink-0 ${
                  pendingConfirm.type === 'unlock'
                    ? 'bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border-[var(--cbt-blue-border)]'
                    : pendingConfirm.type === 'reset'
                    ? 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border-[var(--cbt-amber-border)]'
                    : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                }`}
              >
                {pendingConfirm.type === 'unlock' ? (
                  <KeyRound className="w-5 h-5" />
                ) : pendingConfirm.type === 'reset' ? (
                  <RotateCcw className="w-5 h-5" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">
                  {pendingConfirm.type === 'unlock'
                    ? 'Izinkan Pindah Perangkat (Buka Kunci)'
                    : pendingConfirm.type === 'reset'
                    ? 'Reset Ulang Sesi Ujian Siswa'
                    : 'Konfirmasi Paksa Kumpulkan Ujian'}
                </h3>
                <p className="text-xs text-[var(--cbt-text-secondary)] mt-1 leading-relaxed">
                  {pendingConfirm.type === 'unlock' ? (
                    <>
                      Buka kunci perangkat untuk{' '}
                      <strong className="text-[var(--cbt-text-primary)]">{pendingConfirm.session.studentName}</strong>?
                      Seluruh jawaban dan sisa waktu di server <strong>tetap aman</strong>, sehingga siswa bisa langsung login ulang di HP/PC pengganti dan melanjutkan soal terakhir.
                    </>
                  ) : pendingConfirm.type === 'reset' ? (
                    <>
                      Pilih metode reset sesi ujian untuk{' '}
                      <strong className="text-[var(--cbt-text-primary)]">{pendingConfirm.session.studentName}</strong>:
                    </>
                  ) : (
                    <>
                      Paksa kumpulkan ujian untuk{' '}
                      <strong className="text-[var(--cbt-text-primary)]">{pendingConfirm.session.studentName}</strong>?
                      Status ujian akan langsung diselesaikan dan nilai objektif akan segera dihitung oleh server.
                    </>
                  )}
                </p>
              </div>
            </div>

            {pendingConfirm.type === 'reset' && (
              <div className="space-y-2">
                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    resetMode === 'keep_progress'
                      ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent-border)]'
                      : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)] hover:border-[var(--cbt-border-strong)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="proctorResetMode"
                    value="keep_progress"
                    checked={resetMode === 'keep_progress'}
                    onChange={() => setResetMode('keep_progress')}
                    className="mt-0.5 accent-emerald-600"
                  />
                  <div className="space-y-0.5 text-xs">
                    <div className="font-bold text-[var(--cbt-text-primary)] flex items-center gap-1.5 flex-wrap">
                      <span>Reset Tanpa Hapus Progres</span>
                      <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-[var(--cbt-accent)] text-white">
                        Disarankan
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--cbt-text-secondary)] leading-relaxed">
                      Membuka kunci pelanggaran, status selesai, dan kunci perangkat agar siswa dapat melanjutkan ujian.{' '}
                      <strong>Seluruh jawaban tersimpan &amp; sisa waktu tetap aman.</strong>
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    resetMode === 'full_reset'
                      ? 'bg-[var(--cbt-rose-bg)] border-[var(--cbt-rose-border)]'
                      : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)] hover:border-[var(--cbt-border-strong)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="proctorResetMode"
                    value="full_reset"
                    checked={resetMode === 'full_reset'}
                    onChange={() => setResetMode('full_reset')}
                    className="mt-0.5 accent-rose-600"
                  />
                  <div className="space-y-0.5 text-xs">
                    <div className="font-bold text-[var(--cbt-rose-text)]">
                      Reset Total (Hapus Semua Progres)
                    </div>
                    <p className="text-[11px] text-[var(--cbt-text-secondary)] leading-relaxed">
                      Menghapus seluruh jawaban, urutan soal, dan nilai sementara sehingga siswa mengulang ujian dari awal.
                    </p>
                  </div>
                </label>
              </div>
            )}

            <div className="p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[var(--cbt-text-muted)]">NISN:</span>
                <span className="font-mono font-semibold text-[var(--cbt-text-primary)]">{pendingConfirm.session.nisn}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--cbt-text-muted)]">Kelas / Ruang:</span>
                <span className="font-semibold text-[var(--cbt-text-primary)]">
                  {pendingConfirm.session.namaKelas} (
                  {(() => {
                    const resolved = resolveSessionRoom(pendingConfirm.session);
                    return resolved.room
                      ? `${resolved.room.nomorRuang} — ${resolved.room.namaRuang}`
                      : resolved.rawLabel;
                  })()}
                  )
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--cbt-text-muted)]">Progres Jawaban:</span>
                <span className="font-mono font-bold text-[var(--cbt-accent-text)]">
                  {pendingConfirm.session.totalAnswered} / {pendingConfirm.session.totalQuestions} Soal
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--cbt-border)]">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl border border-[var(--cbt-border)] transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = pendingConfirm.session;
                  const actionType = pendingConfirm.type;
                  const selectedResetMode = resetMode;
                  setPendingConfirm(null);
                  if (actionType === 'unlock') {
                    const res = await unlockStudentDevice(target.id);
                    notifyAction(
                      res.success
                        ? `Kunci perangkat ${target.studentName} dibuka. Siswa dapat melanjutkan di HP/PC lain tanpa kehilangan jawaban.`
                        : res.message,
                      res.success ? 'info' : 'warning'
                    );
                  } else if (actionType === 'reset') {
                    const preserveProgress = selectedResetMode === 'keep_progress';
                    const res = await resetStudentSession(target.id, { preserveProgress });
                    if (res.success) {
                      notifyAction(
                        preserveProgress
                          ? `Sesi ujian ${target.studentName} berhasil di-reset tanpa menghapus progres (${target.totalAnswered}/${target.totalQuestions} jawaban aman). Siswa dapat langsung melanjutkan ujian.`
                          : `Sesi ujian ${target.studentName} berhasil di-reset total. Siswa dapat mengikuti ujian kembali dari awal.`,
                        preserveProgress ? 'success' : 'warning'
                      );
                    }
                  } else {
                    await finishExamSession(target.id, false);
                    notifyAction(`Ujian ${target.studentName} berhasil dipaksa selesai & dinilai di server.`, 'success');
                  }
                }}
                className={`px-4 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition-all cursor-pointer ${
                  pendingConfirm.type === 'unlock'
                    ? 'bg-sky-600 hover:bg-sky-500'
                    : pendingConfirm.type === 'reset'
                    ? resetMode === 'keep_progress'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {pendingConfirm.type === 'unlock'
                  ? 'Ya, Buka Kunci Perangkat'
                  : pendingConfirm.type === 'reset'
                  ? resetMode === 'keep_progress'
                    ? 'Ya, Reset Tanpa Hapus Progres'
                    : 'Ya, Reset Total (Hapus Progres)'
                  : 'Ya, Paksa Kumpulkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin Only: Emergency .cbt Import Modal */}
      {isSuperAdmin && (
        <EmergencyCbtImportModal
          isOpen={showEmergencyImportModal}
          onClose={() => setShowEmergencyImportModal(false)}
          onImportedSuccess={(msg) => notifyAction(msg, 'success')}
        />
      )}
    </div>
  );
};
