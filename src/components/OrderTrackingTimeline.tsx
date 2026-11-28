import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  Truck,
} from 'lucide-react';
import {
  buildOrderMilestones,
  formatDate,
  formatStatusLabel,
  getCourierTrackingUrl,
  isDelivered,
  isInTransit,
  isNDR,
  isPendingPickup,
  isRTO,
} from '../lib/mappers';
import type { Order, OrderStatusEvent } from '../lib/types';

interface OrderTrackingTimelineProps {
  order: Order;
  history?: OrderStatusEvent[];
  loading?: boolean;
  isFetching?: boolean;
  onRefresh?: () => void;
  onSyncTracking?: () => Promise<void>;
  syncing?: boolean;
  canSync?: boolean;
}

function getStageIndex(status?: string | null): number {
  const s = (status ?? '').trim().toUpperCase();
  if (!s) return 0;
  if (isDelivered(s)) return 4;
  if (s === 'OUT_FOR_DELIVERY' || s === 'OUT FOR DELIVERY' || s === 'READY_FOR_DELIVERY' || s === 'READY FOR DELIVERY') return 3;
  if (isInTransit(s)) return 2;
  if (s === 'MANIFESTED' || s === 'PICKUP_SCHEDULED' || s === 'AWB_ASSIGNED' || s === 'AWAITING_PICKUP' || s === 'AWAITING PICKUP' || s === 'READY_FOR_PICKUP') return 1;
  return 0;
}

function formatEventTime(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const OrderTrackingTimeline: React.FC<OrderTrackingTimelineProps> = ({
  order,
  history,
  loading = false,
  isFetching = false,
  onRefresh,
  onSyncTracking,
  syncing = false,
  canSync = false,
}) => {
  const [copiedAwb, setCopiedAwb] = useState(false);

  const events = useMemo(() => {
    const raw = history && history.length > 0 ? history : buildOrderMilestones(order);
    return [...raw].sort((a, b) => {
      const ta = new Date(a.timestamp).getTime();
      const tb = new Date(b.timestamp).getTime();
      if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
      return tb - ta;
    });
  }, [history, order]);

  const currentStatus = (order.status ?? 'PENDING').toUpperCase();
  const exceptionState = isNDR(currentStatus) || isRTO(currentStatus) || currentStatus.includes('CANCEL');
  const stageIdx = getStageIndex(currentStatus);
  const trackingUrl = getCourierTrackingUrl(order.courierPartner, order.awbNumber, order.trackingUrl);

  const steps = [
    { key: 'booked', label: 'Booked', icon: Package },
    { key: 'pickup', label: 'Pending Pickup', icon: Clock },
    { key: 'transit', label: 'In Transit', icon: Truck },
    { key: 'ofd', label: 'Out for Delivery', icon: MapPin },
    { key: 'delivered', label: 'Delivered', icon: CheckCircle2 },
  ];

  const handleCopyAwb = async () => {
    if (!order.awbNumber) return;
    try {
      await navigator.clipboard.writeText(order.awbNumber);
      setCopiedAwb(true);
      window.setTimeout(() => setCopiedAwb(false), 1800);
    } catch {
      setCopiedAwb(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-bold text-[#111827]">Shipment Tracking</h2>
            <span className="text-xs font-semibold text-[#3B82F6]">
              · {formatStatusLabel(order.status)}
            </span>
          </div>
          <p className="text-xs text-[#6B7280] mt-1">
            {order.pickupLocation || 'Origin Warehouse'} → {order.receiverCity || 'Destination'}
            {order.receiverPincode ? ` (${order.receiverPincode})` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="min-h-[38px] px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] flex items-center gap-1.5 hover:bg-[#F5F6FA]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
          {canSync && onSyncTracking && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void onSyncTracking()}
              className="min-h-[38px] px-3 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#2563EB] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync Courier'}
            </button>
          )}
          {trackingUrl && (
            <a
              href={trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] text-xs font-semibold text-[#3B82F6] flex items-center gap-1.5 hover:bg-white"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Carrier Portal
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-[#F5F6FA] border border-[#E5E7EB] p-3.5">
        <div>
          <p className="text-[11px] text-[#6B7280]">AWB Number</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="font-mono text-xs font-bold text-[#111827] truncate">
              {order.awbNumber || 'Pending AWB'}
            </span>
            {order.awbNumber && (
              <button
                type="button"
                onClick={() => void handleCopyAwb()}
                aria-label="Copy AWB number"
                className="text-[#3B82F6] hover:text-[#2563EB] shrink-0"
              >
                {copiedAwb ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>
        <div>
          <p className="text-[11px] text-[#6B7280]">Courier Partner</p>
          <p className="text-xs font-semibold text-[#111827] mt-0.5 truncate">
            {order.courierPartner || 'Unassigned'}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <p className="text-[11px] text-[#6B7280]">Expected Delivery</p>
          <p className="text-xs font-semibold text-[#111827] mt-0.5">
            {order.expectedDelivery
              ? formatDate(order.expectedDelivery)
              : isDelivered(currentStatus) && order.deliveredAt
              ? `Delivered ${formatDate(order.deliveredAt)}`
              : isPendingPickup(currentStatus)
              ? 'Awaiting courier pickup'
              : 'In carrier schedule'}
          </p>
        </div>
      </div>

      {exceptionState ? (
        <div
          className={`rounded-xl border px-3.5 py-3 flex items-center gap-2.5 text-xs font-semibold ${
            isNDR(currentStatus)
              ? 'bg-[#DC2626]/5 border-[#DC2626]/30 text-[#DC2626]'
              : isRTO(currentStatus)
              ? 'bg-[#F59E0B]/5 border-[#F59E0B]/30 text-[#F59E0B]'
              : 'bg-[#F5F6FA] border-[#E5E7EB] text-[#6B7280]'
          }`}
        >
          {isRTO(currentStatus) ? (
            <RotateCcw className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>
            Current State: {formatStatusLabel(order.status)}
            {isNDR(currentStatus)
              ? ' — Delivery attempt failed, follow up with receiver.'
              : isRTO(currentStatus)
              ? ' — Shipment returning to origin warehouse.'
              : ' — Shipment cancelled.'}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-1.5">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            const done = idx <= stageIdx;
            const current = idx === stageIdx;
            return (
              <div key={step.key} className="flex flex-col items-center text-center">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center border transition ${
                    current
                      ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                      : done
                      ? 'bg-[#16A34A]/10 border-[#16A34A]/40 text-[#16A34A]'
                      : 'bg-[#F5F6FA] border-[#E5E7EB] text-[#6B7280]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span
                  className={`text-[10px] mt-1.5 leading-tight font-semibold ${
                    current ? 'text-[#3B82F6]' : done ? 'text-[#111827]' : 'text-[#6B7280]'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-2.5 pt-2 border-t border-[#E5E7EB]">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#6B7280]">Tracking Events</p>
          <span className="text-[11px] font-mono text-[#6B7280]">{events.length} updates</span>
        </div>

        {loading ? (
          <p className="text-xs text-[#6B7280] py-2">Loading courier scan history...</p>
        ) : (
          <div className="space-y-3 pt-1">
            {events.map((evt, idx) => {
              const latest = idx === 0;
              return (
                <div key={evt.id} className="flex items-start gap-3">
                  <div className="flex flex-col items-center pt-1">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        latest ? 'bg-[#3B82F6]' : 'bg-[#D1D5DB]'
                      }`}
                    />
                    {idx < events.length - 1 && (
                      <span className="w-px h-7 bg-[#E5E7EB] mt-1" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`text-xs font-semibold ${latest ? 'text-[#111827]' : 'text-[#374151]'}`}>
                        {formatStatusLabel(evt.status)}
                      </p>
                      <span className="font-mono text-[11px] text-[#6B7280]">
                        {formatEventTime(evt.timestamp)}
                      </span>
                    </div>
                    {(evt.reason || evt.location || evt.sourceLabel) && (
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        {[evt.reason, evt.location, evt.sourceLabel].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
