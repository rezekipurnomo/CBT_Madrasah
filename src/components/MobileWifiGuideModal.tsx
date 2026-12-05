import React, { useState, useEffect, useMemo } from 'react';
import { useCBT } from '../context/CBTContext';
import { QRCodeDisplay } from './QRCodeDisplay';
import {
  copyTextSafe,
  getHostEnvironmentMode,
  getKindBadgeLabel,
  getOrderedLanInterfaces
} from '../utils/networkUrl';
import {
  Smartphone,
  Wifi,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Copy,
  X,
  Signal,
  Check
} from 'lucide-react';

interface MobileWifiGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileWifiGuideModal: React.FC<MobileWifiGuideModalProps> = ({
  isOpen,
  onClose
}) => {
  const { madrasah, serverInfo, showToast } = useCBT();
  const [copied, setCopied] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [activeTab, setActiveTab] = useState<'qr' | 'guide' | 'troubleshoot'>('qr');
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
      const matchedCurrent = lanInterfaces.find((i) => i.address === window.location.hostname);
      if (matchedCurrent) return matchedCurrent;
    }
    return lanInterfaces[0];
  }, [lanInterfaces, selectedLanIp, hostMode]);

  const fallbackIp = hostMode === 'lan_ip' ? window.location.hostname : madrasah.serverIp || '192.168.1.10';
  const serverUrl = selectedInterface?.url || (hostMode === 'lan_ip' ? window.location.origin : `http://${fallbackIp}:${activePort}`);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOpen) return null;

  const handleCopyUrl = async () => {
    const ok = await copyTextSafe(serverUrl);
    if (ok) {
      setCopied(true);
      showToast('Tautan server berhasil disalin ke clipboard!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      showToast(`Salin manual URL berikut: ${serverUrl}`, 'warning');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[var(--cbt-text-body)]">
        {/* Modal Header */}
        <div className="p-5 bg-[var(--cbt-bg-shell)] border-b border-[var(--cbt-border)] flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] rounded-2xl text-[var(--cbt-accent-text)]">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--cbt-text-primary)] flex items-center gap-2">
                <span>Panduan Akses HP (Smartphone) via Wi-Fi</span>
              </h2>
              <p className="text-xs text-[var(--cbt-text-secondary)]">
                Petunjuk menghubungkan ponsel peserta ke server CBT dalam 1 jaringan Wi-Fi lokal
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] px-5 pt-3 gap-2">
          <button
            onClick={() => setActiveTab('qr')}
            className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === 'qr'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>QR Code Akses HP</span>
          </button>

          <button
            onClick={() => setActiveTab('guide')}
            className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === 'guide'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Syarat & Langkah (4 Langkah)</span>
          </button>

          <button
            onClick={() => setActiveTab('troubleshoot')}
            className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === 'troubleshoot'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Solusi Kendala (Troubleshoot)</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* TAB 1: QR CODE */}
          {activeTab === 'qr' && (
            <div className="space-y-6">
              <div className="bg-[var(--cbt-bg-subtle)] p-5 rounded-2xl border border-[var(--cbt-border)] flex flex-col sm:flex-row items-center gap-6">
                <div className="shrink-0 text-center">
                  <QRCodeDisplay url={serverUrl} size={180} />
                  <span className="block text-[11px] text-[var(--cbt-text-muted)] mt-2">
                    Arahkan Kamera HP / Google Lens
                  </span>
                </div>

                <div className="space-y-3 w-full">
                  <div className="flex items-center space-x-2 text-[var(--cbt-accent-text)] font-bold text-sm">
                    <Wifi className="w-4 h-4" />
                    <span>Scan untuk Membuka CBT di HP</span>
                  </div>

                  <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                    Peserta cukup menghubungkan HP ke Wi-Fi yang satu jaringan dengan Kabel LAN server, lalu scan kode QR di samping atau ketik URL berikut di Chrome/Safari HP.
                  </p>

                  {hostMode === 'remote_preview' && (
                    <div className="p-2.5 rounded-xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-[11px] text-[var(--cbt-amber-text)]">
                      <strong>Catatan:</strong> URL ini berasal dari lingkungan cloud/non-lokal. Untuk ujian lewat Kabel LAN + Wi-Fi sekolah, jalankan <code className="font-mono font-bold">start-server.bat</code> di PC server terlebih dahulu.
                    </div>
                  )}

                  {selectedInterface?.isLinkLocal && (
                    <div className="p-2.5 rounded-xl bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] text-[11px] text-[var(--cbt-rose-text)]">
                      <strong>IP Link-Local ({selectedInterface.address}):</strong> Kabel LAN server belum mendapat IP DHCP dari router. Hubungkan ke port LAN router Wi-Fi atau atur IP statik.
                    </div>
                  )}

                  {lanInterfaces.length > 1 && (
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--cbt-text-muted)] uppercase">
                        Pilih Adapter IP Server:
                      </span>
                      <select
                        value={selectedInterface?.address || ''}
                        onChange={(e) => setSelectedLanIp(e.target.value)}
                        className="w-full bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-xl px-2.5 py-1.5 font-mono text-[11px] text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
                      >
                        {lanInterfaces.map((iface) => (
                          <option key={`${iface.name}-${iface.address}`} value={iface.address}>
                            {iface.address}:{activePort} ({getKindBadgeLabel(iface.kind)} - {iface.name})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-[var(--cbt-text-muted)] uppercase">
                      Alamat URL Akses Jaringan Lokal:
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-xl px-3 py-2 font-mono text-[var(--cbt-accent-text)] font-semibold text-xs truncate">
                        {serverUrl}
                      </div>
                      <button
                        onClick={handleCopyUrl}
                        className="px-3 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white rounded-xl font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Checklist Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl">
                  <div className="text-[var(--cbt-accent-text)] font-bold mb-1 flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5" />
                    <span>1. Wi-Fi Sama</span>
                  </div>
                  <p className="text-[var(--cbt-text-secondary)] text-[11px]">
                    HP wajib connect ke SSID Wi-Fi / Access Point yang sama dengan laptop/server CBT.
                  </p>
                </div>

                <div className="p-3.5 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl">
                  <div className="text-[var(--cbt-amber-text)] font-bold mb-1 flex items-center gap-1.5">
                    <Signal className="w-3.5 h-3.5" />
                    <span>2. Matikan Paket Data</span>
                  </div>
                  <p className="text-[var(--cbt-text-secondary)] text-[11px]">
                    Matikan Data Seluler di HP agar rute internet HP tidak lari ke jaringan luar.
                  </p>
                </div>

                <div className="p-3.5 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl">
                  <div className="text-[var(--cbt-blue-text)] font-bold mb-1 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>3. Browser Chrome/Safari</span>
                  </div>
                  <p className="text-[var(--cbt-text-secondary)] text-[11px]">
                    Buka menggunakan Google Chrome (Android) atau Safari (iOS/iPhone).
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: STEP-BY-STEP GUIDE */}
          {activeTab === 'guide' && (
            <div className="space-y-4">
              <div className="space-y-3">
                {/* Step 1 */}
                <div className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl flex gap-3.5">
                  <div className="w-7 h-7 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] flex items-center justify-center font-bold shrink-0">
                    1
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-[var(--cbt-text-primary)] text-sm">Hubungkan HP ke Jaringan Wi-Fi CBT Madrasah</div>
                    <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                      Buka pengaturan Wi-Fi di ponsel peserta dan pilih nama Wi-Fi (SSID) yang disediakan di ruang ujian (contoh: <code className="text-[var(--cbt-accent-text)] font-mono font-semibold">CBT_MADRASAH_RUANG1</code>).
                    </p>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl flex gap-3.5">
                  <div className="w-7 h-7 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] flex items-center justify-center font-bold shrink-0">
                    2
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-[var(--cbt-text-primary)] text-sm">Matikan Data Seluler (Paket Data HP)</div>
                    <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                      Langkah ini sangat penting karena jaringan server lokal tidak memerlukan internet publik. Mematikan data seluler memastikan HP tidak mengabaikan koneksi Wi-Fi lokal.
                    </p>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl flex gap-3.5">
                  <div className="w-7 h-7 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] flex items-center justify-center font-bold shrink-0">
                    3
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-[var(--cbt-text-primary)] text-sm">Buka Browser dan Masukkan Alamat URL atau Scan QR</div>
                    <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                      Buka Google Chrome atau Safari di HP, lalu ketik alamat server <strong className="text-[var(--cbt-text-primary)] font-mono">{serverUrl}</strong> atau scan QR Code yang disediakan pengawas.
                    </p>
                  </div>
                </div>

                {/* Step 4 */}
                <div className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl flex gap-3.5">
                  <div className="w-7 h-7 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] flex items-center justify-center font-bold shrink-0">
                    4
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-[var(--cbt-text-primary)] text-sm">Login Menggunakan Kredensial Siswa</div>
                    <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                      Pilih peran <strong>Peserta</strong>, masukkan Username (NISN/No. Peserta) dan Password, lalu klik Masuk. Siswa dapat mengerjakan ujian dengan antarmuka yang otomatis responsif dan pas untuk layar ponsel.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: TROUBLESHOOT */}
          {activeTab === 'troubleshoot' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] rounded-2xl text-[var(--cbt-amber-text)] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Server Pakai Kabel LAN, Siswa Pakai Wi-Fi Tidak Bisa Akses?</span>
                  <span>Periksa 4 titik paling umum berikut agar komunikasi Kabel LAN ↔ Wi-Fi berjalan lancar:</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl space-y-1.5">
                  <div className="font-bold text-[var(--cbt-text-primary)] flex items-center gap-2">
                    <span className="text-[var(--cbt-rose-text)]">●</span>
                    <span>1. Windows Firewall &amp; Profil Ethernet "Public Network" Memblokir Port {activePort}</span>
                  </div>
                  <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                    <strong>Penyebab tersering:</strong> Saat kabel LAN dicolokkan (terutama tanpa internet), Windows otomatis menganggap jaringan sebagai <em>Public Network</em> sehingga memblokir akses masuk dari HP Wi-Fi.<br />
                    <strong>Solusi cepat:</strong> Klik kanan <code className="font-mono font-semibold text-[var(--cbt-accent-text)]">start-server.bat</code> lalu pilih <strong>Run as administrator</strong> (skrip akan otomatis membuka Port TCP {activePort}), atau jalankan perintah berikut di Command Prompt (Admin):<br />
                    <code className="block mt-1.5 p-2 rounded-lg bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] font-mono text-[11px] text-[var(--cbt-accent-text)] break-all">
                      netsh advfirewall firewall add rule name="CBT Madrasah Port {activePort}" dir=in action=allow protocol=TCP localport={activePort} profile=any
                    </code>
                  </p>
                </div>

                <div className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl space-y-1.5">
                  <div className="font-bold text-[var(--cbt-text-primary)] flex items-center gap-2">
                    <span className="text-[var(--cbt-rose-text)]">●</span>
                    <span>2. Setup 2 Router TP-Link + Hub/Switch LAN (Hindari Double DHCP &amp; Beda Subnet)</span>
                  </div>
                  <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                    <strong>Penyebab tersering pada 2 router:</strong> Kedua router TP-Link sama-sama menyalakan DHCP Server atau memakai IP bawaan yang bentrok (sama-sama <code className="font-mono">192.168.0.1</code> / <code className="font-mono">192.168.1.1</code>), atau kabel dari Hub dicolokkan ke port <strong>WAN (Biru)</strong> sehingga membentuk 2 subnet terpisah.<br />
                    <strong>Solusi setting 2 Router TP-Link + Hub:</strong><br />
                    • <strong>Router TP-Link 1 (Utama):</strong> IP LAN <code className="font-mono">192.168.1.1</code>, <strong>DHCP Server ON</strong> (misal range <code className="font-mono">192.168.1.100–240</code>), colok kabel dari port <strong>LAN (Kuning/Oranye)</strong> ke Hub TP-Link.<br />
                    • <strong>Router TP-Link 2 (Access Point):</strong> Ubah IP LAN jadi <code className="font-mono">192.168.1.2</code>, <strong>MATIKAN (Disable) DHCP Server</strong>, colok kabel dari port <strong>LAN (Kuning/Oranye)</strong> — <em>bukan port WAN Biru</em> — ke Hub TP-Link.<br />
                    • <strong>Komputer Server (via Hub TP-Link):</strong> Atur <strong>IP Statik</strong> di Windows (misal <code className="font-mono">192.168.1.10</code>, Subnet <code className="font-mono">255.255.255.0</code>, Gateway <code className="font-mono">192.168.1.1</code>) dan pastikan tidak memakai <em>Guest Network</em>.
                  </p>
                </div>

                <div className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl space-y-1.5">
                  <div className="font-bold text-[var(--cbt-text-primary)] flex items-center gap-2">
                    <span className="text-[var(--cbt-rose-text)]">●</span>
                    <span>3. Fitur "AP Isolation / Client Isolation" di Router Wi-Fi Aktif</span>
                  </div>
                  <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                    <strong>Penyebab:</strong> Beberapa router/Mikrotik/AP mengaktifkan <em>AP Isolation / Wireless Isolation</em> yang memblokir komunikasi antara klien Wi-Fi dan perangkat LAN.<br />
                    <strong>Solusi:</strong> Buka pengaturan admin router Wi-Fi → Wireless Settings → matikan (Disable) <em>AP Isolation / Client Isolation</em>.
                  </p>
                </div>

                <div className="p-4 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-2xl space-y-1.5">
                  <div className="font-bold text-[var(--cbt-text-primary)] flex items-center gap-2">
                    <span className="text-[var(--cbt-rose-text)]">●</span>
                    <span>4. IP Terambil dari Adapter Virtual / VPN atau IP DHCP Berubah</span>
                  </div>
                  <p className="text-[var(--cbt-text-secondary)] leading-relaxed">
                    <strong>Penyebab:</strong> Server memiliki adapter VirtualBox/VMware/Hyper-V/VPN atau IP Kabel LAN berubah setelah restart.<br />
                    <strong>Solusi:</strong> Pilih adapter bertipe <strong>Kabel LAN (Ethernet)</strong> pada dropdown di tab QR Code, lalu verifikasi di Command Prompt server dengan mengetik <code className="text-[var(--cbt-accent-text)] font-mono font-semibold">ipconfig</code> dan cocokkan baris <em>IPv4 Address</em> pada bagian <em>Ethernet adapter</em>.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-[var(--cbt-bg-shell)] border-t border-[var(--cbt-border)] flex items-center justify-between">
          <div className="flex items-center gap-2 text-[11px] text-[var(--cbt-text-secondary)]">
            <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            <span>{isOnline ? 'Jaringan Aktif' : 'Terputus'}</span>
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] font-bold rounded-xl border border-[var(--cbt-border-strong)] text-xs transition-colors"
          >
            Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
};
