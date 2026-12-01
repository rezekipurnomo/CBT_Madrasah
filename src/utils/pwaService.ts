import { registerSW } from 'virtual:pwa-register';

export interface ServiceWorkerState {
  supported: boolean;
  swReady: boolean;
  offlineReady: boolean;
  needRefresh: boolean;
  bgSyncSupported: boolean;
  swQueuedRequestsCount: number;
  isBgSyncing: boolean;
  lastBgSyncAt: string | null;
}

export interface BgSyncEventPayload {
  type:
    | 'CBT_BG_SYNC_QUEUED'
    | 'CBT_BG_SYNC_REPLAYED'
    | 'CBT_BG_SYNC_WAKEUP'
    | 'CBT_BG_SYNC_STATUS';
  url?: string;
  tag?: string;
  queueName?: string;
  queuedCount?: number;
  replayedCount?: number;
  remainingCount?: number;
  isBgSyncing?: boolean;
  timestamp?: string;
}

type Listener = (state: ServiceWorkerState) => void;
type BgSyncListener = (payload: BgSyncEventPayload) => void;

const BG_SYNC_CHANNEL = 'cbt-bg-sync';
const EXAM_BG_SYNC_TAG = 'cbt-exam-sync';

const hasSyncManagerSupport = (): boolean =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'SyncManager' in window;

let currentState: ServiceWorkerState = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  swReady: false,
  offlineReady: false,
  needRefresh: false,
  bgSyncSupported: hasSyncManagerSupport(),
  swQueuedRequestsCount: 0,
  isBgSyncing: false,
  lastBgSyncAt: null,
};

let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let initialized = false;
let swListenersAttached = false;
const listeners = new Set<Listener>();
const bgSyncListeners = new Set<BgSyncListener>();

function emit() {
  listeners.forEach((listener) => listener({ ...currentState }));
}

function handleBgSyncPayload(raw: unknown): void {
  if (!raw || typeof raw !== 'object') return;
  const payload = raw as BgSyncEventPayload;
  if (
    payload.type !== 'CBT_BG_SYNC_QUEUED' &&
    payload.type !== 'CBT_BG_SYNC_REPLAYED' &&
    payload.type !== 'CBT_BG_SYNC_WAKEUP' &&
    payload.type !== 'CBT_BG_SYNC_STATUS'
  ) {
    return;
  }

  const nextQueued =
    typeof payload.remainingCount === 'number'
      ? payload.remainingCount
      : typeof payload.queuedCount === 'number'
      ? payload.queuedCount
      : currentState.swQueuedRequestsCount;

  currentState = {
    ...currentState,
    swQueuedRequestsCount: Math.max(0, nextQueued),
    isBgSyncing:
      typeof payload.isBgSyncing === 'boolean'
        ? payload.isBgSyncing
        : currentState.isBgSyncing,
    ...(payload.type === 'CBT_BG_SYNC_REPLAYED' && (payload.replayedCount || 0) > 0
      ? { lastBgSyncAt: payload.timestamp || new Date().toISOString() }
      : {}),
  };
  emit();
  bgSyncListeners.forEach((cb) => cb(payload));
}

function attachBackgroundSyncBridge(): void {
  if (swListenersAttached || typeof window === 'undefined') return;
  swListenersAttached = true;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
      handleBgSyncPayload(event.data);
    });
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(BG_SYNC_CHANNEL);
      channel.addEventListener('message', (event: MessageEvent) => {
        handleBgSyncPayload(event.data);
      });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

export function initPWA(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  attachBackgroundSyncBridge();

  if (!('serviceWorker' in navigator)) {
    currentState = { ...currentState, supported: false, bgSyncSupported: false };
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
          currentState = {
            ...currentState,
            swReady: true,
            bgSyncSupported: hasSyncManagerSupport(),
          };
          emit();
          void refreshSwBgSyncStatus();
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
        currentState = {
          ...currentState,
          swReady: true,
          bgSyncSupported: hasSyncManagerSupport(),
        };
        emit();
        void refreshSwBgSyncStatus();
      })
      .catch(() => {
        // Ignore
      });
  } catch (err) {
    console.warn('PWA init warning:', err);
  }
}

export async function registerExamBackgroundSync(tag: string = EXAM_BG_SYNC_TAG): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const registration = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register: (syncTag: string) => Promise<void> };
    };
    if (registration?.sync && typeof registration.sync.register === 'function') {
      await registration.sync.register(tag);
      return true;
    }
  } catch {
    // SyncManager unavailable or disallowed in browser context
  }
  return false;
}

export async function requestSwBgSyncFlush(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const controller = navigator.serviceWorker.controller;
    if (controller) {
      controller.postMessage({ type: 'FLUSH_BG_SYNC' });
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ type: 'FLUSH_BG_SYNC' });
  } catch {
    // Ignore
  }
}

export async function refreshSwBgSyncStatus(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const controller = navigator.serviceWorker.controller;
    if (controller) {
      controller.postMessage({ type: 'GET_BG_SYNC_STATUS' });
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ type: 'GET_BG_SYNC_STATUS' });
  } catch {
    // Ignore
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

export function subscribeBackgroundSyncEvents(listener: BgSyncListener): () => void {
  attachBackgroundSyncBridge();
  bgSyncListeners.add(listener);
  return () => {
    bgSyncListeners.delete(listener);
  };
}

export async function triggerSWUpdate(reloadPage = true): Promise<void> {
  if (updateSWFn) {
    await updateSWFn(reloadPage);
  }
}
