import { useCallback, useEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, getApiErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import {
  isNetworkOrUnstableError,
  useOfflineOrderQueue,
} from '../lib/offline-order-queue';
import { saveOrderGstRate } from '../lib/order-gst-store';
import { useOnlineStatus } from './useOnlineStatus';

let activeSyncPromise: Promise<{ syncedCount: number; failedCount: number }> | null = null;

export async function syncOfflineOrders(options?: {
  userId?: string;
  queryClient?: QueryClient;
  includeFailed?: boolean;
}): Promise<{ syncedCount: number; failedCount: number }> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { syncedCount: 0, failedCount: 0 };
  }

  activeSyncPromise = (async () => {
    const store = useOfflineOrderQueue.getState();
    const targetUserId = options?.userId;
    const includeFailed = Boolean(options?.includeFailed);

    const eligible = store.items
      .filter((item) => {
        if (targetUserId && item.userId !== targetUserId && item.userId !== 'default') {
          return false;
        }
        return item.status === 'QUEUED' || (includeFailed && item.status === 'FAILED');
      })
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    if (eligible.length === 0) {
      return { syncedCount: 0, failedCount: 0 };
    }

    store.setSyncing(true);
    let syncedCount = 0;
    let failedCount = 0;

    try {
      for (const draft of eligible) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          break;
        }

        useOfflineOrderQueue.getState().updateStatus(draft.id, 'SYNCING', undefined);

        try {
          const res = await api.post('/api/orders', draft.payload);
          const createdRaw = ((res.data as Record<string, unknown>)?.data ?? res.data ?? {}) as Record<string, unknown>;
          if (typeof draft.form.gstRate === 'number') {
            saveOrderGstRate(
              targetUserId,
              {
                orderId: createdRaw.id ? String(createdRaw.id) : undefined,
                orderNumber: createdRaw.orderNumber ? String(createdRaw.orderNumber) : undefined,
              },
              draft.form.gstRate
            );
          }
          useOfflineOrderQueue.getState().removeItem(draft.id);
          syncedCount += 1;
        } catch (err) {
          if (isNetworkOrUnstableError(err)) {
            useOfflineOrderQueue
              .getState()
              .updateStatus(
                draft.id,
                'QUEUED',
                'Waiting for stable internet connection',
                true
              );
            break;
          } else {
            useOfflineOrderQueue
              .getState()
              .updateStatus(
                draft.id,
                'FAILED',
                getApiErrorMessage(err) || 'Validation error from SwiftShip server',
                true
              );
            failedCount += 1;
          }
        }
      }

      if (syncedCount > 0 && options?.queryClient) {
        void options.queryClient.invalidateQueries({ queryKey: ['orders'] });
        void options.queryClient.invalidateQueries({ queryKey: ['cod-reconciliation'] });
      }

      if (syncedCount > 0 || failedCount > 0) {
        useOfflineOrderQueue.getState().setLastSyncNotice({
          syncedCount,
          failedCount,
          timestamp: Date.now(),
        });
      }

      return { syncedCount, failedCount };
    } finally {
      useOfflineOrderQueue.getState().setSyncing(false);
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

export function useOfflineOrderSync() {
  const queryClient = useQueryClient();
  const { token, userId } = useAuth();
  const isOnline = useOnlineStatus();
  const items = useOfflineOrderQueue((s) => s.items);

  const queuedCount = items.filter(
    (item) =>
      item.status === 'QUEUED' &&
      (!userId || item.userId === userId || item.userId === 'default')
  ).length;

  const triggerSync = useCallback(
    (includeFailed = false) => {
      if (!token) return Promise.resolve({ syncedCount: 0, failedCount: 0 });
      return syncOfflineOrders({ userId, queryClient, includeFailed });
    },
    [token, userId, queryClient]
  );

  // Sync automatically whenever online status returns or new queued items appear while online
  useEffect(() => {
    if (!token || !isOnline || queuedCount === 0) return;
    void triggerSync(false);
  }, [token, isOnline, queuedCount, triggerSync]);

  // Retry periodically on unstable networks even if navigator.onLine remained true
  useEffect(() => {
    if (!token || queuedCount === 0) return;
    const interval = setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        void triggerSync(false);
      }
    }, 30_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void triggerSync(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [token, queuedCount, triggerSync]);

  return { triggerSync, queuedCount };
}
