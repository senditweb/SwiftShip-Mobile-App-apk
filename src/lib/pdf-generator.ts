import { jsPDF } from 'jspdf';
import type { DocumentPrintMode } from '../components/ShippingLabelCard';
import { calculateGstBreakdown, formatDate, isCOD } from './mappers';
import type { MerchantProfile, Order, WarehouseLocation } from './types';

function formatInrPlain(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `Rs. ${safe.toFixed(2)}`;
}

function drawBarcode(doc: jsPDF, seed: string, x: number, y: number, maxWidth: number, height: number) {
  const clean = (seed || 'SWIFTSHIP').replace(/\s+/g, '');
  const bars: Array<{ w: number; gap: number }> = [];
  Array.from(clean).forEach((ch, idx) => {
    const code = ch.charCodeAt(0);
    bars.push({ w: ((code % 3) + 1) * 0.45, gap: (((code + idx) % 2) + 1) * 0.35 });
    bars.push({ w: (((code >> 2) % 2) + 1) * 0.45, gap: 0.6 });
  });
  const totalWidth = bars.reduce((s, b) => s + b.w + b.gap, 0);
  const scale = totalWidth > maxWidth ? maxWidth / totalWidth : 1;
  let cursor = x + Math.max(0, (maxWidth - totalWidth * scale) / 2);
  doc.setFillColor(17, 24, 39);
  for (const b of bars) {
    doc.rect(cursor, y, b.w * scale, height, 'F');
    cursor += (b.w + b.gap) * scale;
  }
}

function drawLabelBlock(
  doc: jsPDF,
  order: Order,
  sellerName: string,
  sellerAddress: string,
  sellerPhone: string,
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

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(17, 24, 39);
  doc.text((order.courierPartner || 'SWIFTSHIP EXPRESS').toUpperCase(), x + pad, cy + 3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Order: ${order.orderNumber}${order.awbNumber ? `  |  AWB: ${order.awbNumber}` : ''}`, x + pad, cy + 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(cod ? 'COD' : 'PREPAID', x + width - pad, cy + 3, { align: 'right' });
  if (cod) {
    doc.setFontSize(8);
    doc.text(`Collect ${formatInrPlain(order.codAmount || order.orderAmount)}`, x + width - pad, cy + 7.5, { align: 'right' });
  }

  cy += 10.5;
  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 4;

  // Two columns: Deliver To & Ship From
  const colW = innerW * 0.52;
  const rightX = x + pad + colW + 4;
  const rightW = innerW - colW - 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.text('DELIVER TO', x + pad, cy);
  doc.text('SHIP FROM (RETURN ADDRESS)', rightX, cy);
  cy += 4;

  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(order.receiverName || 'Customer', x + pad, cy);
  doc.setFontSize(8);
  doc.text(sellerName, rightX, cy);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const toAddr = [
    order.receiverAddress || 'Address on file',
    [order.receiverCity, order.receiverState, order.receiverPincode].filter(Boolean).join(', '),
    `Ph: ${order.receiverPhone || '-'}`,
  ].join('\n');
  const fromAddr = [sellerAddress, sellerPhone ? `Ph: ${sellerPhone}` : ''].filter(Boolean).join('\n');

  const toLines = doc.splitTextToSize(toAddr, colW) as string[];
  const fromLines = doc.splitTextToSize(fromAddr, rightW) as string[];
  doc.text(toLines, x + pad, cy + 3.8);
  doc.text(fromLines, rightX, cy + 3.8);

  const addrHeight = Math.max(toLines.length, fromLines.length) * 3.6 + 5;
  cy += addrHeight;

  doc.setDrawColor(229, 231, 235);
  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 3;

  // Barcode
  const barcodeSeed = (order.awbNumber || order.orderNumber || 'SWIFTSHIP').replace(/\s+/g, '');
  drawBarcode(doc, barcodeSeed, x + pad + 4, cy, innerW - 8, 11);
  cy += 14.5;
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.text(barcodeSeed, x + width / 2, cy, { align: 'center' });
  cy += 3;

  doc.line(x + pad, cy, x + width - pad, cy);
  cy += 4;

  // Package footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const itemsText =
    order.items && order.items.length > 0
      ? order.items.map((i) => `${i.name} x${i.quantity}`).join(', ')
      : `${order.itemName || 'Parcel'} x${order.itemQuantity || 1}`;
  const trimmedItem = itemsText.length > 65 ? `${itemsText.slice(0, 62)}...` : itemsText;
  doc.text(`Wt: ${order.weight} kg  |  Value: ${formatInrPlain(order.orderAmount)}  |  Date: ${formatDate(order.createdAt)}`, x + pad, cy);
  cy += 3.8;
  doc.text(`Items: ${trimmedItem}`, x + pad, cy);
  cy += pad + 1;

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
  x: number,
  y: number,
  width: number
): number {
  const pad = 4;
  const innerW = width - pad * 2;
  let cy = y + pad;
  const gst = calculateGstBreakdown(order.orderAmount);
  const receiverState = (order.receiverState || '').trim().toLowerCase();
  const isInterState = Boolean(sellerState && receiverState && sellerState.toLowerCase() !== receiverState);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 24, 39);
  doc.text('TAX INVOICE (18% GST)', x + pad, cy + 3);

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
  doc.text(`Place of Supply: ${order.receiverState || order.receiverCity || 'India'}`, x + width - pad, cy + 7.2, { align: 'right' });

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

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const sellerInfo = [sellerGstin ? `GSTIN: ${sellerGstin}` : '', sellerAddress].filter(Boolean).join('\n');
  const buyerInfo = [
    order.receiverAddress || '',
    [order.receiverCity, order.receiverState, order.receiverPincode].filter(Boolean).join(', '),
    `Ph: ${order.receiverPhone || '-'}`,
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
    const lineGst = calculateGstBreakdown(lineGross);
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

  if (isInterState) {
    doc.text('IGST (18%)', x + pad + 2, cy);
    doc.text(formatInrPlain(gst.totalTax), x + width - pad - 2, cy, { align: 'right' });
    cy += 4;
  } else {
    doc.text('CGST (9%)', x + pad + 2, cy);
    doc.text(formatInrPlain(gst.cgst), x + width - pad - 2, cy, { align: 'right' });
    cy += 4;
    doc.text('SGST (9%)', x + pad + 2, cy);
    doc.text(formatInrPlain(gst.sgst), x + width - pad - 2, cy, { align: 'right' });
    cy += 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Grand Total (Incl. GST)', x + pad + 2, cy + 1);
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
  }
): PdfGenerationResult {
  const { mode, companyName, sellerProfile, warehouses } = options;
  const isThermalLabel = mode === 'label';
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

    if (mode === 'label') {
      drawLabelBlock(doc, order, sellerName, sellerAddress, sellerPhone, 4, 4, 93.6);
    } else if (mode === 'invoice') {
      drawInvoiceBlock(doc, order, sellerName, sellerGstin, sellerAddress, sellerState, 12, 12, 186);
    } else {
      const labelBottom = drawLabelBlock(doc, order, sellerName, sellerAddress, sellerPhone, 12, 10, 186);
      doc.setDrawColor(156, 163, 175);
      doc.setLineDashPattern([2, 2], 0);
      doc.line(12, labelBottom + 5, 198, labelBottom + 5);
      doc.setLineDashPattern([], 0);
      drawInvoiceBlock(doc, order, sellerName, sellerGstin, sellerAddress, sellerState, 12, labelBottom + 10, 186);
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
