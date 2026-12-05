import React, { useState, useMemo } from 'react';
import { useCBT } from '../context/CBTContext';
import { QRCodeDisplay } from './QRCodeDisplay';
import { MobileWifiGuideModal } from './MobileWifiGuideModal';
import { EmergencyCbtImportModal } from './EmergencyCbtImportModal';
import {
  copyTextSafe,
  getHostEnvironmentMode,
  getKindBadgeLabel,
  getOrderedLanInterfaces
} from '../utils/networkUrl';
import {
  Server,
  Database,
  Wifi,
  HardDrive,
  HardDriveUpload,
  Download,
  Upload,
  RotateCcw,
  ShieldCheck,
  Activity,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Cpu,
  Radio,
  FileCode2,
  Clock,
  Smartphone,
  QrCode,
  Copy,
  ExternalLink,
  Check,
  History,
  Search
} from 'lucide-react';

export const ServerLanSettings: React.FC = () => {
  const {
    currentUser,
    madrasah,
    serverInfo,
    wsConnected,
    refreshServerInfo,
    activityLogs,
    emergencyImportAuditLogs,
    refreshEmergencyImportAuditLogs,
    createBackup,
    restoreFromJSON,
    resetToDefaultDatabase,
    showToast
  } = useCBT();

  const isSuperAdmin = currentUser?.role === 'super_admin';

  const [pingLatency, setPingLatency] = useState<number>(2);
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [showMobileModal, setShowMobileModal] = useState<boolean>(false);
  const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);
  const [showEmergencyImportModal, setShowEmergencyImportModal] = useState<boolean>(false);
  const [auditSearch, setAuditSearch] = useState<string>('');
  const [auditFilter, setAuditFilter] = useState<'all' | 'berhasil' | 'gagal'>('all');
  const [isRefreshingAudit, setIsRefreshingAudit] = useState<boolean>(false);
  const [selectedLanIp, setSelectedLanIp] = useState<string>('');

  const lanInterfaces = useMemo(() => getOrderedLanInterfaces(serverInfo), [serverInfo]);
  const hostMode = useMemo(() => getHostEnvironmentMode(), []);
  const activePort = serverInfo?.port || Number(madrasah.serverPort) || 3000;

  const selectedInterface = useMemo(() => {
    if (lanInterfaces.length === 0) return undefined;
    if (selectedLanIp) {
      const exact = lanInterfaces.find((i) => i.address === selectedLanIp);
      if (exact) return exact;
    }
    if (hostMode === 'lan_ip') {
      const currentHost = window.location.hostname;
      const matchedCurrent = lanInterfaces.find((i) => i.address === currentHost);
      if (matchedCurrent) return matchedCurrent;
    }
    return lanInterfaces[0];
  }, [lanInterfaces, selectedLanIp, hostMode]);

  const activeIp = selectedInterface?.address || (hostMode === 'lan_ip' ? window.location.hostname : madrasah.serverIp || '192.168.1.10');
  const serverUrl = selectedInterface?.url || (hostMode === 'lan_ip' ? window.location.origin : `http://${activeIp}:${activePort}`);

  const handleTestPing = async () => {
    setIsPinging(true);
    const start = performance.now();
    try {
      const res = await fetch('/api/health');
      const elapsed = Math.max(1, Math.round(performance.now() - start));
      if (res.ok) {
        setPingLatency(elapsed);
        await refreshServerInfo();
        showToast(`Koneksi LAN Server Aktif! Latensi riil: ${elapsed} ms`, 'success');
      } else {
        showToast(`Server merespons status HTTP ${res.status}`, 'warning');
      }
    } catch {
      showToast('Gagal menghubungi backend server lokal.', 'error');
    } finally {
      setIsPinging(false);
    }
  };

  const handleCopyUrl = async () => {
    const ok = await copyTextSafe(serverUrl);
    if (ok) {
      setCopiedUrl(true);
      showToast('Alamat URL server berhasil disalin!', 'success');
      setTimeout(() => setCopiedUrl(false), 2000);
    } else {
      showToast(`Salin manual URL berikut: ${serverUrl}`, 'warning');
    }
  };

  const handleDownloadBackup = () => {
    const backupItem = createBackup('MANUAL');
    const blob = new Blob([backupItem.dataPayload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupItem.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      const content = event.target?.result as string;
      const success = restoreFromJSON(content);
      if (success) {
        showToast('Database berhasil dipulihkan (Restore)!', 'success');
      } else {
        showToast('Format file backup tidak valid!', 'error');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl shadow-xs border border-[var(--cbt-border)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-2xl">
            <Server className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--cbt-text-primary)] tracking-tight">Server CBT & Jaringan LAN / Wi-Fi</h1>
            <p className="text-xs text-[var(--cbt-text-secondary)]">
              Konfigurasi server lokal, akses HP via Wi-Fi, latensi jaringan, backup/restore, dan log sistem.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowMobileModal(true)}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-all shadow-xs"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Panduan Akses HP</span>
          </button>

          <button
            onClick={handleTestPing}
            disabled={isPinging}
            className="flex items-center space-x-1.5 px-4 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] text-xs font-bold rounded-xl transition-all shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
            <span>Test Latensi LAN</span>
          </button>
        </div>
      </div>

      {/* SPECIAL CARD: AKSI CEPAT AKSES SMARTPHONE / HP VIA WI-FI */}
      <div className="bg-[var(--cbt-bg-card)] border border-[var(--cbt-accent-border)] rounded-3xl p-6 shadow-xs relative overflow-hidden">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
          <div className="space-y-3 flex-1">
            <div className="inline-flex items-center space-x-2 px-3 py-1 bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] rounded-full text-xs font-bold text-[var(--cbt-accent-text)]">
              <Wifi className="w-3.5 h-3.5" />
              <span>AKSES UJIAN VIA PONSEL PESERTA (ANDROID / IPHONE)</span>
            </div>

            <h2 className="text-lg font-bold text-[var(--cbt-text-primary)]">
              Siswa Dapat Mengikuti Ujian Menggunakan Ponsel Pintar (HP)
            </h2>
            <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed max-w-2xl">
              Pastikan <strong>komputer server (Kabel LAN)</strong> dan <strong>HP peserta (Wi-Fi)</strong> terhubung ke <strong>router/subnet yang sama</strong>, matikan Data Seluler di HP, lalu arahkan kamera HP ke QR Code di samping atau buka URL di Google Chrome / Safari.
            </p>

            {hostMode === 'remote_preview' && (
              <div className="p-3 rounded-xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-[11px] text-[var(--cbt-amber-text)] leading-relaxed flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Mode Preview Cloud Terdeteksi:</strong> Agar HP siswa bisa mengakses CBT melalui Kabel LAN + Wi-Fi sekolah secara luring, jalankan aplikasi langsung di komputer server menggunakan <code className="font-mono font-bold">start-server.bat</code> lalu buka dari <code className="font-mono font-bold">http://localhost:{activePort}</code>.
                </div>
              </div>
            )}

            {selectedInterface?.isLinkLocal && (
              <div className="p-3 rounded-xl bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] text-[11px] text-[var(--cbt-rose-text)] leading-relaxed flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>IP Kabel LAN Link-Local ({selectedInterface.address}):</strong> Komputer server belum mendapat IP DHCP dari router. Pastikan kabel LAN terpasang di port LAN router Wi-Fi (atau atur IP statik satu subnet dengan Wi-Fi router).
                </div>
              </div>
            )}

            {lanInterfaces.length > 0 && (
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase tracking-wide text-[var(--cbt-text-muted)]">
                  Pilih Adapter Jaringan Server ({lanInterfaces.length} Terdeteksi — Kabel LAN Diprioritaskan):
                </label>
                <select
                  value={selectedInterface?.address || ''}
                  onChange={(e) => setSelectedLanIp(e.target.value)}
                  className="w-full max-w-lg px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] font-mono focus:border-[var(--cbt-accent)] focus:outline-none"
                >
                  {lanInterfaces.map((iface) => (
                    <option key={`${iface.name}-${iface.address}`} value={iface.address}>
                      {iface.address}:{activePort} — {getKindBadgeLabel(iface.kind)} ({iface.name}){iface.isLinkLocal ? ' [No DHCP]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl px-3.5 py-2 font-mono text-[var(--cbt-accent-text)] font-semibold text-xs">
                <span>{serverUrl}</span>
              </div>

              <button
                onClick={handleCopyUrl}
                className="px-4 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? 'Tersalin' : 'Salin URL'}</span>
              </button>

              <button
                onClick={() => setShowMobileModal(true)}
                className="px-4 py-2 bg-[var(--cbt-accent-soft)] hover:opacity-90 border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Lihat Kode QR &amp; Troubleshoot LAN-WiFi</span>
              </button>
            </div>
          </div>

          <div className="shrink-0 text-center bg-[var(--cbt-bg-subtle)] p-4 rounded-2xl border border-[var(--cbt-border)]">
            <QRCodeDisplay url={serverUrl} size={140} />
            <span className="block text-[10px] text-[var(--cbt-text-muted)] mt-2 font-medium">
              Scan Kamera HP Peserta
            </span>
          </div>
        </div>
      </div>

      {/* Grid: Server Topology & LAN Specs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Node 1: Host Server */}
        <div className="bg-[var(--cbt-bg-card)] p-5 rounded-3xl border border-[var(--cbt-border)] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-[var(--cbt-accent-text)] font-bold text-xs">
              <Cpu className="w-4 h-4" />
              <span>Host Server Utama</span>
            </div>
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--cbt-accent)] animate-pulse" />
          </div>

          <div>
            <div className="text-xs text-[var(--cbt-text-muted)]">IP Host Server (Gateway LAN)</div>
            <div className="font-mono text-base font-extrabold text-[var(--cbt-text-primary)] mt-0.5 tabular-nums">
              {activeIp}:{activePort}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--cbt-border)] text-xs">
            <div>
              <span className="text-[var(--cbt-text-muted)] text-[10px] block">Status Ingress</span>
              <span className="font-bold text-[var(--cbt-accent-text)]">ONLINE (Port {activePort})</span>
            </div>
            <div>
              <span className="text-[var(--cbt-text-muted)] text-[10px] block">Mode Jalankan</span>
              <span className="font-bold text-[var(--cbt-text-primary)] font-mono">
                {serverInfo?.nodeVersion ? `Portable Node ${serverInfo.nodeVersion}` : 'Portable Node.js'}
              </span>
            </div>
          </div>
        </div>

        {/* Node 2: Network Topology */}
        <div className="bg-[var(--cbt-bg-card)] p-5 rounded-3xl border border-[var(--cbt-border)] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-[var(--cbt-blue-text)] font-bold text-xs">
              <Radio className="w-4 h-4" />
              <span>Jaringan Topologi LAN / Wi-Fi</span>
            </div>
            <span className="text-[10px] font-bold bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)] px-2 py-0.5 rounded">
              {wsConnected ? 'WS Terhubung' : 'HTTP Fallback'}
            </span>
          </div>

          <div>
            <div className="text-xs text-[var(--cbt-text-muted)]">Latensi Jaringan Klien</div>
            <div className="font-mono text-base font-extrabold text-[var(--cbt-blue-text)] mt-0.5 tabular-nums">
              ~ {pingLatency} ms (Stabil)
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--cbt-border)] text-xs">
            <div>
              <span className="text-[var(--cbt-text-muted)] text-[10px] block">Protokol</span>
              <span className="font-bold text-[var(--cbt-text-primary)]">HTTP + WebSocket</span>
            </div>
            <div>
              <span className="text-[var(--cbt-text-muted)] text-[10px] block">Klien WS Aktif</span>
              <span className="font-bold text-[var(--cbt-text-body)] font-mono">{serverInfo?.wsClients ?? 0} Perangkat</span>
            </div>
          </div>
        </div>

        {/* Node 3: Database Storage */}
        <div className="bg-[var(--cbt-bg-card)] p-5 rounded-3xl border border-[var(--cbt-border)] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-[var(--cbt-accent-text)] font-bold text-xs">
              <HardDrive className="w-4 h-4" />
              <span>Penyimpanan Basis Data</span>
            </div>
            <span className="text-[10px] font-bold bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded">
              SQLite 3 Server
            </span>
          </div>

          <div>
            <div className="text-xs text-[var(--cbt-text-muted)]">Lokasi Berkas Database Mandiri</div>
            <div className="font-mono text-xs font-extrabold text-[var(--cbt-accent-text)] mt-1 truncate" title={serverInfo?.dbPath || './data/cbt-madrasah.sqlite'}>
              {serverInfo?.dbPath || './data/cbt-madrasah.sqlite'}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--cbt-border)] text-xs">
            <div>
              <span className="text-[var(--cbt-text-muted)] text-[10px] block">Ukuran File DB</span>
              <span className="font-bold text-[var(--cbt-text-primary)] font-mono">
                {serverInfo ? `${(serverInfo.dbSizeBytes / 1024).toFixed(1)} KB` : 'Siap'}
              </span>
            </div>
            <div>
              <span className="text-[var(--cbt-text-muted)] text-[10px] block">Cadangan Offline</span>
              <span className="font-bold text-[var(--cbt-text-primary)]">IndexedDB + Queue</span>
            </div>
          </div>
        </div>
      </div>

      {/* Portable Server Launch Guide */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <FileCode2 className="w-5 h-5 text-[var(--cbt-accent-text)]" />
            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Mode Server Portable (Tanpa Install Database Eksternal)</h2>
          </div>
          <span className="text-[10px] font-bold px-2.5 py-1 rounded bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
            Zero-Install SQLite
          </span>
        </div>
        <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
          Seluruh jawaban, sisa waktu, pelanggaran, dan koreksi nilai tersimpan langsung di komputer server dalam berkas SQLite WAL tanpa perlu menginstall MySQL atau PostgreSQL. Untuk menjalankan langsung di komputer lab Windows/Linux/macOS cukup jalankan skrip portable berikut:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
          <div className="p-3 bg-[var(--cbt-bg-subtle)] rounded-xl border border-[var(--cbt-border)]">
            <div className="text-[10px] text-[var(--cbt-text-muted)] font-sans font-bold uppercase mb-1">Windows (Klik 2x)</div>
            <div className="text-[var(--cbt-accent-text)] font-bold">start-server.bat</div>
          </div>
          <div className="p-3 bg-[var(--cbt-bg-subtle)] rounded-xl border border-[var(--cbt-border)]">
            <div className="text-[10px] text-[var(--cbt-text-muted)] font-sans font-bold uppercase mb-1">Linux / macOS</div>
            <div className="text-[var(--cbt-accent-text)] font-bold">./start-server.sh</div>
          </div>
          <div className="p-3 bg-[var(--cbt-bg-subtle)] rounded-xl border border-[var(--cbt-border)]">
            <div className="text-[10px] text-[var(--cbt-text-muted)] font-sans font-bold uppercase mb-1">Node.js Langsung</div>
            <div className="text-[var(--cbt-accent-text)] font-bold">npm run start:prod</div>
          </div>
        </div>
      </div>

      {/* Backup & Disaster Recovery Card */}
      <div className="bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
          <div>
            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Backup & Pemulihan Basis Data (Disaster Recovery)</h2>
            <p className="text-xs text-[var(--cbt-text-secondary)]">
              Amankan seluruh master data siswa, bank soal, jadwal ujian, dan lembar jawaban peserta ke file cadangan JSON.
            </p>
          </div>
        </div>

        <div className={`grid grid-cols-1 gap-4 ${isSuperAdmin ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'}`}>
          {/* Backup Action */}
          <div className="p-5 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-3 flex flex-col justify-between">
            <div>
              <div className="p-2 w-fit bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-xl mb-2">
                <Download className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-xs text-[var(--cbt-text-primary)]">Download Backup JSON</h3>
              <p className="text-[11px] text-[var(--cbt-text-secondary)] mt-1">
                Ekspor seluruh data sistem CBT saat ini ke dalam format file `.json` untuk disimpan di flashdisk proktor.
              </p>
            </div>

            <button
              onClick={handleDownloadBackup}
              className="w-full py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs transition-all"
            >
              Unduh File Backup
            </button>
          </div>

          {/* Restore Action */}
          <div className="p-5 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-3 flex flex-col justify-between">
            <div>
              <div className="p-2 w-fit bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)] rounded-xl mb-2">
                <Upload className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-xs text-[var(--cbt-text-primary)]">Restore Database</h3>
              <p className="text-[11px] text-[var(--cbt-text-secondary)] mt-1">
                Pulihkan data dari file `.json` yang telah diekspor sebelumnya.
              </p>
            </div>

            <label className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all text-center cursor-pointer block">
              Pilih File Backup
              <input
                type="file"
                accept=".json"
                onChange={handleFileRestore}
                className="hidden"
              />
            </label>
          </div>

          {/* Super Admin Only: Import Student Emergency .cbt */}
          {isSuperAdmin && (
            <div className="p-5 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-amber-border)] space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="p-2 w-fit bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] rounded-xl">
                    <HardDriveUpload className="w-5 h-5" />
                  </div>
                  <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">
                    Super Admin
                  </span>
                </div>
                <h3 className="font-bold text-xs text-[var(--cbt-text-primary)]">Impor CBT Darurat (.cbt)</h3>
                <p className="text-[11px] text-[var(--cbt-text-secondary)] mt-1">
                  Impor berkas jawaban darurat `.cbt` yang diunduh dari akun siswa untuk dipulihkan atau langsung dinilai.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowEmergencyImportModal(true)}
                className="w-full py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
              >
                Impor Berkas .cbt
              </button>
            </div>
          )}

          {/* Reset Action */}
          <div className="p-5 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-3 flex flex-col justify-between">
            <div>
              <div className="p-2 w-fit bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] rounded-xl mb-2">
                <RotateCcw className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-xs text-[var(--cbt-text-primary)]">Reset Data Pabrik</h3>
              <p className="text-[11px] text-[var(--cbt-text-secondary)] mt-1">
                Kembalikan seluruh data sistem CBT ke pengaturan awal bawaan madrasah.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="w-full py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            >
              Reset ke Awal
            </button>
          </div>
        </div>
      </div>

      {/* Super Admin Only: Dedicated Emergency .cbt Import Audit Log */}
      {isSuperAdmin && (
        <div className="bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-amber-border)] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">
                <History className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">
                    Log Audit Impor File CBT Darurat
                  </h2>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">
                    Khusus Super Admin
                  </span>
                </div>
                <p className="text-xs text-[var(--cbt-text-secondary)]">
                  Pemantauan riwayat impor berkas cadangan darurat (.cbt) lengkap dengan timestamp, nama file, validasi skema/checksum, dan status keberhasilan.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Cari file / siswa..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:border-[var(--cbt-accent)] focus:outline-none w-44"
                />
              </div>
              <select
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value as 'all' | 'berhasil' | 'gagal')}
                className="px-2.5 py-1.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
              >
                <option value="all">Semua ({emergencyImportAuditLogs.length})</option>
                <option value="berhasil">Berhasil</option>
                <option value="gagal">Gagal</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  setIsRefreshingAudit(true);
                  await refreshEmergencyImportAuditLogs();
                  setIsRefreshingAudit(false);
                }}
                disabled={isRefreshingAudit}
                className="px-3 py-1.5 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border-strong)] rounded-xl text-xs font-semibold text-[var(--cbt-text-primary)] flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAudit ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <div className="border border-[var(--cbt-border)] rounded-2xl overflow-hidden max-h-80 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] border-b border-[var(--cbt-border)] sticky top-0">
                <tr>
                  <th className="p-3 whitespace-nowrap">Timestamp</th>
                  <th className="p-3">Nama File</th>
                  <th className="p-3">Peserta / Sesi</th>
                  <th className="p-3">Skema &amp; Integritas</th>
                  <th className="p-3 text-center">Status Impor</th>
                  <th className="p-3">Aktor &amp; Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cbt-border)]">
                {emergencyImportAuditLogs
                  .filter((log) => {
                    if (auditFilter !== 'all' && log.status !== auditFilter) return false;
                    if (auditSearch.trim()) {
                      const q = auditSearch.toLowerCase();
                      return (
                        log.fileName.toLowerCase().includes(q) ||
                        log.studentName.toLowerCase().includes(q) ||
                        log.nisn.toLowerCase().includes(q) ||
                        log.message.toLowerCase().includes(q)
                      );
                    }
                    return true;
                  })
                  .map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--cbt-bg-subtle)] transition-colors">
                      <td className="p-3 font-mono text-[11px] text-[var(--cbt-text-muted)] whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="p-3">
                        <div className="font-mono font-bold text-[var(--cbt-text-primary)] break-all max-w-[220px]">
                          {log.fileName}
                        </div>
                        <div className="text-[10px] text-[var(--cbt-text-muted)]">
                          {log.mode === 'finalize_and_grade' ? 'Impor & Hitung Nilai' : 'Pulihkan Sesi'}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-[var(--cbt-text-primary)]">
                          {log.studentName || '-'}
                        </div>
                        <div className="text-[10px] font-mono text-[var(--cbt-text-muted)]">
                          {log.nisn !== '-' ? `NISN ${log.nisn}` : ''} {log.examName !== '-' ? `• ${log.examName}` : ''}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              log.schemaValid
                                ? 'bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border-[var(--cbt-blue-border)]'
                                : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                            }`}
                          >
                            {log.schemaValid ? 'Skema OK' : 'Skema Gagal'}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              log.checksumStatus === 'valid'
                                ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                                : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                            }`}
                          >
                            {log.checksumStatus === 'valid'
                              ? 'Checksum Valid'
                              : log.checksumStatus === 'mismatch'
                              ? 'Checksum Beda'
                              : 'Tanpa Checksum'}
                          </span>
                        </div>
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold border ${
                            log.status === 'berhasil'
                              ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                              : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                          }`}
                        >
                          {log.status === 'berhasil' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          <span>{log.status === 'berhasil' ? 'Berhasil' : 'Gagal'}</span>
                        </span>
                      </td>
                      <td className="p-3 text-[11px] text-[var(--cbt-text-secondary)] max-w-[260px]">
                        <div className="font-semibold text-[var(--cbt-text-primary)]">
                          {log.actorUsername} <span className="font-mono text-[10px] text-[var(--cbt-text-muted)]">({log.ipAddress})</span>
                        </div>
                        <div>{log.message}</div>
                      </td>
                    </tr>
                  ))}
                {emergencyImportAuditLogs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-xs text-[var(--cbt-text-muted)]">
                      Belum ada catatan log audit impor CBT darurat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Activity Logs & Audit Table */}
      <div className="bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Activity className="w-5 h-5 text-[var(--cbt-accent-text)]" />
            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Log Aktivitas & Audit Sistem</h2>
          </div>
          <span className="text-xs text-[var(--cbt-text-muted)]">{(activityLogs || []).length} Entri Tercatat</span>
        </div>

        <div className="border border-[var(--cbt-border)] rounded-2xl overflow-hidden max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] border-b border-[var(--cbt-border)] sticky top-0">
              <tr>
                <th className="p-3">Waktu</th>
                <th className="p-3">Aktor</th>
                <th className="p-3">Aktivitas</th>
                <th className="p-3">Detail</th>
                <th className="p-3">Alamat IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cbt-border)] font-mono">
              {(activityLogs || []).map(log => (
                <tr key={log.id} className="hover:bg-[var(--cbt-bg-subtle)] transition-colors">
                  <td className="p-3 text-[var(--cbt-text-muted)]">{log.timestamp}</td>
                  <td className="p-3 font-bold text-[var(--cbt-text-primary)]">{log.userName}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] rounded text-[10px] border border-[var(--cbt-accent-border)] font-bold">
                      {log.action}
                    </span>
                  </td>
                  <td className="p-3 text-[var(--cbt-text-body)] font-sans">{log.details}</td>
                  <td className="p-3 text-[var(--cbt-text-muted)]">{log.ipAddress}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Wi-Fi Guide Modal */}
      <MobileWifiGuideModal
        isOpen={showMobileModal}
        onClose={() => setShowMobileModal(false)}
      />

      {/* Super Admin Only: Emergency .cbt Import Modal */}
      {isSuperAdmin && (
        <EmergencyCbtImportModal
          isOpen={showEmergencyImportModal}
          onClose={() => setShowEmergencyImportModal(false)}
        />
      )}

      {/* Factory Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-md w-full p-6 border border-[var(--cbt-border-strong)] space-y-4 text-[var(--cbt-text-body)]">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">Konfirmasi Reset Data Pabrik</h3>
                <p className="text-xs text-[var(--cbt-text-secondary)] mt-1 leading-relaxed">
                  Seluruh data siswa, bank soal, jadwal ujian, dan hasil ujian saat ini di SQLite akan dikembalikan ke data bawaan awal madrasah. Lanjutkan?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--cbt-border)]">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl border border-[var(--cbt-border)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  resetToDefaultDatabase();
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Ya, Reset Database
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
