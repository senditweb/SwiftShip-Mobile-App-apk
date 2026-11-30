import React from 'react';
import { ChevronRight, MapPin, Navigation } from 'lucide-react';
import { OrderStatusLabel } from './StatusText';
import { formatCurrency, formatDate, isCOD } from '../lib/mappers';
import type { Order } from '../lib/types';

interface OrderListItemProps {
  order: Order;
  onSelect: (id: string) => void;
  onTrack: (orderId: string) => void;
}

export const OrderListItem: React.FC<OrderListItemProps> = ({ order, onSelect, onTrack }) => {
  const targetId = order.id || order.orderNumber;
  const isCodOrder = isCOD(order.paymentMethod);
  const amount = isCodOrder ? order.codAmount || order.orderAmount : order.orderAmount;

  return (
    <div
      onClick={() => onSelect(targetId)}
      className="p-3.5 sm:p-4.5 hover:bg-[#F9FAFB] active:bg-[#F3F4F6] transition cursor-pointer group min-w-0"
    >
      {/* Row 1: Order Number, Payment Pill, and Status Badge */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="font-mono text-sm sm:text-base font-bold text-[#111827] tracking-tight truncate min-w-0">
            {order.orderNumber}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase shrink-0 ${
              isCodOrder
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : 'bg-blue-50 text-blue-700 border border-blue-200'
            }`}
          >
            {isCodOrder ? 'COD' : 'PREPAID'}
          </span>
        </div>
        <div className="shrink-0 ml-1">
          <OrderStatusLabel status={order.status} size="xs" />
        </div>
      </div>

      {/* Row 2: Customer Name, Destination, Courier, and Amount */}
      <div className="mt-2 flex items-start justify-between gap-3 min-w-0">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#111827] truncate">
            {order.receiverName || 'Unnamed Customer'}
          </p>
          <div className="flex items-center gap-1.5 text-xs text-[#6B7280] mt-0.5 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
            <span className="truncate max-w-[130px] sm:max-w-[200px]">
              {order.receiverCity || order.receiverState || 'Destination City'}
            </span>
            {order.courierPartner && (
              <>
                <span className="text-[#D1D5DB] shrink-0">·</span>
                <span className="truncate font-medium text-[#4B5563] max-w-[110px] sm:max-w-[180px]">
                  {order.courierPartner}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Amount */}
        <div className="text-right shrink-0">
          <p className="font-mono text-base font-bold text-[#111827] tabular-nums leading-none">
            {formatCurrency(amount)}
          </p>
          <p className="text-[10px] text-[#9CA3AF] font-medium uppercase tracking-wider mt-1">
            {isCodOrder ? 'COD Due' : 'Order Value'}
          </p>
        </div>
      </div>

      {/* Row 3: Date, AWB tag, and Track Action */}
      <div className="mt-2.5 pt-2.5 border-t border-[#F3F4F6] flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-[11px] text-[#6B7280] whitespace-nowrap shrink-0">
            {formatDate(order.createdAt)}
          </span>
          {order.awbNumber ? (
            <>
              <span className="text-[#E5E7EB] shrink-0">·</span>
              <span className="font-mono text-[11px] text-[#4B5563] bg-[#F3F4F6] px-1.5 py-0.5 rounded border border-[#E5E7EB] truncate max-w-[120px] sm:max-w-[180px]">
                AWB: {order.awbNumber}
              </span>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTrack(targetId);
            }}
            aria-label={`Track order ${order.orderNumber}`}
            className="min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-lg border border-[#D1D5DB] bg-white text-xs font-semibold text-[#2563EB] hover:bg-blue-50 hover:border-blue-200 transition flex items-center gap-1.5 shadow-2xs active:scale-[0.98]"
          >
            <Navigation className="w-3 h-3 text-[#2563EB] shrink-0" />
            <span>Track</span>
          </button>
          <div className="w-6 h-6 flex items-center justify-center text-[#9CA3AF] group-hover:text-[#111827] transition shrink-0">
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>
      </div>
    </div>
  );
};
