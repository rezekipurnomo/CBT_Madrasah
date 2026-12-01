import React, { useState } from 'react';
import { useCBT } from '../context/CBTContext';
import { UserRole } from '../types';
import { MobileWifiGuideModal } from './MobileWifiGuideModal';
import { ThemeSwitcher } from './ThemeSwitcher';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ShieldCheck,
  Server,
  BookOpen,
  GraduationCap,
  Lock,
  User as UserIcon,
  AlertCircle,
  Clock,
  Wifi,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  School,
  LogIn,
  Smartphone,
  QrCode
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const {
    madrasah,
    sessionConfigs,
    login,
    systemHealth,
    serverInfo
  } = useCBT();

  // Form State
  const [selectedRole, setSelectedRole] = useState<UserRole>('siswa');
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [showMobileGuide, setShowMobileGuide] = useState<boolean>(false);

  // Handle Form Submit
  const handleFormLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    try {
      const res = await login(identifier, password, selectedRole);
      if (!res.success) {
        setErrorMessage(res.message);
      } else {
        if (onLoginSuccess) onLoginSuccess();
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Quick Select from Form preset roles
  const handleSelectRoleOption = (role: UserRole) => {
    setSelectedRole(role);
    setErrorMessage('');
    if (role === 'admin') {
      setIdentifier('operator');
      setPassword('123456');
    } else if (role === 'super_admin') {
      setIdentifier('admin');
      setPassword('123456');
    } else {
      setIdentifier('');
      setPassword('');
    }
  };

  const displayIpPort = serverInfo?.lanIps?.[0]
    ? `${serverInfo.lanIps[0]}:${serverInfo.port}`
    : `${madrasah.serverIp}:${serverInfo?.port || madrasah.serverPort || 3000}`;

  return (
    <div className="min-h-screen bg-[var(--cbt-bg-canvas)] text-[var(--cbt-text-body)] flex flex-col justify-between selection:bg-[var(--cbt-accent)] selection:text-white transition-colors duration-200">
      {/* Top Status Bar */}
      <div className="bg-[var(--cbt-bg-shell)] border-b border-[var(--cbt-border)] px-4 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-2.5">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--cbt-accent)]"></span>
            </span>
            <span className="font-semibold text-[var(--cbt-text-primary)]">Server CBT Madrasah:</span>
            <span className="font-mono text-[var(--cbt-accent-text)] font-bold">{displayIpPort}</span>
            <span className="hidden sm:inline-block text-[var(--cbt-text-muted)]">•</span>
            <span className="hidden sm:inline-block text-[var(--cbt-text-secondary)]">SQLite LAN Server</span>
          </div>

          <div className="flex items-center space-x-2.5 text-[11px] text-[var(--cbt-text-secondary)]">
            <PWAInstallButton compact />
            <ThemeSwitcher compact />

            <button
              type="button"
              onClick={() => setShowMobileGuide(true)}
              className="flex items-center space-x-1.5 text-[var(--cbt-accent-text)] hover:bg-[var(--cbt-accent-soft)] bg-[var(--cbt-bg-card)] border border-[var(--cbt-accent-border)] px-2.5 py-1.5 rounded-lg transition-colors font-semibold shadow-xs"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Akses HP (Wi-Fi)</span>
            </button>

            <div className="flex items-center space-x-1.5 font-mono bg-[var(--cbt-bg-card)] border border-[var(--cbt-border)] px-2.5 py-1.5 rounded-lg">
              <Clock className="w-3.5 h-3.5 text-[var(--cbt-amber-text)]" />
              <span><strong className="text-[var(--cbt-text-primary)]">{systemHealth.serverTime} {madrasah.timezone}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="max-w-3xl w-full">
          {/* Madrasah Branding & Identity */}
          <div className="text-center mb-6 space-y-2">
            <div className="inline-flex items-center justify-center p-3 bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-2xl shadow-sm mb-1">
              <div className="w-12 h-12 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] flex items-center justify-center text-[var(--cbt-accent-text)]">
                <School className="w-7 h-7" />
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--cbt-text-primary)] tracking-tight">
              {madrasah.namaMadrasah}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--cbt-text-secondary)] max-w-xl mx-auto">
              Sistem Ujian Berbasis Komputer & Jaringan Lokal Madrasah (CBT Pro) • NSM: <span className="font-mono font-semibold text-[var(--cbt-text-primary)]">{madrasah.nsm}</span> | NPSN: <span className="font-mono font-semibold text-[var(--cbt-text-primary)]">{madrasah.npsn}</span>
            </p>
          </div>

          {/* FORM LOGIN KREDENSIAL */}
          <div className="bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-3xl shadow-xl overflow-hidden">
            {/* Role Option Bar */}
            <div className="p-4 sm:p-6 bg-[var(--cbt-bg-subtle)] border-b border-[var(--cbt-border)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--cbt-text-primary)] uppercase tracking-wider flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--cbt-amber-text)]" />
                  <span>Langkah 1: Pilih Opsi Peran Login</span>
                </span>
                <span className="text-[11px] text-[var(--cbt-text-muted)]">
                  Pilih akses sesuai tugas Anda
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {/* Super Admin */}
                <button
                  type="button"
                  onClick={() => handleSelectRoleOption('super_admin')}
                  className={`p-3 rounded-2xl border text-left transition-all relative ${
                    selectedRole === 'super_admin'
                      ? 'bg-[var(--cbt-rose-bg)] border-[var(--cbt-rose-border)] ring-1 ring-[var(--cbt-rose-border)] text-[var(--cbt-text-primary)]'
                      : 'bg-[var(--cbt-bg-card)] border-[var(--cbt-border)] text-[var(--cbt-text-secondary)] hover:border-[var(--cbt-border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className={`p-1.5 rounded-lg ${selectedRole === 'super_admin' ? 'bg-rose-500/15 text-[var(--cbt-rose-text)]' : 'bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-muted)]'}`}>
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    {selectedRole === 'super_admin' && (
                      <span className="w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px] font-bold">
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-xs text-[var(--cbt-text-primary)]">Super Admin</div>
                  <div className="text-[10px] text-[var(--cbt-text-muted)] mt-0.5">Proktor Utama Server</div>
                </button>

                {/* Operator / Admin */}
                <button
                  type="button"
                  onClick={() => handleSelectRoleOption('admin')}
                  className={`p-3 rounded-2xl border text-left transition-all relative ${
                    selectedRole === 'admin'
                      ? 'bg-[var(--cbt-blue-bg)] border-[var(--cbt-blue-border)] ring-1 ring-[var(--cbt-blue-border)] text-[var(--cbt-text-primary)]'
                      : 'bg-[var(--cbt-bg-card)] border-[var(--cbt-border)] text-[var(--cbt-text-secondary)] hover:border-[var(--cbt-border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className={`p-1.5 rounded-lg ${selectedRole === 'admin' ? 'bg-sky-500/15 text-[var(--cbt-blue-text)]' : 'bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-muted)]'}`}>
                      <Server className="w-4 h-4" />
                    </div>
                    {selectedRole === 'admin' && (
                      <span className="w-4 h-4 rounded-full bg-sky-600 text-white flex items-center justify-center text-[10px] font-bold">
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-xs text-[var(--cbt-text-primary)]">Operator CBT</div>
                  <div className="text-[10px] text-[var(--cbt-text-muted)] mt-0.5">Data & Jadwal Ujian</div>
                </button>

                {/* Guru Mapel */}
                <button
                  type="button"
                  onClick={() => handleSelectRoleOption('guru')}
                  className={`p-3 rounded-2xl border text-left transition-all relative ${
                    selectedRole === 'guru'
                      ? 'bg-[var(--cbt-amber-bg)] border-[var(--cbt-amber-border)] ring-1 ring-[var(--cbt-amber-border)] text-[var(--cbt-text-primary)]'
                      : 'bg-[var(--cbt-bg-card)] border-[var(--cbt-border)] text-[var(--cbt-text-secondary)] hover:border-[var(--cbt-border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className={`p-1.5 rounded-lg ${selectedRole === 'guru' ? 'bg-amber-500/15 text-[var(--cbt-amber-text)]' : 'bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-muted)]'}`}>
                      <BookOpen className="w-4 h-4" />
                    </div>
                    {selectedRole === 'guru' && (
                      <span className="w-4 h-4 rounded-full bg-amber-600 text-white flex items-center justify-center text-[10px] font-bold">
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-xs text-[var(--cbt-text-primary)]">Guru Mapel</div>
                  <div className="text-[10px] text-[var(--cbt-text-muted)] mt-0.5">Bank Soal & Penilaian</div>
                </button>

                {/* Peserta (Siswa) */}
                <button
                  type="button"
                  onClick={() => handleSelectRoleOption('siswa')}
                  className={`p-3 rounded-2xl border text-left transition-all relative ${
                    selectedRole === 'siswa'
                      ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent-border)] ring-1 ring-[var(--cbt-accent-border)] text-[var(--cbt-text-primary)]'
                      : 'bg-[var(--cbt-bg-card)] border-[var(--cbt-border)] text-[var(--cbt-text-secondary)] hover:border-[var(--cbt-border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className={`p-1.5 rounded-lg ${selectedRole === 'siswa' ? 'bg-emerald-500/15 text-[var(--cbt-accent-text)]' : 'bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-muted)]'}`}>
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    {selectedRole === 'siswa' && (
                      <span className="w-4 h-4 rounded-full bg-[var(--cbt-accent)] text-white flex items-center justify-center text-[10px] font-bold">
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-xs text-[var(--cbt-text-primary)]">Peserta</div>
                  <div className="text-[10px] text-[var(--cbt-text-muted)] mt-0.5">Peserta Ujian CBT</div>
                </button>
              </div>
            </div>

            {/* Login Form Body */}
            <form onSubmit={handleFormLogin} className="p-6 sm:p-8 space-y-5">
              <div>
                <span className="text-xs font-bold text-[var(--cbt-text-primary)] uppercase tracking-wider block">
                  Langkah 2: Masukkan Kredensial Akun
                </span>
              </div>

              {/* Error Banner */}
              {errorMessage && (
                <div className="p-3.5 bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] rounded-2xl flex items-start space-x-3 text-xs text-[var(--cbt-rose-text)] animate-in fade-in duration-100">
                  <AlertCircle className="w-4 h-4 text-[var(--cbt-rose-text)] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Gagal Masuk:</span>
                    <span>{errorMessage}</span>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                {/* Username / Identifier Input */}
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1.5">
                    {selectedRole === 'siswa' ? 'Username / NISN / Nomor Peserta' :
                     selectedRole === 'guru' ? 'Username / NIP / NUPTK / Email' :
                     'Username Administrator / Email'}
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[var(--cbt-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={e => setIdentifier(e.target.value)}
                      placeholder={
                        selectedRole === 'siswa' ? 'Contoh: siswa01 atau 0098765431 atau 02-001-023-9' :
                        selectedRole === 'guru' ? 'Contoh: guru.fauzi atau 198205142008011012' :
                        'Contoh: admin atau operator'
                      }
                      className="w-full pl-10 pr-4 py-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] text-sm focus:outline-none focus:border-[var(--cbt-accent)] transition-colors font-mono"
                    />
                  </div>
                </div>

                {/* Password Input */}
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1.5">
                    {selectedRole === 'siswa' ? 'Password / PIN Peserta' : 'Password Akun'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--cbt-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Masukkan password akun..."
                      className="w-full pl-10 pr-10 py-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] text-sm focus:outline-none focus:border-[var(--cbt-accent)] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] p-2 min-w-[40px] flex items-center justify-center"
                      aria-label="Toggle Password Visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[11px] text-[var(--cbt-text-muted)]">
                    <span>
                      {(selectedRole === 'super_admin' || selectedRole === 'admin') ? (
                        <>Akun bawaan: <code className="text-[var(--cbt-accent-text)] font-mono font-semibold">{selectedRole === 'super_admin' ? 'admin' : 'operator'}</code> · Password: <code className="text-[var(--cbt-accent-text)] font-mono font-semibold">123456</code></>
                      ) : (
                        <>Gunakan kredensial akun dari Data Master Madrasah (password standar: <code className="text-[var(--cbt-accent-text)] font-mono font-semibold">123456</code>)</>
                      )}
                    </span>
                  </div>
                </div>

                {/* Remember Me Checkbox */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <label className="flex items-center space-x-2 text-[var(--cbt-text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={e => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-[var(--cbt-border-strong)] accent-[var(--cbt-accent)] focus:ring-0 cursor-pointer"
                    />
                    <span>Ingat sesi di perangkat ini</span>
                  </label>

                  {selectedRole === 'siswa' && (
                    <span className="text-[11px] text-[var(--cbt-amber-text)] font-medium">
                      Pastikan berada di ruang & sesi ujian Anda
                    </span>
                  )}
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white font-bold text-sm sm:text-base rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 disabled:opacity-50 min-h-[48px]"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>
                      Masuk Sebagai {selectedRole === 'super_admin' ? 'Super Admin' :
                                     selectedRole === 'admin' ? 'Operator CBT' :
                                     selectedRole === 'guru' ? 'Guru Mapel' : 'Peserta Ujian'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Session Overview & Mobile Wifi Guidance Card */}
          <div className="mt-6 p-4 bg-[var(--cbt-bg-card)] border border-[var(--cbt-border)] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--cbt-text-secondary)] shadow-xs">
            <div className="flex items-center space-x-2">
              <Clock className="w-4 h-4 text-[var(--cbt-amber-text)] shrink-0" />
              <div>
                <span className="font-bold text-[var(--cbt-text-primary)]">Jadwal Sesi Ujian Hari Ini (Maks. 4 Sesi):</span>
                <span className="block sm:inline sm:ml-2 text-[var(--cbt-text-secondary)]">
                  {(sessionConfigs || []).map(s => `Sesi ${s.nomorSesi} (${s.jamMulai}-${s.jamSelesai})`).join(' • ') || 'Sesi 1-4 Terjadwal'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowMobileGuide(true)}
              className="flex items-center space-x-1 text-[var(--cbt-accent-text)] hover:underline font-semibold shrink-0"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Panduan HP & Scan QR</span>
            </button>
          </div>
        </div>
      </div>

      {/* Footer Note */}
      <div className="text-center py-4 text-[11px] text-[var(--cbt-text-muted)] border-t border-[var(--cbt-border)] bg-[var(--cbt-bg-shell)]">
        © {new Date().getFullYear()} {madrasah.namaMadrasah}. Hak Cipta Dilindungi. Sistem Ujian Berbasis Komputer & Jaringan Madrasah.
      </div>

      {/* Mobile Wi-Fi Modal */}
      <MobileWifiGuideModal
        isOpen={showMobileGuide}
        onClose={() => setShowMobileGuide(false)}
      />
    </div>
  );
};
