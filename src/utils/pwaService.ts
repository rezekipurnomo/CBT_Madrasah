import { registerSW } from 'virtual:pwa-register';

export interface ServiceWorkerState {
  supported: boolean;
  swReady: boolean;
  offlineReady: boolean;
  needRefresh: boolean;
}

type Listener = (state: ServiceWorkerState) => void;

let currentState: ServiceWorkerState = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  swReady: false,
  offlineReady: false,
  needRefresh: false,
};

let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let initialized = false;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach(listener => listener({ ...currentState }));
}

export function initPWA(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (!('serviceWorker' in navigator)) {
    currentState = { ...currentState, supported: false };
    emit();
    return;
  }

  // In Vite dev mode, never keep a dev Service Worker caching stale index.html without @react-refresh preamble
  if (import.meta.env.DEV) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
      .catch(() => {});
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => {});
    }
    currentState = { ...currentState, swReady: false };
    emit();
    return;
  }

  try {
    updateSWFn = registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          currentState = { ...currentState, swReady: true };
          emit();
        }
      },
      onOfflineReady() {
        currentState = { ...currentState, swReady: true, offlineReady: true };
        emit();
      },
      onNeedRefresh() {
        currentState = { ...currentState, needRefresh: true };
        emit();
      },
      onRegisterError(error) {
        console.warn('Service worker registration warning:', error);
      },
    });

    navigator.serviceWorker.ready
      .then(() => {
        currentState = { ...currentState, swReady: true };
        emit();
      })
      .catch(() => {
        // Ignore
      });
  } catch (err) {
    console.warn('PWA init warning:', err);
  }
}

export function getServiceWorkerState(): ServiceWorkerState {
  return { ...currentState };
}

export function subscribeServiceWorker(listener: Listener): () => void {
  listeners.add(listener);
  listener({ ...currentState });
  return () => {
    listeners.delete(listener);
  };
}

export async function triggerSWUpdate(reloadPage = true): Promise<void> {
  if (updateSWFn) {
    await updateSWFn(reloadPage);
  }
}
