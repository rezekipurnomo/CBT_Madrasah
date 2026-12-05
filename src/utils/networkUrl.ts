import type { LanInterfaceInfo, ServerRuntimeInfo } from '../types';

export type HostEnvironmentMode = 'localhost' | 'lan_ip' | 'remote_preview';

export function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return false;
  }
  return (
    parts[0] === 10 ||
    parts[0] === 192 && parts[1] === 168 ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 169 && parts[1] === 254)
  );
}

export function getHostEnvironmentMode(hostname: string = typeof window !== 'undefined' ? window.location.hostname : 'localhost'): HostEnvironmentMode {
  const clean = (hostname || '').trim().toLowerCase();
  if (!clean || clean === 'localhost' || clean === '127.0.0.1' || clean === '::1') {
    return 'localhost';
  }
  if (isPrivateIpv4(clean) || clean.endsWith('.local')) {
    return 'lan_ip';
  }
  return 'remote_preview';
}

export function getOrderedLanInterfaces(serverInfo?: ServerRuntimeInfo | null): LanInterfaceInfo[] {
  if (serverInfo?.lanInterfaces && serverInfo.lanInterfaces.length > 0) {
    return serverInfo.lanInterfaces;
  }
  if (serverInfo?.lanIps && serverInfo.lanIps.length > 0) {
    const port = serverInfo.port || 3000;
    return serverInfo.lanIps.map((ip, idx) => ({
      name: idx === 0 ? 'LAN Utama' : `Antarmuka ${idx + 1}`,
      address: ip,
      netmask: '255.255.255.0',
      kind: 'other',
      isPrivateLan: isPrivateIpv4(ip) && !ip.startsWith('169.254.'),
      isLinkLocal: ip.startsWith('169.254.'),
      url: serverInfo.lanUrls?.[idx] || `http://${ip}:${port}`
    }));
  }
  return [];
}

export function getKindBadgeLabel(kind: LanInterfaceInfo['kind']): string {
  switch (kind) {
    case 'ethernet':
      return 'Kabel LAN (Ethernet)';
    case 'wifi':
      return 'Wi-Fi Server';
    case 'virtual':
      return 'Adapter Virtual / VPN';
    default:
      return 'Jaringan Lokal';
  }
}

export async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted contexts or HTTP LAN
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
