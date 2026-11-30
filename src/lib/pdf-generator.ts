import { jsPDF } from 'jspdf';
import type { DocumentPrintMode } from '../components/ShippingLabelCard';
import { encodeCode128 } from './barcode';
import {
  DEFAULT_LABEL_PREFS,
  maskPhoneNumber,
  type LabelPrefsState,
} from './label-prefs';
import { calculateGstBreakdown, formatDate, isCOD } from './mappers';
import { resolveOrderGstRate } from './order-gst-store';
import type { MerchantProfile, Order, WarehouseLocation } from './types';

function formatInrPlain(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `Rs. ${safe.toFixed(2)}`;
}

function drawCode128Barcode(
  doc: jsPDF,
  value: string,
  x: number,
  y: number,
  maxWidth: number,
  height: number
) {
  const encoded = encodeCode128(value);
  const moduleWidth = maxWidth / encoded.totalModules;
  const renderedWidth = encoded.totalModules * moduleWidth;
  const originX = x + Math.max(0, (maxWidth - renderedWidth) / 2);

  // Pure white quiet-zone background for crisp optical scanning
  doc.setFillColor(255, 255, 255);
  doc.rect(originX, y, renderedWidth, height, 'F');

  doc.setFillColor(17, 24, 39);
  for (const bar of encoded.bars) {
    doc.rect(originX + bar.x * moduleWidth, y, bar.w * moduleWidth, height, 'F');
  }
}

function drawLabelBlock(
  doc: jsPDF,
  order: Order,
  sellerName: string,
  sellerAddress: string,
  sellerPhone: string,
  supportEmail: string,
  prefs: LabelPrefsState,
  x: number,
  y: number,
  width: number
): number {
  const pad = 4;
  const innerW = width - pad * 2;
  let cy = y + pad;

  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.5);

  const cod = isCOD(order.paymentMethod);
  const courierName = (order.courierPartner || 'SWIFTSHIP EXPRESS').trim();
  const hasAwb = Boolean(order.awbNumber && order.awbNumber.trim());
  const primaryCode = (order.awbNumber || order.orderNumber || 'SWIFTSHIP').replace(/\s+/g, '');
  const orderCode = (order.orderNumber || order.id || 'ORDER').replace(/\s+/g, '');

  // Header: Courier Name + Destination Routing Pin | COD / PREPAID
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(17, 24, 39);
  doc.text(courierName.toUpperCase(), x + pad, cy + 3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const destPinLine = [
    order.receiverPincode ? `DEST PIN: ${order.receiverPincode}` : '',
    formatDate(order.createdAt),
  ]
    .filter(Boolean)
    .join('  |  ');
  doc.text(destPinLine, x + pad, cy + 7.4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(cod ? 'COD' : 'PREPAID', x + width - pad, cy + 3, { align: 'right' });
  if (cod) {
    doc.setFontSize(8);
    doc.text(`Collect ${formatInrPlain(order.codAmount || order.orderAmount)}`, x + width - pad, cy + 7.4, {
      align: 'right',
    });
  } else if (prefs.displayOrderValue) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Val: ${formatInrPlain(order.orderAmount)}`, x + width - pad, cy + 7.4, { align: 'right' });
  }

  cy += 10.5;
  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 4;

  // Two columns: Deliver To & Ship From (RTO)
  const colW = innerW * 0.52;
  const rightX = x + pad + colW + 4;
  const rightW = innerW - colW - 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.text('DELIVER TO', x + pad, cy);
  doc.text('SHIP FROM (RTO ADDRESS)', rightX, cy);
  cy += 3.8;

  const buyerPhoneText = prefs.hideCustomerPhone
    ? maskPhoneNumber(order.receiverPhone)
    : order.receiverPhone || '-';
  const shipperPhoneText = !prefs.displayShipperPhone
    ? ''
    : prefs.hideShipperPhone
    ? maskPhoneNumber(sellerPhone)
    : sellerPhone;

  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(order.receiverName || 'Customer', x + pad, cy);
  doc.setFontSize(8);
  doc.text(sellerName, rightX, cy);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const toAddr = [
    order.receiverAddress || 'Address on file',
    [order.receiverCity, order.receiverState, order.receiverPincode].filter(Boolean).join(', '),
    `Ph: ${buyerPhoneText}`,
  ].join('\n');
  const fromAddr = [
    sellerAddress,
    shipperPhoneText ? `Ph: ${shipperPhoneText}` : '',
    prefs.displaySupportInfo && supportEmail ? `Support: ${supportEmail}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const toLines = doc.splitTextToSize(toAddr, colW) as string[];
  const fromLines = doc.splitTextToSize(fromAddr, rightW) as string[];
  doc.text(toLines, x + pad, cy + 3.6);
  doc.text(fromLines, rightX, cy + 3.6);

  const addrHeight = Math.max(toLines.length, fromLines.length) * 3.4 + 4.8;
  cy += addrHeight;

  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.35);
  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 3.5;

  // Primary Scannable Code 128 AWB Barcode + Courier Name alongside AWB
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(17, 24, 39);
  doc.text(courierName.toUpperCase(), x + pad, cy);
  doc.setFont('courier', 'bold');
  doc.text(hasAwb ? `AWB: ${primaryCode}` : `ORDER REF: ${primaryCode}`, x + width - pad, cy, {
    align: 'right',
  });
  cy += 2;

  drawCode128Barcode(doc, primaryCode, x + pad + 2, cy, innerW - 4, 12);
  cy += 15.2;

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(17, 24, 39);
  doc.text(
    `${courierName.toUpperCase()}  |  ${hasAwb ? `AWB: ${primaryCode}` : `ORD: ${primaryCode}`}`,
    x + width / 2,
    cy,
    { align: 'center' }
  );
  cy += 3;

  doc.setDrawColor(229, 231, 235);
  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 3.8;

  // Weight, Order ID & Optional Order ID Barcode
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const valPart = prefs.displayOrderValue ? `  |  Value: ${formatInrPlain(order.orderAmount)}` : '';
  doc.text(
    `Wt: ${order.weight} kg  |  Qty: ${order.itemQuantity || 1}${valPart}`,
    x + pad,
    cy
  );
  cy += 3.5;

  if (hasAwb && orderCode !== primaryCode) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.text(`Order ID: ${order.orderNumber}`, x + pad, cy + 3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(`Hub: ${order.pickupLocation || sellerName}`, x + pad, cy + 6.8);

    const miniW = Math.min(40, innerW * 0.45);
    drawCode128Barcode(doc, orderCode, x + width - pad - miniW, cy, miniW, 7.5);
    cy += 10.2;
  } else {
    doc.text(`Order ID: ${order.orderNumber}  |  Hub: ${order.pickupLocation || sellerName}`, x + pad, cy);
    cy += 3.8;
  }

  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 3.6;

  // Package / SKU footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  if (prefs.hideProductName) {
    doc.text(`Contents: Discreet Package (${order.itemQuantity || 1} item(s))`, x + pad, cy);
  } else {
    const itemsText =
      order.items && order.items.length > 0
        ? order.items
            .slice(0, prefs.format === 'thermal_standard' ? 2 : 5)
            .map((i) => `${i.name} x${i.quantity}${i.sku ? ` (${i.sku})` : ''}`)
            .join(', ')
        : `${order.itemName || 'Parcel'} x${order.itemQuantity || 1}`;
    const wrappedItems = doc.splitTextToSize(`Items: ${itemsText}`, innerW) as string[];
    const maxItemLines = prefs.format === 'thermal_standard' ? 2 : 3;
    doc.text(wrappedItems.slice(0, maxItemLines), x + pad, cy);
    cy += Math.min(wrappedItems.length, maxItemLines) * 3.3;
  }
  cy += 3.4;

  doc.setFontSize(6.6);
  doc.setTextColor(107, 114, 128);
  doc.text('If undelivered, please return to the SHIP FROM (RTO) address above.', x + pad, cy);
  cy += pad + 0.5;

  // Outer label border
  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.5);
  doc.rect(x, y, width, cy - y);

  return cy;
}

function drawInvoiceBlock(
  doc: jsPDF,
  order: Order,
  sellerName: string,
  sellerGstin: string,
  sellerAddress: string,
  sellerState: string,
  prefs: LabelPrefsState,
  gstRatePercent: number,
  x: number,
  y: number,
  width: number
): number {
  const pad = 4;
  const innerW = width - pad * 2;
  let cy = y + pad;
  const gstDecimal = gstRatePercent / 100;
  const gst = calculateGstBreakdown(order.orderAmount, gstDecimal);
  const receiverState = (order.receiverState || '').trim().toLowerCase();
  const isInterState = Boolean(sellerState && receiverState && sellerState.toLowerCase() !== receiverState);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 24, 39);
  doc.text(
    gst.ratePercent === 0 ? 'BILL OF SUPPLY (0% GST)' : `TAX INVOICE (${gst.ratePercent}% GST)`,
    x + pad,
    cy + 3
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(75, 85, 99);
  doc.text(`Invoice #: INV-${order.orderNumber}  |  Date: ${formatDate(order.createdAt)}`, x + pad, cy + 7.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(17, 24, 39);
  doc.text(`Order ${order.orderNumber}`, x + width - pad, cy + 3, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Place of Supply: ${order.receiverState || order.receiverCity || 'India'}`, x + width - pad, cy + 7.2, {
    align: 'right',
  });

  cy += 10;
  doc.setDrawColor(229, 231, 235);
  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 4;

  const colW = innerW * 0.48;
  const rightX = x + pad + colW + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.text('SELLER / CONSIGNOR', x + pad, cy);
  doc.text('BUYER / CONSIGNEE', rightX, cy);
  cy += 3.8;

  doc.setTextColor(17, 24, 39);
  doc.setFontSize(8);
  doc.text(sellerName, x + pad, cy);
  doc.text(order.receiverName || 'Customer', rightX, cy);

  const buyerPhoneText = prefs.hideCustomerPhone
    ? maskPhoneNumber(order.receiverPhone)
    : order.receiverPhone || '-';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const sellerInfo = [sellerGstin ? `GSTIN: ${sellerGstin}` : '', sellerAddress].filter(Boolean).join('\n');
  const buyerInfo = [
    order.receiverAddress || '',
    [order.receiverCity, order.receiverState, order.receiverPincode].filter(Boolean).join(', '),
    `Ph: ${buyerPhoneText}`,
  ]
    .filter(Boolean)
    .join('\n');

  const sLines = doc.splitTextToSize(sellerInfo, colW) as string[];
  const bLines = doc.splitTextToSize(buyerInfo, colW) as string[];
  doc.text(sLines, x + pad, cy + 3.6);
  doc.text(bLines, rightX, cy + 3.6);
  cy += Math.max(sLines.length, bLines.length) * 3.5 + 5;

  // Item table header
  doc.setFillColor(245, 246, 250);
  doc.rect(x + pad, cy, innerW, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('Item Description', x + pad + 2, cy + 4);
  doc.text('Qty', x + pad + innerW * 0.62, cy + 4, { align: 'right' });
  doc.text('Taxable', x + pad + innerW * 0.8, cy + 4, { align: 'right' });
  doc.text('Total', x + pad + innerW - 2, cy + 4, { align: 'right' });
  cy += 7.5;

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

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  for (const item of lineItems) {
    const lineGross = (item.price || 0) * (item.quantity || 1) || order.orderAmount;
    const lineGst = calculateGstBreakdown(lineGross, gstDecimal);
    const label = item.name.length > 42 ? `${item.name.slice(0, 39)}...` : item.name;
    doc.text(label, x + pad + 2, cy + 2.5);
    doc.text(String(item.quantity || 1), x + pad + innerW * 0.62, cy + 2.5, { align: 'right' });
    doc.text(formatInrPlain(lineGst.baseAmount), x + pad + innerW * 0.8, cy + 2.5, { align: 'right' });
    doc.text(formatInrPlain(lineGst.grandTotal), x + pad + innerW - 2, cy + 2.5, { align: 'right' });
    cy += 5;
  }

  cy += 1.5;
  doc.setDrawColor(229, 231, 235);
  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 4;

  // Totals
  doc.setFontSize(7.5);
  doc.text('Taxable Value', x + pad + 2, cy);
  doc.text(formatInrPlain(gst.baseAmount), x + width - pad - 2, cy, { align: 'right' });
  cy += 4;

  if (gst.ratePercent === 0) {
    doc.text('GST (Exempt / Nil)', x + pad + 2, cy);
    doc.text(formatInrPlain(0), x + width - pad - 2, cy, { align: 'right' });
    cy += 4;
  } else if (isInterState) {
    doc.text(`IGST (${gst.ratePercent}%)`, x + pad + 2, cy);
    doc.text(formatInrPlain(gst.totalTax), x + width - pad - 2, cy, { align: 'right' });
    cy += 4;
  } else {
    doc.text(`CGST (${gst.halfRatePercent}%)`, x + pad + 2, cy);
    doc.text(formatInrPlain(gst.cgst), x + width - pad - 2, cy, { align: 'right' });
    cy += 4;
    doc.text(`SGST (${gst.halfRatePercent}%)`, x + pad + 2, cy);
    doc.text(formatInrPlain(gst.sgst), x + width - pad - 2, cy, { align: 'right' });
    cy += 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(gst.ratePercent === 0 ? 'Grand Total' : 'Grand Total (Incl. GST)', x + pad + 2, cy + 1);
  doc.text(formatInrPlain(gst.grandTotal), x + width - pad - 2, cy + 1, { align: 'right' });
  cy += pad + 3;

  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.4);
  doc.rect(x, y, width, cy - y);

  return cy;
}

export interface PdfGenerationResult {
  filename: string;
  blobUrl: string;
  save: () => void;
}

export function buildOrdersDocumentPdf(
  orders: Order[],
  options: {
    mode: DocumentPrintMode;
    companyName?: string;
    sellerProfile?: Partial<MerchantProfile> | null;
    warehouses: WarehouseLocation[];
    labelPrefs?: LabelPrefsState;
    userId?: string;
    gstRatePercent?: number;
  }
): PdfGenerationResult {
  const { mode, companyName, sellerProfile, warehouses, labelPrefs, userId, gstRatePercent } = options;
  const prefs = labelPrefs ?? DEFAULT_LABEL_PREFS;
  const isThermalLabel = mode === 'label' && prefs.format !== 'desktop';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: isThermalLabel ? [101.6, 152.4] : 'a4',
  });

  orders.forEach((order, index) => {
    if (index > 0) {
      doc.addPage(isThermalLabel ? [101.6, 152.4] : 'a4', 'portrait');
    }

    const wh =
      warehouses.find((w) => w.name.toLowerCase() === (order.pickupLocation || '').toLowerCase()) ??
      warehouses.find((w) => w.isDefault) ??
      warehouses[0] ??
      null;

    const sellerName = sellerProfile?.companyName || companyName || order.pickupLocation || 'SwiftShip Merchant';
    const sellerGstin = sellerProfile?.gstNumber || '';
    const sellerAddress =
      [
        wh?.address || sellerProfile?.address,
        wh?.city || sellerProfile?.city,
        wh?.state || sellerProfile?.state,
        wh?.pincode || sellerProfile?.pincode,
      ]
        .filter(Boolean)
        .join(', ') ||
      order.pickupLocation ||
      'Registered Pickup Warehouse';
    const sellerPhone = wh?.phone || sellerProfile?.phone || '';
    const sellerState = wh?.state || sellerProfile?.state || '';
    const supportEmail = sellerProfile?.email || '';

    const orderGstRate =
      typeof gstRatePercent === 'number' ? gstRatePercent : resolveOrderGstRate(order, userId);

    if (mode === 'label') {
      if (isThermalLabel) {
        drawLabelBlock(
          doc,
          order,
          sellerName,
          sellerAddress,
          sellerPhone,
          supportEmail,
          prefs,
          4,
          4,
          93.6
        );
      } else {
        drawLabelBlock(
          doc,
          order,
          sellerName,
          sellerAddress,
          sellerPhone,
          supportEmail,
          prefs,
          12,
          12,
          186
        );
      }
    } else if (mode === 'invoice') {
      drawInvoiceBlock(
        doc,
        order,
        sellerName,
        sellerGstin,
        sellerAddress,
        sellerState,
        prefs,
        orderGstRate,
        12,
        12,
        186
      );
    } else {
      const labelBottom = drawLabelBlock(
        doc,
        order,
        sellerName,
        sellerAddress,
        sellerPhone,
        supportEmail,
        prefs,
        12,
        10,
        186
      );
      doc.setDrawColor(156, 163, 175);
      doc.setLineDashPattern([2, 2], 0);
      doc.line(12, labelBottom + 5, 198, labelBottom + 5);
      doc.setLineDashPattern([], 0);
      drawInvoiceBlock(
        doc,
        order,
        sellerName,
        sellerGstin,
        sellerAddress,
        sellerState,
        prefs,
        orderGstRate,
        12,
        labelBottom + 10,
        186
      );
    }
  });

  const prefix =
    mode === 'clubbed' ? 'SwiftShip-Clubbed' : mode === 'invoice' ? 'SwiftShip-GST-Invoice' : 'SwiftShip-Labels';
  const suffix = orders.length === 1 ? orders[0].orderNumber : `${orders.length}-Orders`;
  const filename = `${prefix}-${suffix}.pdf`.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);

  return {
    filename,
    blobUrl,
    save: () => {
      doc.save(filename);
    },
  };
}
