import React, { useState, useEffect, useCallback } from 'react';
import { useCBT } from '../context/CBTContext';
import { UserRole } from '../types';
import { offlineSyncManager } from '../utils/offlineSyncManager';
import { ThemeSwitcher } from './ThemeSwitcher';
import { PWAInstallButton } from './PWAInstallButton';
import { useServiceWorkerStatus } from '../hooks/useOnlineStatus';
import { refreshSwBgSyncStatus } from '../utils/pwaService';
import {
  School,
  Clock,
  Wifi,
  WifiOff,
  Server,
  LogOut,
  ChevronDown,
  Menu,
  X,
  Database,
  RefreshCw
} from 'lucide-react';

interface NavbarProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar, isSidebarOpen }) => {
  const {
    currentUser,
    madrasah,
    serverTime,
    logout,
    systemHealth,
    syncAllOfflineQueues,
    showToast
  } = useCBT();

  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [showNetworkInfo, setShowNetworkInfo] = useState<boolean>(false);
  const [totalPendingCount, setTotalPendingCount] = useState<number>(0);
  const [isSyncingGlobal, setIsSyncingGlobal] = useState<boolean>(false);
  const swStatus = useServiceWorkerStatus();

  // Check pending offline queues across all sessions
  const refreshPendingCount = useCallback(async () => {
    try {
      const [allQueues, pendingSubs] = await Promise.all([
        offlineSyncManager.getAllPendingQueues(),
        offlineSyncManager.getPendingSubmissions()
      ]);
      let count = pendingSubs.length;
      Object.values(allQueues).forEach(items => {
        count += items.length;
      });
      setTotalPendingCount(count);
      void refreshSwBgSyncStatus();
    } catch {
      // Ignored
    }
  }, []);

  // Perform background sync push
  const handleGlobalPush = useCallback(async () => {
    if (isSyncingGlobal) return;
    setIsSyncingGlobal(true);
    try {
      const res = await syncAllOfflineQueues();
      if (res.totalSynced > 0) {
        showToast(`Auto-Sync: Berhasil mengirim ${res.totalSynced} jawaban tersimpan ke server!`, 'success');
      }
      await refreshPendingCount();
    } catch (e) {
      console.warn('Background sync failed:', e);
    } finally {
      setIsSyncingGlobal(false);
    }
  }, [isSyncingGlobal, syncAllOfflineQueues, showToast, refreshPendingCount]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // Immediately push pending offline submissions to the server
      handleGlobalPush();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check
    refreshPendingCount();

    // Periodic check and push every 10 seconds if online
    const interval = setInterval(() => {
      refreshPendingCount();
      if (navigator.onLine) {
        handleGlobalPush();
      }
    }, 10000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [handleGlobalPush, refreshPendingCount]);

  const formattedTime = serverTime.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const formattedDate = serverTime.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'super_admin':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">Super Admin</span>;
      case 'admin':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)]">Operator</span>;
      case 'guru':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">Guru Mapel</span>;
      case 'siswa':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">Peserta</span>;
      default:
        return null;
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-[var(--cbt-bg-shell)] text-[var(--cbt-text-primary)] border-b border-[var(--cbt-border)] shadow-xs transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Left: Brand & Logo */}
          <div className="flex items-center space-x-3">
            {currentUser && (
              <button
                onClick={onToggleSidebar}
                className="p-2 rounded-lg text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)] border border-transparent hover:border-[var(--cbt-border-strong)] focus:outline-none lg:hidden"
                aria-label="Toggle Sidebar"
              >
                {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            )}
            
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--cbt-bg-card)] border border-[var(--cbt-accent-border)] flex items-center justify-center shadow-xs">
                <School className="w-5 h-5 text-[var(--cbt-accent-text)]" />
              </div>
              <div className="hidden sm:block">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tracking-tight text-[var(--cbt-text-primary)] leading-tight whitespace-nowrap">
                    CBT MADRASAH
                  </span>
                </div>
                <p className="text-xs text-[var(--cbt-text-secondary)] truncate max-w-[240px] md:max-w-xs">
                  {madrasah.namaMadrasah}
                </p>
              </div>
            </div>
          </div>

          {/* Center: Server Info, Network Status & Time */}
          <div className="hidden md:flex items-center space-x-3 bg-[var(--cbt-bg-card)] px-3.5 py-1.5 rounded-xl border border-[var(--cbt-border)] shadow-xs text-xs">
            <div className="flex items-center space-x-1.5 text-[var(--cbt-text-secondary)]">
              <Server className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
              <span className="font-mono font-medium text-[var(--cbt-text-body)] tabular-nums">{systemHealth.serverIp}:{systemHealth.serverPort}</span>
            </div>
            
            <div className="h-3 w-px bg-[var(--cbt-border-strong)]" />
            
            {/* Subtle Network & IndexedDB Status Indicator */}
            <div className="relative">
              <button
                onClick={() => setShowNetworkInfo(!showNetworkInfo)}
                className={`flex items-center space-x-1.5 px-2 py-0.5 rounded-md border transition-all ${
                  isOnline
                    ? totalPendingCount > 0
                      ? 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border-[var(--cbt-amber-border)]'
                      : 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                    : 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border-[var(--cbt-amber-border)] animate-pulse'
                }`}
                title="Status Jaringan & Sinkronisasi IndexedDB"
              >
                {isSyncingGlobal ? (
                  <>
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span className="font-medium text-[11px]">Sinkronisasi...</span>
                  </>
                ) : isOnline ? (
                  totalPendingCount > 0 ? (
                    <>
                      <Wifi className="w-3 h-3" />
                      <span className="font-medium text-[11px]">
                        {totalPendingCount} Tertunda (Auto-Sync)
                      </span>
                    </>
                  ) : (
                    <>
                      <Wifi className="w-3 h-3" />
                      <span className="font-medium text-[11px]">LAN Online</span>
                    </>
                  )
                ) : (
                  <>
                    <WifiOff className="w-3 h-3" />
                    <span className="font-semibold text-[11px]">
                      Offline {totalPendingCount > 0 ? `(${totalPendingCount} di Cache)` : '(IndexedDB)'}
                    </span>
                  </>
                )}
              </button>

              {showNetworkInfo && (
                <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-80 bg-[var(--cbt-bg-card)] rounded-xl shadow-xl border border-[var(--cbt-border-strong)] p-3.5 z-50 text-[var(--cbt-text-body)]">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--cbt-border)] mb-2.5">
                    <div className="flex items-center space-x-1.5 font-bold text-xs text-[var(--cbt-text-primary)]">
                      <Database className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
                      <span>Status Sinkronisasi & Jaringan</span>
                    </div>
                    <button
                      onClick={() => setShowNetworkInfo(false)}
                      className="text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] text-xs"
                    >
                      ✕
                    </button>
                  </div>
                  
                  <div className="space-y-2 text-[11px] leading-relaxed">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--cbt-text-muted)]">Koneksi Server:</span>
                      <span className={`font-semibold ${isOnline ? 'text-[var(--cbt-accent-text)]' : 'text-[var(--cbt-amber-text)]'}`}>
                        {isOnline ? 'Terhubung (LAN Online)' : 'Terputus (Mode Offline)'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--cbt-text-muted)]">Service Worker (Luring):</span>
                      <span className={`font-semibold ${swStatus.swReady ? 'text-[var(--cbt-accent-text)]' : 'text-[var(--cbt-text-secondary)]'}`}>
                        {swStatus.swReady ? 'Aktif (Cache Siap)' : swStatus.supported ? 'Siap di Mode Produksi' : 'Tidak Didukung'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--cbt-text-muted)]">Background Sync Queue:</span>
                      <span className="text-[var(--cbt-accent-text)] font-mono font-semibold">
                        {swStatus.bgSyncSupported ? 'SW Sync + IndexedDB' : 'IndexedDB Auto-Retry'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--cbt-text-muted)]">Antrean Tertunda:</span>
                      <span className={`font-mono font-bold tabular-nums ${Math.max(totalPendingCount, swStatus.swQueuedRequestsCount) > 0 ? 'text-[var(--cbt-amber-text)]' : 'text-[var(--cbt-accent-text)]'}`}>
                        {Math.max(totalPendingCount, swStatus.swQueuedRequestsCount)} Paket Sync
                      </span>
                    </div>
                    
                    <div className="p-2 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-lg text-[10px] text-[var(--cbt-text-secondary)] leading-normal">
                      {isOnline
                        ? 'Sistem terhubung ke server utama. Antrean Service Worker Background Sync dan IndexedDB otomatis mengirim jawaban tertunda ke server.'
                        : 'Jaringan Wi-Fi lab sedang tidak stabil. Jawaban tetap masuk antrean Service Worker & IndexedDB dan dikirim otomatis saat koneksi pulih.'}
                    </div>

                    {isOnline && Math.max(totalPendingCount, swStatus.swQueuedRequestsCount) > 0 && (
                      <button
                        onClick={handleGlobalPush}
                        disabled={isSyncingGlobal || swStatus.isBgSyncing}
                        className="w-full flex items-center justify-center space-x-1.5 py-1.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white rounded-lg font-bold text-[11px] transition-all"
                      >
                        <RefreshCw className={`w-3 h-3 ${isSyncingGlobal || swStatus.isBgSyncing ? 'animate-spin' : ''}`} />
                        <span>Kirim {Math.max(totalPendingCount, swStatus.swQueuedRequestsCount)} Paket Sekarang</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="h-3 w-px bg-[var(--cbt-border-strong)]" />

            <div className="flex items-center space-x-1.5 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[var(--cbt-amber-text)]" />
              <span className="font-bold text-[var(--cbt-text-primary)]">{formattedTime}</span>
              <span className="text-[10px] text-[var(--cbt-text-muted)]">WIB</span>
            </div>
          </div>

          {/* Right: Theme Switcher, PWA Install, Mobile Network & User Profile */}
          <div className="flex items-center space-x-2">
            {/* In-App PWA Install Button */}
            <PWAInstallButton compact />

            {/* Theme Picker */}
            <ThemeSwitcher />

            {/* Mobile Network Indicator */}
            <div className="md:hidden">
              <button
                onClick={() => setShowNetworkInfo(!showNetworkInfo)}
                className={`p-1.5 rounded-lg border transition-all ${
                  isOnline
                    ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                    : 'bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border-[var(--cbt-amber-border)]'
                }`}
                title={isOnline ? 'Online (LAN)' : 'Offline (IndexedDB)'}
              >
                {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5 animate-pulse" />}
              </button>
            </div>

            {/* Profile Menu */}
            {currentUser && (
              <div className="relative">
                <button
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center space-x-2 p-1.5 rounded-xl hover:bg-[var(--cbt-bg-elevated)] border border-transparent hover:border-[var(--cbt-border-strong)] transition-colors"
                >
                  <div className="w-8 h-8 rounded-full bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] flex items-center justify-center font-bold text-xs border border-[var(--cbt-accent-border)]">
                    {currentUser.name.charAt(0)}
                  </div>
                  <div className="hidden lg:block text-left">
                    <div className="text-xs font-bold leading-tight truncate max-w-[120px] text-[var(--cbt-text-primary)]">
                      {currentUser.name}
                    </div>
                    <div className="text-[10px] text-[var(--cbt-text-muted)] capitalize">
                      {currentUser.role.replace('_', ' ')}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] hidden sm:block" />
                </button>

                {profileDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-[var(--cbt-bg-card)] rounded-xl shadow-xl border border-[var(--cbt-border-strong)] py-2 z-50 text-[var(--cbt-text-body)]">
                    <div className="px-4 py-2.5 border-b border-[var(--cbt-border)]">
                      <div className="font-bold text-sm text-[var(--cbt-text-primary)] truncate">{currentUser.name}</div>
                      <div className="text-xs text-[var(--cbt-text-muted)]">@{currentUser.username}</div>
                      <div className="mt-1.5">{getRoleBadge(currentUser.role)}</div>
                    </div>
                    <div className="px-4 py-2 text-[11px] text-[var(--cbt-text-muted)] border-b border-[var(--cbt-border)] space-y-1">
                      <div>IP Akses: <span className="font-mono font-semibold text-[var(--cbt-text-body)]">{systemHealth.serverIp}</span></div>
                      <div>Status Server: <span className="font-semibold text-[var(--cbt-accent-text)]">Online (LAN)</span></div>
                    </div>
                    <button
                      onClick={() => { logout(); setProfileDropdownOpen(false); }}
                      className="w-full px-4 py-2.5 text-left text-xs text-[var(--cbt-rose-text)] hover:bg-[var(--cbt-rose-bg)] font-semibold flex items-center space-x-2 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
