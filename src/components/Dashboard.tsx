import React from 'react';
import { useCBT } from '../context/CBTContext';
import { NavView } from '../components/Sidebar';
import { ExamSession } from '../types';
import {
  Users,
  GraduationCap,
  BookOpen,
  CalendarCheck,
  Activity,
  Server,
  TrendingUp,
  Award,
  Clock,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  FileSpreadsheet,
  AlertCircle,
  ListChecks
} from 'lucide-react';

interface DashboardProps {
  onNavigate: (view: NavView) => void;
  onStartExamAsStudent?: (examId: string, token: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate, onStartExamAsStudent }) => {
  const {
    madrasah,
    serverInfo,
    students,
    teachers,
    questionBanks,
    exams,
    examSessions,
    examResults,
    currentUser
  } = useCBT();

  const activeSessions = (Object.values(examSessions) as ExamSession[]).filter(s => s.status === 'sedang_mengerjakan');
  const activeExams = exams.filter(e => e.status === 'aktif');
  const totalSubmissions = examResults.length;
  const activePort = serverInfo?.port || 3000;
  const activeIp = serverInfo?.lanUrls?.[0]?.replace(/^https?:\/\//, '').split(':')[0] || madrasah.serverIp;

  return (
    <div className="space-y-6">
      {/* Madrasah Hero Banner */}
      <div className="bg-[var(--cbt-bg-shell)] border border-[var(--cbt-accent-border)] rounded-2xl p-6 sm:p-8 text-[var(--cbt-text-body)] shadow-xs relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2.5">
            <div className="inline-flex items-center space-x-2 px-3 py-1 bg-[var(--cbt-bg-card)] rounded-full text-xs font-mono text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
              <span>SERVER CBT MADRASAH · LAN {activeIp}:{activePort} (SQLite Server)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cbt-text-primary)]">
              {madrasah.namaMadrasah}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--cbt-text-secondary)] max-w-2xl leading-relaxed">
              Sistem Computer Based Test (CBT) Asesmen Madrasah modern, aman, responsif, dan siap pakai untuk jenjang MI, MTs, dan MA dalam jaringan LAN/WiFi lokal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => onNavigate('monitoring')}
              className="flex items-center space-x-2 px-4 py-2.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 whitespace-nowrap"
            >
              <Activity className="w-4 h-4 text-white" />
              <span>Monitoring Live Siswa</span>
            </button>
            <button
              onClick={() => onNavigate('print_center')}
              className="flex items-center space-x-2 px-4 py-2.5 bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-bold rounded-xl transition-all whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-[var(--cbt-accent-text)]" />
              <span>Cetak Kartu & Dokumen</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div
          onClick={() => onNavigate('master_data')}
          className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl border border-[var(--cbt-border)] hover:border-[var(--cbt-accent-border)] transition-all cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[var(--cbt-text-muted)] font-bold uppercase tracking-[0.15em]">Total Siswa</span>
            <div className="p-2 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-xl">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--cbt-text-primary)] mt-2 font-mono tabular-nums">
            {students.length}
          </div>
          <div className="text-[11px] text-[var(--cbt-text-secondary)] mt-1">
            Terdaftar di rombel kelas
          </div>
        </div>

        {/* Card 2 */}
        <div
          onClick={() => onNavigate('question_bank')}
          className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl border border-[var(--cbt-border)] hover:border-[var(--cbt-accent-border)] transition-all cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[var(--cbt-text-muted)] font-bold uppercase tracking-[0.15em]">Bank Soal</span>
            <div className="p-2 bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)] rounded-xl">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--cbt-text-primary)] mt-2 font-mono tabular-nums">
            {questionBanks.length}
          </div>
          <div className="text-[11px] text-[var(--cbt-text-secondary)] mt-1">
            Mapel PAI & Umum
          </div>
        </div>

        {/* Card 3 */}
        <div
          onClick={() => onNavigate('exams')}
          className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl border border-[var(--cbt-border)] hover:border-[var(--cbt-accent-border)] transition-all cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[var(--cbt-text-muted)] font-bold uppercase tracking-[0.15em]">Jadwal Ujian</span>
            <div className="p-2 bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] rounded-xl">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--cbt-text-primary)] mt-2 font-mono tabular-nums">
            {exams.length}
          </div>
          <div className="text-[11px] text-[var(--cbt-amber-text)] font-medium mt-1">
            {activeExams.length} ujian sedang aktif
          </div>
        </div>

        {/* Card 4 */}
        <div
          onClick={() => onNavigate('monitoring')}
          className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl border border-[var(--cbt-border)] hover:border-[var(--cbt-accent-border)] transition-all cursor-pointer group shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[var(--cbt-text-muted)] font-bold uppercase tracking-[0.15em]">Sesi Aktif</span>
            <div className="p-2 bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] rounded-xl">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--cbt-text-primary)] mt-2 font-mono tabular-nums">
            {activeSessions.length}
          </div>
          <div className="text-[11px] text-[var(--cbt-rose-text)] font-semibold mt-1 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--cbt-rose-text)] animate-ping" />
            Mengerjakan saat ini
          </div>
        </div>
      </div>

      {/* Main Grid: Active Exams & Live Proctors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 Cols: Active Exam Schedules */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl border border-[var(--cbt-border)] shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <div className="flex items-center space-x-2">
                <CalendarCheck className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                <h2 className="text-sm font-bold text-[var(--cbt-text-primary)] uppercase tracking-wider">Jadwal Ujian Aktif Hari Ini</h2>
              </div>
              <button
                onClick={() => onNavigate('exams')}
                className="text-xs font-semibold text-[var(--cbt-accent-text)] hover:underline transition-colors"
              >
                Kelola Jadwal →
              </button>
            </div>

            <div className="space-y-3">
              {activeExams.length > 0 ? (
                activeExams.map(exam => (
                  <div
                    key={exam.id}
                    className="p-4 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl border border-[var(--cbt-border)] transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] text-[10px] font-bold rounded border border-[var(--cbt-accent-border)]">
                          {exam.jenisUjian}
                        </span>
                        <span className="text-xs text-[var(--cbt-text-secondary)] font-mono">
                          Token: <strong className="text-[var(--cbt-text-primary)] font-bold bg-[var(--cbt-bg-card)] px-2 py-0.5 rounded border border-[var(--cbt-border-strong)]">{exam.token}</strong>
                        </span>
                      </div>
                      <h3 className="font-bold text-[var(--cbt-text-primary)] text-sm mt-1.5">{exam.namaUjian}</h3>
                      <div className="text-xs text-[var(--cbt-text-muted)] mt-0.5">
                        Kelas: {exam.targetClassNames.join(', ')} · Durasi: {exam.durasiMenit} Menit
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        onClick={() => onNavigate('monitoring')}
                        className="px-3 py-1.5 bg-[var(--cbt-accent-soft)] hover:bg-[var(--cbt-accent)] hover:text-white text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] text-xs font-bold rounded-lg transition-all"
                      >
                        Pantau Siswa
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-[var(--cbt-text-muted)] text-xs">
                  Tidak ada jadwal ujian yang sedang aktif saat ini.
                </div>
              )}
            </div>
          </div>

          {/* Quick Actions Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              onClick={() => onNavigate('question_bank')}
              className="p-4 bg-[var(--cbt-bg-card)] rounded-xl border border-[var(--cbt-border)] text-left hover:border-[var(--cbt-accent-border)] transition-all shadow-xs group"
            >
              <div className="p-2.5 bg-[var(--cbt-accent-soft)] rounded-lg text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] w-fit">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-[var(--cbt-text-primary)] mt-2">Buat Butir Soal</div>
              <div className="text-[11px] text-[var(--cbt-text-muted)]">6 Tipe soal + Rumus</div>
            </button>

            <button
              onClick={() => onNavigate('kisi_kisi')}
              className="p-4 bg-[var(--cbt-bg-card)] rounded-xl border border-[var(--cbt-border)] text-left hover:border-[var(--cbt-accent-border)] transition-all shadow-xs group"
            >
              <div className="p-2.5 bg-[var(--cbt-amber-bg)] rounded-lg text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] w-fit">
                <ListChecks className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-[var(--cbt-text-primary)] mt-2">Kisi-Kisi Soal</div>
              <div className="text-[11px] text-[var(--cbt-text-muted)]">Auto-generate & PDF</div>
            </button>

            <button
              onClick={() => onNavigate('grading')}
              className="p-4 bg-[var(--cbt-bg-card)] rounded-xl border border-[var(--cbt-border)] text-left hover:border-[var(--cbt-accent-border)] transition-all shadow-xs group"
            >
              <div className="p-2.5 bg-[var(--cbt-blue-bg)] rounded-lg text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)] w-fit">
                <Award className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-[var(--cbt-text-primary)] mt-2">Koreksi & Nilai</div>
              <div className="text-[11px] text-[var(--cbt-text-muted)]">Koreksi essay & KKM</div>
            </button>

            <button
              onClick={() => onNavigate('server_settings')}
              className="p-4 bg-[var(--cbt-bg-card)] rounded-xl border border-[var(--cbt-border)] text-left hover:border-[var(--cbt-accent-border)] transition-all shadow-xs group"
            >
              <div className="p-2.5 bg-[var(--cbt-accent-soft)] rounded-lg text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] w-fit">
                <Server className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-[var(--cbt-text-primary)] mt-2">Backup Data CBT</div>
              <div className="text-[11px] text-[var(--cbt-text-muted)]">Snapshot JSON aman</div>
            </button>
          </div>
        </div>

        {/* Right 4 Cols: LAN Status & Quick Student Session List */}
        <div className="lg:col-span-4 space-y-4">
          {/* Server Info Card */}
          <div className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl border border-[var(--cbt-border)] shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--cbt-border)]">
              <div className="flex items-center space-x-2 font-bold text-[var(--cbt-text-primary)]">
                <Server className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                <span>Status Server LAN</span>
              </div>
              <span className="px-2 py-0.5 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] font-bold rounded text-[10px] uppercase tracking-wider">
                AKTIF
              </span>
            </div>

            <div className="space-y-2 text-[var(--cbt-text-secondary)]">
              <div className="flex justify-between">
                <span className="text-[var(--cbt-text-muted)]">IP Host CBT:</span>
                <span className="font-mono font-bold text-[var(--cbt-text-primary)] tabular-nums">{activeIp}:{activePort}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--cbt-text-muted)]">Jenjang:</span>
                <span className="font-bold text-[var(--cbt-text-primary)]">{madrasah.jenjang}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--cbt-text-muted)]">NSM / NPSN:</span>
                <span className="font-mono text-[var(--cbt-text-primary)] tabular-nums">{madrasah.nsm} / {madrasah.npsn}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--cbt-text-muted)]">Kepala Madrasah:</span>
                <span className="font-semibold text-[var(--cbt-text-primary)]">{madrasah.kepalaMadrasah}</span>
              </div>
            </div>
          </div>

          {/* Realtime Proctoring Quick Feed */}
          <div className="bg-[var(--cbt-bg-card)] p-5 rounded-2xl border border-[var(--cbt-border)] shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--cbt-border)]">
              <div className="flex items-center space-x-2 font-bold text-[var(--cbt-text-primary)] text-xs">
                <Activity className="w-4 h-4 text-[var(--cbt-rose-text)]" />
                <span>Live Feed Peserta Ujian</span>
              </div>
              <button
                onClick={() => onNavigate('monitoring')}
                className="text-[11px] font-semibold text-[var(--cbt-accent-text)] hover:underline"
              >
                Lihat Semua
              </button>
            </div>

            <div className="space-y-2 overflow-y-auto max-h-60">
              {(Object.values(examSessions) as ExamSession[]).slice(0, 5).map(s => (
                <div key={s.id} className="p-2.5 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-xs flex items-center justify-between">
                  <div>
                    <div className="font-bold text-[var(--cbt-text-primary)]">{s.studentName}</div>
                    <div className="text-[10px] text-[var(--cbt-text-muted)]">{s.namaKelas} · {s.roomName}</div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        s.status === 'sedang_mengerjakan'
                          ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                          : 'bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border-[var(--cbt-blue-border)]'
                      }`}
                    >
                      {s.status === 'sedang_mengerjakan' ? 'Aktif' : 'Selesai'}
                    </span>
                    <div className="text-[10px] font-mono text-[var(--cbt-text-muted)] mt-0.5 tabular-nums">
                      {s.totalAnswered}/{s.totalQuestions} Soal
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
