import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudUpload,
  FileEdit,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { syncOfflineOrders } from '../hooks/useOfflineOrderSync';
import { useAuth } from '../lib/auth-store';
import { formatCurrency, formatDate } from '../lib/mappers';
import {
  useOfflineOrderQueue,
  validateOrderPayloadForQueue,
  type OfflineOrderDraft,
} from '../lib/offline-order-queue';
import { useAppRouter } from '../lib/router';

interface OfflineDraftsBannerProps {
  onLoadDraft?: (draft: OfflineOrderDraft) => void;
  activeDraftId?: string | null;
  compact?: boolean;
}

export const OfflineDraftsBanner: React.FC<OfflineDraftsBannerProps> = ({
  onLoadDraft,
  activeDraftId,
  compact = false,
}) => {
  const { navigate } = useAppRouter();
  const queryClient = useQueryClient();
  const { userId } = useAuth();
  const isOnline = useOnlineStatus();
  const items = useOfflineOrderQueue((s) => s.items);
  const isSyncing = useOfflineOrderQueue((s) => s.isSyncing);
  const updateStatus = useOfflineOrderQueue((s) => s.updateStatus);
  const removeItem = useOfflineOrderQueue((s) => s.removeItem);

  const [expanded, setExpanded] = useState(!compact);
  const [actionError, setActionError] = useState<string | null>(null);

  const userItems = useMemo(
    () =>
      items.filter(
        (item) => !userId || item.userId === userId || item.userId === 'default'
      ),
    [items, userId]
  );

  if (userItems.length === 0) return null;

  const queuedCount = userItems.filter(
    (i) => i.status === 'QUEUED' || i.status === 'SYNCING'
  ).length;
  const failedCount = userItems.filter((i) => i.status === 'FAILED').length;
  const draftCount = userItems.filter((i) => i.status === 'DRAFT').length;

  const handleSyncAll = async () => {
    setActionError(null);
    if (!isOnline) {
      setActionError('You are currently offline. Orders will sync automatically once connected.');
      return;
    }
    await syncOfflineOrders({ userId, queryClient, includeFailed: true });
  };

  const handleQueueDraft = async (draft: OfflineOrderDraft) => {
    setActionError(null);
    const validationErr = validateOrderPayloadForQueue(draft.payload);
    if (validationErr) {
      setActionError(validationErr);
      if (onLoadDraft) {
        onLoadDraft(draft);
      } else {
        navigate({ name: 'create-shipment', draftId: draft.id });
      }
      return;
    }

    updateStatus(draft.id, 'QUEUED', undefined);
    if (isOnline) {
      await syncOfflineOrders({ userId, queryClient, includeFailed: false });
    }
  };

  const handleEdit = (draft: OfflineOrderDraft) => {
    setActionError(null);
    if (onLoadDraft) {
      onLoadDraft(draft);
      return;
    }
    navigate({ name: 'create-shipment', draftId: draft.id });
  };

  return (
    <section className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden shadow-xs min-w-0">
      <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2.5 bg-[#F9FAFB] border-b border-[#E5E7EB]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              failedCount > 0
                ? 'bg-[#DC2626]/10 text-[#DC2626]'
                : queuedCount > 0
                ? 'bg-[#F59E0B]/15 text-[#D97706]'
                : 'bg-[#3B82F6]/10 text-[#3B82F6]'
            }`}
          >
            {isSyncing ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : !isOnline ? (
              <WifiOff className="w-4 h-4" />
            ) : (
              <CloudUpload className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#111827] truncate">
              Offline Drafts &amp; Sync Queue
            </p>
            <p className="text-xs text-[#6B7280] truncate">
              {[
                queuedCount > 0 ? `${queuedCount} queued` : null,
                failedCount > 0 ? `${failedCount} need review` : null,
                draftCount > 0 ? `${draftCount} saved draft${draftCount > 1 ? 's' : ''}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(queuedCount > 0 || failedCount > 0) && (
            <button
              type="button"
              disabled={isSyncing || !isOnline}
              onClick={() => void handleSyncAll()}
              className="min-h-[38px] px-3 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#2563EB] disabled:opacity-50 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : isOnline ? 'Sync Now' : 'Waiting for Network'}</span>
            </button>
          )}
          {compact && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-label={expanded ? 'Collapse offline drafts' : 'Expand offline drafts'}
              className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E5E7EB] bg-white text-[#6B7280] flex items-center justify-center hover:text-[#111827]"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 text-xs text-rose-700 font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {expanded && (
        <div className="divide-y divide-[#E5E7EB]">
          {userItems.map((draft) => {
            const isActiveDraft = activeDraftId === draft.id;
            const receiverLabel = draft.form.receiverName.trim() || 'Untitled Draft';
            const cityLabel = [draft.form.receiverCity, draft.form.receiverPincode]
              .filter(Boolean)
              .join(' - ');

            return (
              <div
                key={draft.id}
                className={`p-4 space-y-2.5 ${isActiveDraft ? 'bg-[#3B82F6]/5' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#111827] truncate">
                        {receiverLabel}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          draft.status === 'SYNCING'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : draft.status === 'QUEUED'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : draft.status === 'FAILED'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {draft.status === 'SYNCING' && (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Syncing</span>
                          </>
                        )}
                        {draft.status === 'QUEUED' && (
                          <>
                            <Clock className="w-3 h-3" />
                            <span>Queued · Auto-Syncs</span>
                          </>
                        )}
                        {draft.status === 'FAILED' && (
                          <>
                            <AlertCircle className="w-3 h-3" />
                            <span>Sync Failed</span>
                          </>
                        )}
                        {draft.status === 'DRAFT' && (
                          <>
                            <FileEdit className="w-3 h-3" />
                            <span>Draft</span>
                          </>
                        )}
                      </span>
                    </div>

                    <p className="text-xs text-[#6B7280] mt-0.5 truncate">
                      {cityLabel || 'Destination incomplete'} · {draft.payload.paymentMethod} ·{' '}
                      <span className="font-mono font-semibold text-[#111827]">
                        {formatCurrency(draft.payload.orderAmount)}
                      </span>{' '}
                      · Saved {formatDate(draft.updatedAt)}
                    </p>

                    {draft.lastError && (
                      <p
                        className={`text-xs mt-1 font-medium ${
                          draft.status === 'FAILED' ? 'text-[#DC2626]' : 'text-[#D97706]'
                        }`}
                      >
                        {draft.lastError}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={draft.status === 'SYNCING'}
                    onClick={() => removeItem(draft.id)}
                    aria-label={`Delete draft for ${receiverLabel}`}
                    className="min-h-[40px] min-w-[40px] rounded-xl text-[#6B7280] hover:text-[#DC2626] hover:bg-rose-50 flex items-center justify-center shrink-0 disabled:opacity-40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={draft.status === 'SYNCING'}
                    onClick={() => handleEdit(draft)}
                    className="min-h-[38px] px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F5F6FA] flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <FileEdit className="w-3.5 h-3.5 text-[#3B82F6]" />
                    <span>{isActiveDraft ? 'Editing Now' : 'Edit / Resume'}</span>
                  </button>

                  {(draft.status === 'DRAFT' || draft.status === 'FAILED') && (
                    <button
                      type="button"
                      onClick={() => void handleQueueDraft(draft)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#3B82F6]/10 text-[#2563EB] text-xs font-semibold hover:bg-[#3B82F6]/15 flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {draft.status === 'FAILED'
                          ? isOnline
                            ? 'Retry Sync'
                            : 'Re-Queue'
                          : isOnline
                          ? 'Queue & Sync'
                          : 'Queue for Sync'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
