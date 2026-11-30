import React from 'react';
import { useCBT } from '../context/CBTContext';
import { ExamSession } from '../types';
import {
  LayoutDashboard,
  Database,
  BookOpen,
  CalendarCheck,
  Activity,
  Award,
  FileSpreadsheet,
  Server,
  DownloadCloud,
  ShieldCheck,
  ListChecks
} from 'lucide-react';

export type NavView =
  | 'dashboard'
  | 'monitoring'
  | 'question_bank'
  | 'kisi_kisi'
  | 'exams'
  | 'master_data'
  | 'grading'
  | 'print_center'
  | 'server_settings';

interface SidebarProps {
  currentView: NavView;
  onSelectView: (view: NavView) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onSelectView,
  isOpen,
  onClose
}) => {
  const {
    currentUser,
    exams,
    examSessions,
    questionBanks,
    kisiKisiList,
    unreadViolationCount
  } = useCBT();

  if (!currentUser) return null;

  const role = currentUser.role;
  const isSuperAdmin = role === 'super_admin';
  const isAdmin = role === 'admin' || isSuperAdmin;
  const isGuru = role === 'guru' || isAdmin;
  const isSiswa = role === 'siswa';

  const activeExamsCount = exams.filter(e => e.status === 'aktif').length;
  const liveParticipantsCount = (Object.values(examSessions) as ExamSession[]).filter(
    s => s.status === 'sedang_mengerjakan'
  ).length;

  const menuItems = [
    // 1. Dashboard
    {
      id: 'dashboard' as NavView,
      label: 'Dashboard Utama',
      icon: LayoutDashboard,
      roles: ['super_admin', 'admin', 'guru', 'siswa'],
      badge: isSiswa ? `${activeExamsCount} Ujian` : undefined
    },
    // 2. Data Master (Admin / Super Admin)
    {
      id: 'master_data' as NavView,
      label: 'Data Master Madrasah',
      icon: Database,
      roles: ['super_admin', 'admin']
    },
    // 3. Bank Soal (Guru / Admin / Super Admin)
    {
      id: 'question_bank' as NavView,
      label: 'Bank Soal (6 Tipe)',
      icon: BookOpen,
      roles: ['super_admin', 'admin', 'guru'],
      badge: `${questionBanks.length}`
    },
    // 4. Kisi-Kisi Soal Otomatis (Guru / Admin / Super Admin)
    {
      id: 'kisi_kisi' as NavView,
      label: 'Kisi-Kisi Soal',
      icon: ListChecks,
      roles: ['super_admin', 'admin', 'guru'],
      badge: kisiKisiList.length > 0 ? `${kisiKisiList.length}` : undefined
    },
    // 5. Jadwal & Konfigurasi Ujian (Guru / Admin / Super Admin)
    {
      id: 'exams' as NavView,
      label: 'Jadwal & Token Ujian',
      icon: CalendarCheck,
      roles: ['super_admin', 'admin', 'guru'],
      badge: activeExamsCount > 0 ? `${activeExamsCount} Aktif` : undefined,
      badgeColor: 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]'
    },
    // 6. Monitoring Realtime (Proktor / Guru / Admin)
    {
      id: 'monitoring' as NavView,
      label: 'Monitoring Live',
      icon: Activity,
      roles: ['super_admin', 'admin', 'guru'],
      badge:
        isAdmin && unreadViolationCount > 0
          ? `${unreadViolationCount} Pelanggaran`
          : liveParticipantsCount > 0
          ? `${liveParticipantsCount} Aktif`
          : undefined,
      badgeColor:
        isAdmin && unreadViolationCount > 0
          ? 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] animate-pulse'
          : 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]'
    },
    // 6. Penilaian & Analisis Butir Soal (Guru / Admin)
    {
      id: 'grading' as NavView,
      label: 'Penilaian & Analisis',
      icon: Award,
      roles: ['super_admin', 'admin', 'guru']
    },
    // 7. Laporan & Cetak Kartu / Berita Acara (Admin / Guru)
    {
      id: 'print_center' as NavView,
      label: 'Cetak Dokumen & Rekap',
      icon: FileSpreadsheet,
      roles: ['super_admin', 'admin', 'guru']
    },
    // 8. Server LAN & Backup Database (Super Admin & Admin)
    {
      id: 'server_settings' as NavView,
      label: 'Server LAN & Backup',
      icon: Server,
      roles: ['super_admin', 'admin']
    }
  ];

  const filteredMenu = menuItems.filter(item => item.roles.includes(role));

  return (
    <>
      {/* Backdrop for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-xs z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-16 bottom-0 left-0 z-40 w-64 bg-[var(--cbt-bg-shell)] text-[var(--cbt-text-body)] border-r border-[var(--cbt-border)] transition-all duration-200 ease-in-out lg:static lg:h-full lg:translate-x-0 overflow-hidden shrink-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-3.5 flex flex-col h-full">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--cbt-text-muted)] border-b border-[var(--cbt-border)] flex items-center justify-between shrink-0">
            <span>Navigasi Sistem</span>
            <span className="text-[10px] bg-[var(--cbt-bg-card)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded font-mono">
              LAN CBT
            </span>
          </div>

          <nav className="mt-2.5 space-y-1 flex-1">
            {filteredMenu.map(item => {
              const Icon = item.icon;
              const isActive = currentView === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectView(item.id);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all ${
                    isActive
                      ? 'bg-[var(--cbt-bg-card)] border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] font-bold shadow-xs'
                      : 'text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-text-primary)] border border-transparent font-medium'
                  }`}
                >
                  <div className="flex items-center space-x-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[var(--cbt-accent-text)]' : 'text-[var(--cbt-text-muted)]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`ml-2 px-2 py-0.5 text-[10px] font-bold rounded shrink-0 tabular-nums ${
                        item.badgeColor || 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-secondary)] border border-[var(--cbt-border)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Offline / LAN Status Box */}
          <div className="mt-3 p-3 rounded-xl bg-[var(--cbt-bg-card)] border border-[var(--cbt-border)] text-xs shrink-0">
            <div className="flex items-center justify-between text-[var(--cbt-text-primary)] mb-1">
              <span className="font-semibold text-[11px] text-[var(--cbt-accent-text)] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--cbt-accent)]"></span>
                Server LAN Aktif
              </span>
              <span className="text-[10px] text-[var(--cbt-text-muted)] font-mono">100% Offline</span>
            </div>
            <p className="text-[10px] text-[var(--cbt-text-secondary)] leading-relaxed">
              Arsitektur terisolasi lokal. Aman dari kendala koneksi internet.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
};
