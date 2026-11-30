import React from 'react';
import { useAuth } from '../lib/auth-store';
import { encodeCode128 } from '../lib/barcode';
import {
  DEFAULT_LABEL_PREFS,
  maskPhoneNumber,
  type LabelPrefsState,
} from '../lib/label-prefs';
import { calculateGstBreakdown, formatCurrency, formatDate, isCOD } from '../lib/mappers';
import { resolveOrderGstRate } from '../lib/order-gst-store';
import type { MerchantProfile, Order, WarehouseLocation } from '../lib/types';

export type DocumentPrintMode = 'clubbed' | 'label' | 'invoice';

interface ShippingLabelCardProps {
  order: Order;
  companyName?: string;
  includeInvoice?: boolean;
  mode?: DocumentPrintMode;
  sellerProfile?: Partial<MerchantProfile> | null;
  warehouse?: WarehouseLocation | null;
  labelPrefs?: LabelPrefsState;
  gstRatePercent?: number;
}

const Code128Svg: React.FC<{ value: string; heightClass?: string; label: string }> = ({
  value,
  heightClass = 'h-12',
  label,
}) => {
  const encoded = encodeCode128(value);
  return (
    <svg
      viewBox={`0 0 ${encoded.totalModules} 44`}
      preserveAspectRatio="none"
      className={`w-full ${heightClass} bg-white`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
    >
      <rect x={0} y={0} width={encoded.totalModules} height={44} fill="#FFFFFF" />
      {encoded.bars.map((bar, index) => (
        <rect key={index} x={bar.x} y={2} width={bar.w} height={40} fill="#111827" />
      ))}
    </svg>
  );
};

export const ShippingLabelCard: React.FC<ShippingLabelCardProps> = ({
  order,
  companyName,
  includeInvoice = false,
  mode,
  sellerProfile,
  warehouse,
  labelPrefs,
  gstRatePercent,
}) => {
  const { userId } = useAuth();
  const prefs = labelPrefs ?? DEFAULT_LABEL_PREFS;
  const effectiveMode: DocumentPrintMode = mode ?? (includeInvoice ? 'clubbed' : 'label');
  const showLabel = effectiveMode === 'label' || effectiveMode === 'clubbed';
  const showInvoice = effectiveMode === 'invoice' || effectiveMode === 'clubbed';

  const courierName = (order.courierPartner || 'SwiftShip Express').trim();
  const hasAwb = Boolean(order.awbNumber && order.awbNumber.trim());
  const primaryCode = (order.awbNumber || order.orderNumber || 'SWIFTSHIP').replace(/\s+/g, '');
  const orderCode = (order.orderNumber || order.id || 'ORDER').replace(/\s+/g, '');

  const effectiveGstPercent =
    typeof gstRatePercent === 'number' ? gstRatePercent : resolveOrderGstRate(order, userId);
  const gstDecimal = effectiveGstPercent / 100;
  const gst = calculateGstBreakdown(order.orderAmount, gstDecimal);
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

  const buyerPhoneText = prefs.hideCustomerPhone
    ? maskPhoneNumber(order.receiverPhone)
    : order.receiverPhone || '—';
  const rawShipperPhone = warehouse?.phone || sellerProfile?.phone || '';
  const shipperPhoneText = !prefs.displayShipperPhone
    ? ''
    : prefs.hideShipperPhone
    ? maskPhoneNumber(rawShipperPhone)
    : rawShipperPhone;

  const lineItems =
    order.items && order.items.length > 0
      ? order.items
      : [
          {
            name: order.itemName || 'Parcel Shipment',
            quantity: order.itemQuantity || 1,
            price: order.orderAmount,
            weight: order.weight,
          },
        ];

  return (
    <div className="rounded-xl border-2 border-[#111827] bg-white p-4 space-y-3 text-[#111827] break-inside-avoid print:break-after-page">
      {showLabel && (
        <>
          <div className="flex items-start justify-between gap-3 border-b-2 border-[#111827] pb-2.5">
            <div className="min-w-0">
              <p className="text-sm font-extrabold uppercase tracking-wide text-[#111827]">
                {courierName}
              </p>
              <p className="text-[11px] font-mono text-[#374151] mt-0.5">
                {order.receiverPincode ? `DEST PIN: ${order.receiverPincode} · ` : ''}
                {formatDate(order.createdAt)}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-mono text-sm font-extrabold">
                {isCOD(order.paymentMethod) ? 'COD' : 'PREPAID'}
              </p>
              {isCOD(order.paymentMethod) ? (
                <p className="font-mono text-xs font-bold tabular-nums">
                  Collect {formatCurrency(order.codAmount || order.orderAmount)}
                </p>
              ) : prefs.displayOrderValue ? (
                <p className="font-mono text-[11px] font-semibold text-[#4B5563] tabular-nums">
                  Val: {formatCurrency(order.orderAmount)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">DELIVER TO</p>
              <p className="text-sm font-bold mt-0.5">{order.receiverName}</p>
              <p className="text-xs leading-relaxed">
                {order.receiverAddress || 'Address on file'}
                {order.receiverCity ? `, ${order.receiverCity}` : ''}
                {order.receiverState ? `, ${order.receiverState}` : ''}
                {order.receiverPincode ? ` - ${order.receiverPincode}` : ''}
              </p>
              <p className="font-mono text-xs mt-0.5">Ph: {buyerPhoneText}</p>
            </div>

            <div className="sm:border-l sm:border-[#E5E7EB] sm:pl-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                SHIP FROM (RTO ADDRESS)
              </p>
              <p className="text-xs font-bold mt-0.5">{sellerName}</p>
              <p className="text-[11px] text-[#4B5563] leading-relaxed">{sellerAddress}</p>
              {shipperPhoneText ? (
                <p className="font-mono text-[11px] mt-0.5">Ph: {shipperPhoneText}</p>
              ) : null}
              {prefs.displaySupportInfo && sellerProfile?.email ? (
                <p className="text-[10px] text-[#6B7280] mt-0.5 truncate">
                  Support: {sellerProfile.email}
                </p>
              ) : null}
            </div>
          </div>

          {/* Primary Scannable Code 128 AWB Barcode + Courier Name */}
          <div className="border-t border-b border-[#111827] py-2.5 px-2 flex flex-col items-center bg-white">
            <div className="w-full flex items-center justify-between gap-2 text-[11px] font-bold mb-1.5">
              <span className="uppercase tracking-wide text-[#111827] truncate">
                {courierName}
              </span>
              <span className="font-mono text-[#111827] shrink-0">
                {hasAwb ? `AWB: ${primaryCode}` : `ORDER REF: ${primaryCode}`}
              </span>
            </div>
            <div className="w-full max-w-[300px]">
              <Code128Svg
                value={primaryCode}
                heightClass="h-12"
                label={`${courierName} ${hasAwb ? 'AWB' : 'Order'} Code 128 barcode for ${primaryCode}`}
              />
            </div>
            <p className="font-mono text-xs font-bold tracking-wider mt-1 text-center">
              {courierName.toUpperCase()} · {hasAwb ? `AWB ${primaryCode}` : `ORD ${primaryCode}`}
            </p>
          </div>

          {/* Order Reference + Secondary Order ID Barcode (when AWB is assigned) & Dimensions */}
          <div className="grid grid-cols-3 gap-2 text-xs items-center">
            <div>
              <p className="text-[11px] text-[#6B7280]">Order ID</p>
              <p className="font-mono font-semibold tabular-nums truncate">{order.orderNumber}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#6B7280]">Weight / Qty</p>
              <p className="font-mono font-semibold tabular-nums">
                {order.weight} kg · {order.itemQuantity || 1}u
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#6B7280]">
                {prefs.displayOrderValue ? 'Order Value' : 'Pickup Hub'}
              </p>
              <p className="font-mono font-semibold tabular-nums truncate">
                {prefs.displayOrderValue
                  ? formatCurrency(order.orderAmount)
                  : order.pickupLocation || warehouse?.name || sellerName}
              </p>
            </div>
          </div>

          {hasAwb && orderCode !== primaryCode && (
            <div className="border-t border-[#E5E7EB] pt-2 flex items-center justify-between gap-3">
              <div className="text-[11px] text-[#4B5563] min-w-0">
                <p className="font-semibold text-[#111827]">Order Ref: {order.orderNumber}</p>
                <p className="truncate">
                  Hub: {order.pickupLocation || warehouse?.name || sellerName}
                </p>
              </div>
              <div className="w-36 shrink-0">
                <Code128Svg
                  value={orderCode}
                  heightClass="h-7"
                  label={`Order ID Code 128 barcode for ${orderCode}`}
                />
              </div>
            </div>
          )}

          {/* SKU / Item Details */}
          <div className="border-t border-[#E5E7EB] pt-2 text-[11px]">
            {prefs.hideProductName ? (
              <p className="text-[#6B7280]">
                Contents: Discreet Package ({order.itemQuantity || 1} item(s))
              </p>
            ) : (
              <div className="space-y-0.5">
                <p className="font-semibold text-[#6B7280]">ITEM / SKU DETAILS</p>
                {lineItems.slice(0, prefs.format === 'thermal_standard' ? 2 : 5).map((it, idx) => (
                  <p key={`${it.name}-${idx}`} className="text-[#111827] truncate">
                    {it.name} × {it.quantity}
                    {it.sku ? ` (SKU: ${it.sku})` : ''}
                  </p>
                ))}
                {lineItems.length > (prefs.format === 'thermal_standard' ? 2 : 5) && (
                  <p className="text-[#6B7280]">
                    +{lineItems.length - (prefs.format === 'thermal_standard' ? 2 : 5)} more item(s)
                  </p>
                )}
              </div>
            )}
            <p className="text-[10px] text-[#6B7280] mt-1.5">
              If undelivered, please return to the SHIP FROM (RTO) address above.
            </p>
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
              <p className="font-bold text-xs uppercase tracking-wide">
                {gst.ratePercent === 0
                  ? `BILL OF SUPPLY · INV-${order.orderNumber} (0% GST)`
                  : `TAX INVOICE (${gst.ratePercent}% GST) · INV-${order.orderNumber}`}
              </p>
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
              {order.receiverPhone ? <p className="font-mono mt-0.5">Ph: {buyerPhoneText}</p> : null}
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
                    {formatCurrency(calculateGstBreakdown(it.price * it.quantity, gstDecimal).baseAmount)}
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
            {gst.ratePercent === 0 ? (
              <div className="flex justify-between text-[#6B7280]">
                <span>GST (Exempt / Nil)</span>
                <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(0)}</span>
              </div>
            ) : isInterState ? (
              <div className="flex justify-between text-[#6B7280]">
                <span>IGST ({gst.ratePercent}%)</span>
                <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(gst.totalTax)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-[#6B7280]">
                  <span>CGST ({gst.halfRatePercent}%)</span>
                  <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(gst.cgst)}</span>
                </div>
                <div className="flex justify-between text-[#6B7280]">
                  <span>SGST ({gst.halfRatePercent}%)</span>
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
