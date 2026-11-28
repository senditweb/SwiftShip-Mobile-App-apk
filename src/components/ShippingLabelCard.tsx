import React from 'react';
import { calculateGstBreakdown, formatCurrency, formatDate, isCOD } from '../lib/mappers';
import type { MerchantProfile, Order, WarehouseLocation } from '../lib/types';

export type DocumentPrintMode = 'clubbed' | 'label' | 'invoice';

interface ShippingLabelCardProps {
  order: Order;
  companyName?: string;
  includeInvoice?: boolean;
  mode?: DocumentPrintMode;
  sellerProfile?: Partial<MerchantProfile> | null;
  warehouse?: WarehouseLocation | null;
}

export const ShippingLabelCard: React.FC<ShippingLabelCardProps> = ({
  order,
  companyName,
  includeInvoice = false,
  mode,
  sellerProfile,
  warehouse,
}) => {
  const effectiveMode: DocumentPrintMode = mode ?? (includeInvoice ? 'clubbed' : 'label');
  const showLabel = effectiveMode === 'label' || effectiveMode === 'clubbed';
  const showInvoice = effectiveMode === 'invoice' || effectiveMode === 'clubbed';

  const barcodeSeed = (order.awbNumber || order.orderNumber || 'SWIFTSHIP').replace(/\s+/g, '');
  const barcodeBars = Array.from(barcodeSeed).flatMap((ch, idx) => {
    const code = ch.charCodeAt(0);
    return [
      { w: (code % 3) + 1, gap: ((code + idx) % 2) + 1 },
      { w: ((code >> 2) % 2) + 1, gap: 2 },
    ];
  });

  const gst = calculateGstBreakdown(order.orderAmount);
  const sellerName = sellerProfile?.companyName || companyName || order.pickupLocation || 'SwiftShip Merchant';
  const sellerGstin = sellerProfile?.gstNumber || '';
  const sellerAddress =
    [
      warehouse?.address || sellerProfile?.address,
      warehouse?.city || sellerProfile?.city,
      warehouse?.state || sellerProfile?.state,
      warehouse?.pincode || sellerProfile?.pincode,
    ]
      .filter(Boolean)
      .join(', ') || order.pickupLocation || 'Registered Pickup Warehouse';
  const sellerState = (warehouse?.state || sellerProfile?.state || '').trim().toLowerCase();
  const receiverState = (order.receiverState || '').trim().toLowerCase();
  const isInterState = Boolean(sellerState && receiverState && sellerState !== receiverState);

  return (
    <div className="rounded-xl border-2 border-[#111827] bg-white p-4 space-y-3 text-[#111827] break-inside-avoid print:break-after-page">
      {showLabel && (
        <>
          <div className="flex items-start justify-between border-b border-[#111827] pb-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide">
                {order.courierPartner || 'SwiftShip Express'}
              </p>
              <p className="text-xs text-[#6B7280]">
                Order: <span className="font-mono font-semibold text-[#111827]">{order.orderNumber}</span>
              </p>
              {order.awbNumber ? (
                <p className="text-[11px] font-mono text-[#6B7280]">AWB: {order.awbNumber}</p>
              ) : null}
            </div>
            <div className="text-right">
              <p className="font-mono text-sm font-bold">
                {isCOD(order.paymentMethod) ? 'COD' : 'PREPAID'}
              </p>
              {isCOD(order.paymentMethod) && (
                <p className="font-mono text-xs font-bold tabular-nums">
                  Collect {formatCurrency(order.codAmount || order.orderAmount)}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-semibold text-[#6B7280]">DELIVER TO</p>
              <p className="text-sm font-bold mt-0.5">{order.receiverName}</p>
              <p className="text-xs leading-relaxed">
                {order.receiverAddress || 'Address on file'}
                {order.receiverCity ? `, ${order.receiverCity}` : ''}
                {order.receiverState ? `, ${order.receiverState}` : ''}
                {order.receiverPincode ? ` - ${order.receiverPincode}` : ''}
              </p>
              <p className="font-mono text-xs mt-0.5">Ph: {order.receiverPhone || '—'}</p>
            </div>

            <div className="sm:border-l sm:border-[#E5E7EB] sm:pl-3">
              <p className="text-[11px] font-semibold text-[#6B7280]">SHIP FROM (RETURN ADDRESS)</p>
              <p className="text-xs font-bold mt-0.5">{sellerName}</p>
              <p className="text-[11px] text-[#4B5563] leading-relaxed">{sellerAddress}</p>
              {(warehouse?.phone || sellerProfile?.phone) ? (
                <p className="font-mono text-[11px] mt-0.5">
                  Ph: {warehouse?.phone || sellerProfile?.phone}
                </p>
              ) : null}
            </div>
          </div>

          <div className="border-t border-b border-[#E5E7EB] py-2.5 flex flex-col items-center">
            <svg
              viewBox={`0 0 ${Math.max(120, barcodeBars.length * 4)} 44`}
              className="w-full max-w-xs h-11"
              aria-label={`Barcode for ${barcodeSeed}`}
            >
              {barcodeBars.reduce<{ x: number; nodes: React.ReactNode[] }>(
                (acc, bar, index) => {
                  acc.nodes.push(
                    <rect key={index} x={acc.x} y={2} width={bar.w} height={40} fill="#111827" />
                  );
                  acc.x += bar.w + bar.gap;
                  return acc;
                },
                { x: 4, nodes: [] }
              ).nodes}
            </svg>
            <p className="font-mono text-xs font-bold tracking-widest mt-1">{barcodeSeed}</p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <p className="text-[11px] text-[#6B7280]">Weight</p>
              <p className="font-mono font-semibold tabular-nums">{order.weight} kg</p>
            </div>
            <div>
              <p className="text-[11px] text-[#6B7280]">Quantity</p>
              <p className="font-mono font-semibold tabular-nums">{order.itemQuantity || 1} unit(s)</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#6B7280]">Pickup Hub</p>
              <p className="font-semibold truncate">{order.pickupLocation || warehouse?.name || sellerName}</p>
            </div>
          </div>
        </>
      )}

      {showInvoice && (
        <div
          className={`${
            showLabel ? 'border-t-2 border-dashed border-[#111827] pt-3 mt-2' : ''
          } space-y-2.5 text-xs`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-xs uppercase tracking-wide">TAX INVOICE · INV-{order.orderNumber}</p>
              <p className="text-[11px] font-semibold text-[#111827] mt-0.5">{sellerName}</p>
              <p className="text-[11px] text-[#6B7280]">
                {sellerGstin ? `GSTIN: ${sellerGstin}` : 'GSTIN: Not Provided'} · Place of Supply:{' '}
                {order.receiverState || order.receiverCity || 'India'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-mono text-[11px] font-semibold">{formatDate(order.createdAt)}</p>
              <p className="text-[11px] text-[#6B7280]">
                {isCOD(order.paymentMethod) ? 'COD' : 'PREPAID'}
              </p>
            </div>
          </div>

          {!showLabel && (
            <div className="rounded-lg bg-[#F5F6FA] p-2.5 text-[11px]">
              <p className="font-semibold text-[#6B7280]">BILLED &amp; SHIPPED TO</p>
              <p className="font-bold text-[#111827] mt-0.5">{order.receiverName}</p>
              <p className="text-[#4B5563]">
                {[order.receiverAddress, order.receiverCity, order.receiverState, order.receiverPincode]
                  .filter(Boolean)
                  .join(', ')}
              </p>
              {order.receiverPhone ? <p className="font-mono mt-0.5">Ph: {order.receiverPhone}</p> : null}
            </div>
          )}

          <div className="border-t border-b border-[#E5E7EB] py-2 space-y-1">
            <div className="flex justify-between text-[11px] font-semibold text-[#6B7280] pb-1">
              <span>Item Description</span>
              <span>Taxable Value</span>
            </div>
            {order.items && order.items.length > 0 ? (
              order.items.map((it, idx) => (
                <div key={`${it.name}-${idx}`} className="flex justify-between gap-2">
                  <span className="truncate">
                    {it.name} × {it.quantity}
                    {it.sku ? ` (${it.sku})` : ''}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatCurrency((it.price * it.quantity) / 1.18)}
                  </span>
                </div>
              ))
            ) : (
              <div className="flex justify-between gap-2">
                <span className="truncate">
                  {order.itemName || 'Shipment Parcel'} × {order.itemQuantity || 1}
                </span>
                <span className="font-mono tabular-nums shrink-0">{formatCurrency(gst.baseAmount)}</span>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[#6B7280]">
              <span>Taxable Subtotal</span>
              <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(gst.baseAmount)}</span>
            </div>
            {isInterState ? (
              <div className="flex justify-between text-[#6B7280]">
                <span>IGST (18%)</span>
                <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(gst.totalTax)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-[#6B7280]">
                  <span>CGST (9%)</span>
                  <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(gst.cgst)}</span>
                </div>
                <div className="flex justify-between text-[#6B7280]">
                  <span>SGST (9%)</span>
                  <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(gst.sgst)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between font-bold pt-1.5 border-t border-[#E5E7EB] text-sm">
              <span>Invoice Grand Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(gst.grandTotal)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-[10px] text-[#6B7280]">
            <span>Computer-generated GST Tax Invoice</span>
            <span className="font-semibold text-[#111827]">For {sellerName}</span>
          </div>
        </div>
      )}
    </div>
  );
};
