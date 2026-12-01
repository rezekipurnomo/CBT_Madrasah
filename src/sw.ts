import { clientsClaim, type WorkboxPlugin } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { Queue } from 'workbox-background-sync';

declare global {
  interface Window {
    __WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
  }
}

interface SwExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface SwSyncEvent extends SwExtendableEvent {
  readonly tag: string;
  readonly lastChance: boolean;
}

interface SwClient {
  postMessage(message: unknown): void;
}

interface SwGlobalScope {
  skipWaiting(): Promise<void>;
  clients: {
    matchAll(options?: { includeUncontrolled?: boolean; type?: 'window' | 'worker' | 'sharedworker' | 'all' }): Promise<SwClient[]>;
  };
  addEventListener(type: 'sync', listener: (event: SwSyncEvent) => void): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  addEventListener(type: 'activate', listener: (event: SwExtendableEvent) => void): void;
}

const sw = self as unknown as SwGlobalScope;

const BG_SYNC_CHANNEL = 'cbt-bg-sync';
const EXAM_QUEUE_NAME = 'cbt-exam-answers-queue';
const MANUAL_SYNC_TAG = 'cbt-exam-sync';

async function broadcastBgSyncEvent(payload: Record<string, unknown>): Promise<void> {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(BG_SYNC_CHANNEL);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel unavailability
  }

  try {
    const clientsList = await sw.clients.matchAll({
      includeUncontrolled: true,
      type: 'window',
    });
    clientsList.forEach((client) => {
      client.postMessage(payload);
    });
  } catch {
    // Ignore client messaging errors
  }
}

async function replayExamQueueWithStatus(): Promise<{
  replayedCount: number;
  remainingCount: number;
  failed: boolean;
}> {
  const initialSize = await examAnswerQueue.size();
  if (initialSize === 0) {
    return { replayedCount: 0, remainingCount: 0, failed: false };
  }

  await broadcastBgSyncEvent({
    type: 'CBT_BG_SYNC_STATUS',
    queuedCount: initialSize,
    isBgSyncing: true,
    timestamp: new Date().toISOString(),
  });

  let replayedCount = 0;
  let failed = false;
  let entry;

  while ((entry = await examAnswerQueue.shiftRequest())) {
    try {
      const res = await fetch(entry.request.clone());
      // Discard non-retryable 4xx responses (e.g. session reset/404 or already finished/409)
      if (res.status >= 500) {
        throw new Error(`HTTP ${res.status}`);
      }
      replayedCount += 1;
    } catch {
      await examAnswerQueue.unshiftRequest(entry);
      failed = true;
      break;
    }
  }

  const remainingCount = await examAnswerQueue.size();
  await broadcastBgSyncEvent({
    type: 'CBT_BG_SYNC_REPLAYED',
    queueName: EXAM_QUEUE_NAME,
    replayedCount,
    remainingCount,
    isBgSyncing: false,
    timestamp: new Date().toISOString(),
  });

  return { replayedCount, remainingCount, failed };
}

const examAnswerQueue = new Queue(EXAM_QUEUE_NAME, {
  maxRetentionTime: 24 * 60, // Retry failed exam requests for up to 24 hours
  onSync: async () => {
    const result = await replayExamQueueWithStatus();
    if (result.failed) {
      throw new Error('Background sync retry scheduled due to unstable connection');
    }
  },
});

const examBgSyncPlugin: WorkboxPlugin = {
  fetchDidFail: async ({ request }) => {
    await examAnswerQueue.pushRequest({ request: request.clone() });
    const queuedCount = await examAnswerQueue.size();
    await broadcastBgSyncEvent({
      type: 'CBT_BG_SYNC_QUEUED',
      url: request.url,
      queuedCount,
      timestamp: new Date().toISOString(),
    });
  },
  fetchDidSucceed: async ({ request, response }) => {
    // Queue transient 5xx responses on exam answer/submission routes so unstable servers retry too
    if (response.status >= 500 && response.status < 600) {
      await examAnswerQueue.pushRequest({ request: request.clone() });
      const queuedCount = await examAnswerQueue.size();
      await broadcastBgSyncEvent({
        type: 'CBT_BG_SYNC_QUEUED',
        url: request.url,
        queuedCount,
        timestamp: new Date().toISOString(),
      });
    }
    return response;
  },
};

void sw.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

// Precache static Vite build assets
precacheAndRoute(self.__WB_MANIFEST);

// SPA Navigation fallback (never intercept API or WebSocket upgrades)
const navigationHandler = createHandlerBoundToURL('/index.html');
registerRoute(
  new NavigationRoute(navigationHandler, {
    denylist: [/^\/api/, /^\/ws/],
  })
);

// Exam Answer / Sync / Violation / Submission POST routes -> NetworkOnly + Background Sync Queue
registerRoute(
  ({ url, request }) =>
    request.method === 'POST' &&
    /^\/api\/sessions\/[^/]+\/(answer|sync-offline|finish|violation)$/i.test(url.pathname),
  new NetworkOnly({
    plugins: [examBgSyncPlugin],
  }),
  'POST'
);

// All other API requests remain strictly NetworkOnly
registerRoute(
  ({ url }) => /^\/api\/.*/i.test(url.pathname),
  new NetworkOnly()
);

// Runtime caching for Google Fonts
registerRoute(
  ({ url }) => /^https:\/\/fonts\.googleapis\.com\/.*/i.test(url.href),
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  ({ url }) => /^https:\/\/fonts\.gstatic\.com\/.*/i.test(url.href),
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// Runtime caching for images and question media assets
registerRoute(
  ({ url }) => /\.(?:png|jpg|jpeg|svg|gif|webp)$/i.test(url.pathname),
  new StaleWhileRevalidate({
    cacheName: 'cbt-media-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 60 * 60 * 24 * 30,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// Custom Background Sync event listener for explicit client-registered 'cbt-exam-sync'
sw.addEventListener('sync', (event: SwSyncEvent) => {
  if (event.tag === MANUAL_SYNC_TAG) {
    event.waitUntil(
      (async () => {
        const result = await replayExamQueueWithStatus();
        await broadcastBgSyncEvent({
          type: 'CBT_BG_SYNC_WAKEUP',
          tag: event.tag,
          remainingCount: result.remainingCount,
          replayedCount: result.replayedCount,
          timestamp: new Date().toISOString(),
        });
        if (result.failed) {
          throw new Error('Retry scheduled for remaining queued exam payloads');
        }
      })()
    );
  }
});

// Client <-> Service Worker message bridge
sw.addEventListener('message', (event: MessageEvent) => {
  const data = event.data as { type?: string } | undefined;
  if (!data || typeof data.type !== 'string') return;

  if (data.type === 'SKIP_WAITING') {
    void sw.skipWaiting();
  } else if (data.type === 'FLUSH_BG_SYNC') {
    void replayExamQueueWithStatus();
  } else if (data.type === 'GET_BG_SYNC_STATUS') {
    void examAnswerQueue.size().then((queuedCount) =>
      broadcastBgSyncEvent({
        type: 'CBT_BG_SYNC_STATUS',
        queuedCount,
        isBgSyncing: false,
        timestamp: new Date().toISOString(),
      })
    );
  }
});
