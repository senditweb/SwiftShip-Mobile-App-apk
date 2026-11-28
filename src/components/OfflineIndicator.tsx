import React, { useEffect } from 'react';
import { CheckCircle2, RefreshCw, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useAuth } from '../lib/auth-store';
import { useOfflineOrderQueue } from '../lib/offline-order-queue';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const userId = useAuth((s) => s.userId);
  const items = useOfflineOrderQueue((s) => s.items);
  const isSyncing = useOfflineOrderQueue((s) => s.isSyncing);
  const lastSyncNotice = useOfflineOrderQueue((s) => s.lastSyncNotice);
  const clearSyncNotice = useOfflineOrderQueue((s) => s.clearSyncNotice);

  const queuedCount = items.filter(
    (item) =>
      (item.status === 'QUEUED' || item.status === 'SYNCING') &&
      (!userId || item.userId === userId || item.userId === 'default')
  ).length;

  useEffect(() => {
    if (!lastSyncNotice) return;
    const timer = setTimeout(() => {
      clearSyncNotice();
    }, 6000);
    return () => clearTimeout(timer);
  }, [lastSyncNotice, clearSyncNotice]);

  if (!isOnline) {
    return (
      <div
        role="status"
        className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex items-center gap-2.5 rounded-xl bg-[#F59E0B] px-4 py-2.5 text-xs font-semibold text-white shadow-md"
      >
        <WifiOff className="w-4 h-4 shrink-0" />
        <span>
          Offline mode — drafts &amp; queued orders saved locally
          {queuedCount > 0 ? ` (${queuedCount} queued)` : ''}
        </span>
      </div>
    );
  }

  if (isSyncing) {
    return (
      <div
        role="status"
        className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex items-center gap-2.5 rounded-xl bg-[#3B82F6] px-4 py-2.5 text-xs font-semibold text-white shadow-md"
      >
        <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
        <span>
          Syncing {queuedCount > 0 ? `${queuedCount} ` : ''}queued order{queuedCount === 1 ? '' : 's'} to SwiftShip...
        </span>
      </div>
    );
  }

  if (lastSyncNotice && lastSyncNotice.syncedCount > 0) {
    return (
      <div
        role="status"
        className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex items-center justify-between gap-2.5 rounded-xl bg-[#16A34A] px-4 py-2.5 text-xs font-semibold text-white shadow-md"
      >
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Synced {lastSyncNotice.syncedCount} queued order{lastSyncNotice.syncedCount === 1 ? '' : 's'} to SwiftShip
          </span>
        </div>
        <button
          type="button"
          onClick={clearSyncNotice}
          aria-label="Dismiss sync notification"
          className="p-0.5 rounded hover:bg-white/15"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return null;
};
