import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Navigation,
  Package,
  RotateCcw,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  formatStatusLabel,
  isDelivered,
  isInTransit,
  isNDR,
  isPendingPickup,
  isRTO,
} from '../lib/mappers';

interface OrderStatusBadgeProps {
  status: string;
  className?: string;
  size?: 'xs' | 'sm' | 'md';
}

export const OrderStatusLabel: React.FC<OrderStatusBadgeProps> = ({
  status,
  className = '',
  size = 'sm',
}) => {
  const upper = (status ?? '').trim().toUpperCase();

  const iconCls = size === 'xs' ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0';
  const dotCls = size === 'xs' ? 'w-1 h-1 rounded-full shrink-0' : 'w-1.5 h-1.5 rounded-full shrink-0';
  const padCls =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : size === 'md'
      ? 'px-3 py-1 text-xs gap-1.5'
      : 'px-2.5 py-0.5 text-[11px] gap-1.5';

  // 1. Delivered / Completed (Emerald / Green)
  if (isDelivered(status)) {
    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold border shadow-2xs bg-[#ECFDF5] text-[#047857] border-[#A7F3D0] ${padCls} ${className}`}
      >
        <span className={`${dotCls} bg-[#10B981]`} aria-hidden="true" />
        <CheckCircle2 className={iconCls} />
        <span className="whitespace-nowrap">Delivered</span>
      </span>
    );
  }

  // 2. Out for Delivery / In-Transit / Shipped / Picked Up (Indigo / Blue)
  if (isInTransit(status)) {
    const isOutForDelivery =
      upper.includes('OUT_FOR_DELIVERY') || upper.includes('OUT FOR DELIVERY');
    const isPickedUp = upper.includes('PICKED');

    if (isOutForDelivery) {
      return (
        <span
          className={`inline-flex items-center rounded-full font-semibold border shadow-2xs bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE] ${padCls} ${className}`}
        >
          <span className={`${dotCls} bg-[#6366F1] animate-pulse`} aria-hidden="true" />
          <Navigation className={iconCls} />
          <span className="whitespace-nowrap">Out for Delivery</span>
        </span>
      );
    }

    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold border shadow-2xs bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] ${padCls} ${className}`}
      >
        <span className={`${dotCls} bg-[#3B82F6] animate-pulse`} aria-hidden="true" />
        <Truck className={iconCls} />
        <span className="whitespace-nowrap">{isPickedUp ? 'Picked Up' : 'In Transit'}</span>
      </span>
    );
  }

  // 3. Pending Pickup / Booked / Manifested (Amber / Orange)
  if (isPendingPickup(status)) {
    const isManifested = upper.includes('MANIFEST');
    const isBooked = upper.includes('BOOKED');
    const label = isManifested
      ? 'Manifested'
      : isBooked
      ? 'Booked'
      : upper.includes('READY')
      ? 'Ready for Pickup'
      : 'Pending Pickup';

    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold border shadow-2xs bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] ${padCls} ${className}`}
      >
        <span className={`${dotCls} bg-[#F59E0B]`} aria-hidden="true" />
        {isManifested || isBooked ? (
          <Package className={iconCls} />
        ) : (
          <Clock className={iconCls} />
        )}
        <span className="whitespace-nowrap">{label}</span>
      </span>
    );
  }

  // 4. NDR / Failed Attempt (Rose / Red)
  if (isNDR(status)) {
    const label =
      upper.includes('FAILED') || upper.includes('ATTEMPT')
        ? 'Delivery Failed'
        : 'NDR Issue';

    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold border shadow-2xs bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3] ${padCls} ${className}`}
      >
        <span className={`${dotCls} bg-[#F43F5E] animate-pulse`} aria-hidden="true" />
        <AlertCircle className={iconCls} />
        <span className="whitespace-nowrap">{label}</span>
      </span>
    );
  }

  // 5. RTO / Return (Purple / Violet)
  if (isRTO(status)) {
    const label = upper.includes('DELIVERED')
      ? 'RTO Delivered'
      : upper.includes('TRANSIT')
      ? 'RTO In Transit'
      : 'RTO Initiated';

    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold border shadow-2xs bg-[#FAF5FF] text-[#7E22CE] border-[#E9D5FF] ${padCls} ${className}`}
      >
        <span className={`${dotCls} bg-[#A855F7]`} aria-hidden="true" />
        <RotateCcw className={iconCls} />
        <span className="whitespace-nowrap">{label}</span>
      </span>
    );
  }

  // 6. Cancelled / Void (Neutral Zinc / Slate)
  if (upper.includes('CANCEL') || upper.includes('VOID')) {
    return (
      <span
        className={`inline-flex items-center rounded-full font-semibold border shadow-2xs bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7] ${padCls} ${className}`}
      >
        <span className={`${dotCls} bg-[#71717A]`} aria-hidden="true" />
        <XCircle className={iconCls} />
        <span className="whitespace-nowrap">Cancelled</span>
      </span>
    );
  }

  // Fallback default badge
  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold border shadow-2xs bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] ${padCls} ${className}`}
    >
      <span className={`${dotCls} bg-[#64748B]`} aria-hidden="true" />
      <Package className={iconCls} />
      <span className="whitespace-nowrap">{formatStatusLabel(status)}</span>
    </span>
  );
};

// Also export as OrderStatusBadge alias
export const OrderStatusBadge = OrderStatusLabel;
