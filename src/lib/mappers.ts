import type {
  BankDetails,
  CodReconciliationItem,
  CourierOption,
  CourierAllocationSettings,
  MerchantCourier,
  MerchantProfile,
  Order,
  OrderStatus,
  OrderStatusEvent,
  PaymentMethod,
  Payout,
  PayoutDetail,
  Pickup,
  Wallet,
  WalletTransaction,
  WarehouseLocation,
  WeightDiscrepancy,
} from './types';

type RawRecord = Record<string, unknown>;

function asRecord(input: unknown): RawRecord {
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    return input as RawRecord;
  }
  return {};
}

function readStr(obj: RawRecord, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
  }
  return fallback;
}

function readNum(obj: RawRecord, keys: string[], fallback = 0): number {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === 'string' && val.trim().length > 0) {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return fallback;
}

function readBool(obj: RawRecord, keys: string[], fallback = false): boolean {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'boolean') {
      return val;
    }
    if (typeof val === 'string') {
      if (val.toLowerCase() === 'true') return true;
      if (val.toLowerCase() === 'false') return false;
    }
  }
  return fallback;
}

export function normalizePaymentMethod(raw: unknown): PaymentMethod {
  const val = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (val === 'COD' || val === 'CASH_ON_DELIVERY') {
    return 'COD';
  }
  return 'PREPAID';
}

const PENDING_PICKUP_STATUSES = new Set([
  'PENDING',
  'PLACED',
  'CREATED',
  'ORDER_CREATED',
  'PROCESSING',
  'AWAITING PICKUP',
  'AWAITING_PICKUP',
  'READY_FOR_PICKUP',
  'READY FOR PICKUP',
  'READY_FOR_DISPATCH',
  'READY FOR DISPATCH',
  'BOOKED',
  'CONFIRMED',
  'MANIFESTED',
  'PICKUP_SCHEDULED',
  'AWB_ASSIGNED',
]);

const IN_TRANSIT_STATUSES = new Set([
  'IN_TRANSIT',
  'IN TRANSIT',
  'SHIPPED',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'OUT FOR DELIVERY',
  'PICKED_UP',
  'PICKED UP',
  'ARRIVED_FOR_PICKUP',
  'ARRIVED FOR PICKUP',
  'READY_FOR_DELIVERY',
  'READY FOR DELIVERY',
]);

const DELIVERED_STATUSES = new Set(['DELIVERED', 'COMPLETED']);

export function isPendingPickup(status?: string | null): boolean {
  const s = (status ?? '').trim().toUpperCase();
  return PENDING_PICKUP_STATUSES.has(s);
}

export function isInTransit(status?: string | null): boolean {
  const s = (status ?? '').trim().toUpperCase();
  return IN_TRANSIT_STATUSES.has(s);
}

export function isDelivered(status?: string | null): boolean {
  const s = (status ?? '').trim().toUpperCase();
  return DELIVERED_STATUSES.has(s);
}

export function isNDR(status?: string | null): boolean {
  const s = (status ?? '').trim().toUpperCase();
  return [
    'NDR',
    'NDR_ACTION_REQUIRED',
    'DELIVERY_FAILED',
    'FAILED_ATTEMPT',
    'UNDELIVERED',
    'ATTEMPT_FAILED',
  ].includes(s);
}

export function isRTO(status?: string | null): boolean {
  const s = (status ?? '').trim().toUpperCase();
  return s.startsWith('RTO');
}

export function isCOD(paymentMethod?: string | null): boolean {
  return normalizePaymentMethod(paymentMethod) === 'COD';
}

export function isActive(status?: string | null): boolean {
  const s = (status ?? '').trim().toUpperCase();
  if (!s) return false;
  return ![
    'DELIVERED',
    'CANCELLED',
    'CANCELED',
    'RTO_DELIVERED',
    'RTO_COMPLETED',
    'COMPLETED',
    'CLOSED',
  ].includes(s);
}

export function mapOrder(raw: unknown): Order {
  const r = asRecord(raw);
  const receiver = asRecord(r.receiver ?? r.customer ?? r.shippingAddress);
  const id =
    readStr(r, ['id', 'orderId', 'order_id', '_id'], '') ||
    readStr(r, ['orderNumber', 'orderNo', 'channelOrderId', 'referenceNumber'], '');
  const rawPayment = readStr(r, ['paymentMethod', 'paymentMode', 'paymentType', 'mode'], 'PREPAID');
  const status = readStr(r, ['status', 'orderStatus', 'shipmentStatus'], 'PENDING').toUpperCase() as OrderStatus;
  const rawItems = Array.isArray(r.items)
    ? r.items
    : Array.isArray(r.orderItems)
    ? r.orderItems
    : Array.isArray(r.products)
    ? r.products
    : [];
  const items = rawItems.map((entry) => {
    const it = asRecord(entry);
    return {
      name: readStr(it, ['name', 'itemName', 'productName', 'title'], 'Item'),
      sku: readStr(it, ['sku', 'productCode'], ''),
      quantity: readNum(it, ['quantity', 'qty'], 1),
      price: readNum(it, ['price', 'unitPrice', 'amount'], 0),
      weight: readNum(it, ['weight', 'weightKg'], 0.5),
    };
  });
  const firstItemName = items.length > 0 ? items.map((i) => `${i.name} × ${i.quantity}`).join(', ') : '';
  const totalQty = items.length > 0 ? items.reduce((s, i) => s + i.quantity, 0) : 1;

  return {
    id,
    orderNumber: readStr(r, ['orderNumber', 'orderNo', 'channelOrderId', 'referenceNumber'], id ? `ORD-${id}` : 'ORD-NEW'),
    status,
    paymentMethod: normalizePaymentMethod(rawPayment),
    receiverName: readStr(r, ['receiverName', 'customerName', 'consigneeName']) || readStr(receiver, ['name', 'fullName'], 'Customer'),
    receiverPhone: readStr(r, ['receiverPhone', 'customerPhone', 'phone', 'mobile']) || readStr(receiver, ['phone', 'mobile'], ''),
    receiverEmail: readStr(r, ['receiverEmail', 'customerEmail', 'email']) || readStr(receiver, ['email'], ''),
    receiverAddress: readStr(r, ['receiverAddress', 'shippingAddressLine1', 'address']) || readStr(receiver, ['address', 'addressLine1'], ''),
    receiverCity: readStr(r, ['receiverCity', 'city', 'destinationCity']) || readStr(receiver, ['city'], ''),
    receiverState: readStr(r, ['receiverState', 'state', 'destinationState']) || readStr(receiver, ['state'], ''),
    receiverPincode: readStr(r, ['receiverPincode', 'pincode', 'postalCode', 'zip']) || readStr(receiver, ['pincode', 'zip'], ''),
    pickupLocation: readStr(r, ['pickupLocation', 'warehouseName', 'pickupAddress'], 'Primary Warehouse'),
    awbNumber: readStr(r, ['awbNumber', 'awb', 'trackingNumber', 'waybill'], ''),
    courierPartner: readStr(r, ['courierPartner', 'courierName', 'carrierName', 'courier'], ''),
    freightCharge: readNum(r, ['freightCharge', 'shippingCharge', 'freight', 'courierCharge'], 0),
    codAmount: readNum(r, ['codAmount', 'codValue', 'collectableAmount'], 0),
    orderAmount: readNum(r, ['orderAmount', 'totalAmount', 'invoiceAmount', 'amount'], 0),
    gstRate:
      r.gstRate !== undefined || r.taxRate !== undefined || r.gstPercent !== undefined
        ? readNum(r, ['gstRate', 'taxRate', 'gstPercent'], 18)
        : undefined,
    weight: readNum(r, ['weight', 'deadWeight', 'packageWeight', 'weightKg'], 0.5),
    length: readNum(r, ['length', 'lengthCm'], 10),
    width: readNum(r, ['width', 'widthCm'], 10),
    height: readNum(r, ['height', 'heightCm'], 10),
    itemName: readStr(r, ['itemName', 'productName', 'skuDescription', 'description'], firstItemName || 'Parcel Shipment'),
    itemQuantity: readNum(r, ['itemQuantity', 'quantity', 'qty'], totalQty),
    items: items.length > 0 ? items : undefined,
    labelUrl: readStr(r, ['labelUrl', 'shippingLabelUrl', 'pdfUrl'], ''),
    trackingUrl: readStr(r, ['trackingUrl', 'trackingLink'], ''),
    expectedDelivery: readStr(r, ['expectedDelivery', 'expectedDeliveryDate', 'edd'], ''),
    manifestedAt: readStr(r, ['manifestedAt', 'bookedAt', 'assignedAt'], ''),
    pickedUpAt: readStr(r, ['pickedUpAt', 'pickupAt'], ''),
    inTransitAt: readStr(r, ['inTransitAt', 'shippedAt'], ''),
    outForDeliveryAt: readStr(r, ['outForDeliveryAt'], ''),
    deliveredAt: readStr(r, ['deliveredAt'], ''),
    createdAt: readStr(r, ['createdAt', 'orderDate', 'createdDate'], new Date().toISOString()),
    updatedAt: readStr(r, ['updatedAt', 'modifiedAt'], ''),
  };
}

export function mapOrderStatusEvent(raw: unknown, index = 0): OrderStatusEvent {
  const r = asRecord(raw);
  const partner = readStr(r, ['courierPartner', 'courierName'], '');
  const source = readStr(r, ['source', 'updatedBy'], '');
  return {
    id: readStr(r, ['id', 'eventId'], `evt-${index}`),
    status: readStr(r, ['status', 'eventType', 'event', 'shipmentStatus'], 'UPDATED').toUpperCase(),
    timestamp: readStr(r, ['timestamp', 'eventTime', 'createdAt', 'createdDate'], ''),
    sourceLabel: partner || source ? formatStatusLabel(partner || source) : '',
    location: readStr(r, ['location', 'city', 'hub', 'currentLocation'], ''),
    reason: readStr(r, ['reason', 'remark', 'remarks', 'description', 'message'], ''),
  };
}

export function buildOrderMilestones(order: Order): OrderStatusEvent[] {
  const candidates: Array<{ key: string; status: string; timestamp?: string; reason?: string }> = [
    { key: 'created', status: 'ORDER_CREATED', timestamp: order.createdAt, reason: 'Order booked in SwiftShip' },
  ];

  if (order.manifestedAt || order.awbNumber) {
    candidates.push({
      key: 'manifested',
      status: 'AWAITING_PICKUP',
      timestamp: order.manifestedAt || order.updatedAt || order.createdAt,
      reason: order.courierPartner
        ? `Assigned to ${order.courierPartner}${order.awbNumber ? ` (AWB ${order.awbNumber})` : ''}`
        : 'Courier assigned, awaiting pickup',
    });
  }
  if (order.pickedUpAt) {
    candidates.push({ key: 'picked', status: 'PICKED_UP', timestamp: order.pickedUpAt, reason: 'Parcel handed over to courier' });
  }
  if (order.inTransitAt) {
    candidates.push({ key: 'transit', status: 'IN_TRANSIT', timestamp: order.inTransitAt, reason: 'Shipment moving through hub network' });
  }
  if (order.outForDeliveryAt) {
    candidates.push({ key: 'ofd', status: 'OUT_FOR_DELIVERY', timestamp: order.outForDeliveryAt, reason: 'Out for final delivery' });
  }
  if (order.deliveredAt) {
    candidates.push({ key: 'delivered', status: 'DELIVERED', timestamp: order.deliveredAt, reason: 'Delivered to recipient' });
  }

  const currentStatus = (order.status || 'PENDING').toUpperCase();
  const hasCurrent = candidates.some((c) => c.status === currentStatus);
  if (!hasCurrent && currentStatus !== 'PENDING' && currentStatus !== 'PLACED' && currentStatus !== 'CREATED') {
    candidates.push({
      key: 'current',
      status: currentStatus,
      timestamp: order.updatedAt || order.createdAt,
      reason: order.courierPartner ? `Latest status via ${order.courierPartner}` : 'Current shipment state',
    });
  }

  return candidates.map((c, idx) => ({
    id: `${order.id}-${c.key}-${idx}`,
    status: c.status,
    timestamp: c.timestamp || order.createdAt,
    sourceLabel: order.courierPartner ? formatStatusLabel(order.courierPartner) : 'SwiftShip',
    location:
      c.status === 'DELIVERED' || c.status === 'OUT_FOR_DELIVERY'
        ? [order.receiverCity, order.receiverState].filter(Boolean).join(', ')
        : c.status === 'ORDER_CREATED' || c.status === 'AWAITING_PICKUP'
        ? order.pickupLocation || ''
        : '',
    reason: c.reason,
  }));
}

export function isSafeWebUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) || /^blob:/i.test(trimmed);
}

export function getCourierTrackingUrl(
  courierPartner?: string | null,
  awbNumber?: string | null,
  directUrl?: string | null
): string {
  const c = (courierPartner ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const awb = (awbNumber ?? '').trim();
  const map: Array<{ matches: string[]; url: string }> = [
    { matches: ['AMAZON'], url: 'https://track.amazon.in/' },
    { matches: ['INDIA_POST', 'INDIAPOST'], url: 'https://indiapost.gov.in/tracking.html' },
    { matches: ['EKART'], url: 'https://www.ekartlogistics.com/' },
    { matches: ['DELHIVERY'], url: awb ? `https://www.delhivery.com/track/package/${encodeURIComponent(awb)}` : 'https://www.delhivery.com/tracking' },
    { matches: ['BLUEDART', 'BLUE_DART'], url: 'https://www.bluedart.com/tracking' },
    { matches: ['DELCAPER', 'MARUTI', 'SHREE_MARUTI', 'SREE_MARUTI'], url: 'https://tracking.shreemaruti.com/' },
    { matches: ['BORZO'], url: 'https://borzodelivery.com/in/track' },
    { matches: ['SHIPROCKET'], url: 'https://www.shiprocket.in/shipment-tracking/' },
    { matches: ['XPRESSBEES'], url: 'https://www.xpressbees.com/track' },
    { matches: ['SHADOWFAX'], url: 'https://tracker.shadowfax.in/' },
  ];
  const matched = map.find((entry) => entry.matches.some((m) => c.includes(m)));
  const safeDirect = directUrl && isSafeWebUrl(directUrl) ? directUrl.trim() : '';
  return matched?.url || safeDirect || '';
}

export function mapPayout(raw: unknown): Payout {
  const r = asRecord(raw);
  return {
    id: readNum(r, ['id', 'payoutId'], 0),
    amount: readNum(r, ['amount', 'netAmount', 'payoutAmount', 'codAmount'], 0),
    orderId: readStr(r, ['orderId', 'order_id'], ''),
    orderNumber: readStr(r, ['orderNumber', 'orderNo'], ''),
    status: readStr(r, ['status', 'payoutStatus'], 'PENDING').toUpperCase(),
    createdAt: readStr(r, ['createdAt', 'createdDate'], new Date().toISOString()),
    payoutDate: readStr(r, ['payoutDate', 'settlementDate', 'dueDate', 'scheduledDate'], new Date().toISOString()),
  };
}

export function mapPayoutDetail(raw: unknown): PayoutDetail {
  const r = asRecord(raw);
  const base = mapPayout(r);
  return {
    ...base,
    awbNumber: readStr(r, ['awbNumber', 'awb', 'trackingNumber'], ''),
    courierPartner: readStr(r, ['courierPartner', 'courierName'], ''),
    utrNumber: readStr(r, ['utrNumber', 'utr', 'bankReference'], ''),
    codCollected: readNum(r, ['codCollected', 'grossAmount', 'codAmount'], base.amount),
    deductions: readNum(r, ['deductions', 'fees', 'codFee'], 0),
    freightDeducted: readNum(r, ['freightDeducted', 'freightCharge'], 0),
    settlementBatch: readStr(r, ['settlementBatch', 'batchId', 'cycle'], ''),
    notes: readStr(r, ['notes', 'remarks'], ''),
  };
}

export function mapWeightDiscrepancy(raw: unknown): WeightDiscrepancy {
  const r = asRecord(raw);
  return {
    id: readStr(r, ['id', 'discrepancyId'], ''),
    orderId: readStr(r, ['orderId', 'order_id'], ''),
    orderNumber: readStr(r, ['orderNumber', 'orderNo'], ''),
    awbNumber: readStr(r, ['awbNumber', 'awb'], ''),
    declaredWeight: readNum(r, ['declaredWeight', 'enteredWeight', 'merchantWeight'], 0),
    chargedWeight: readNum(r, ['chargedWeight', 'courierWeight', 'billedWeight'], 0),
    diffAmount: readNum(r, ['diffAmount', 'disputedAmount', 'extraCharge', 'amountDifference'], 0),
    status: readStr(r, ['status', 'disputeStatus'], 'OPEN').toUpperCase(),
    courierName: readStr(r, ['courierName', 'courierPartner', 'carrier'], 'Courier Partner'),
    createdAt: readStr(r, ['createdAt', 'raisedAt'], new Date().toISOString()),
    evidenceUrl: readStr(r, ['evidenceUrl', 'imageUrl'], ''),
  };
}

export function mapWalletTransaction(raw: unknown): WalletTransaction {
  const r = asRecord(raw);
  const rawType = readStr(r, ['type', 'transactionType', 'txnType'], 'DEBIT').toUpperCase();
  return {
    id: readStr(r, ['id', 'transactionId', 'txnId'], String(Math.random())),
    type: rawType === 'CREDIT' || rawType === 'TOPUP' || rawType === 'RECHARGE' || rawType === 'REFUND' ? 'CREDIT' : 'DEBIT',
    amount: readNum(r, ['amount', 'txnAmount', 'value'], 0),
    description: readStr(r, ['description', 'remarks', 'narration', 'reason'], 'Wallet Transaction'),
    referenceId: readStr(r, ['referenceId', 'orderId', 'paymentId'], ''),
    balanceAfter: readNum(r, ['balanceAfter', 'closingBalance'], 0),
    createdAt: readStr(r, ['createdAt', 'transactionDate', 'timestamp'], new Date().toISOString()),
  };
}

export function mapWallet(raw: unknown): Wallet {
  const r = asRecord(raw);
  const rawTxns = Array.isArray(r.transactions)
    ? r.transactions
    : Array.isArray(r.ledger)
    ? r.ledger
    : Array.isArray(r.history)
    ? r.history
    : [];

  return {
    userId: readStr(r, ['userId', 'merchantId', 'id'], ''),
    balance: readNum(r, ['balance', 'walletBalance', 'availableBalance', 'currentBalance'], 0),
    currency: readStr(r, ['currency'], 'INR'),
    creditLimit: readNum(r, ['creditLimit'], 0),
    transactions: rawTxns.map(mapWalletTransaction),
  };
}

export function mapPickup(raw: unknown): Pickup {
  const r = asRecord(raw);
  return {
    id: readStr(r, ['id', 'pickupId'], ''),
    orderId: readStr(r, ['orderId', 'order_id'], ''),
    pickupDate: readStr(r, ['pickupDate', 'scheduledDate'], ''),
    timeSlot: readStr(r, ['timeSlot', 'pickupSlot'], '10:00 AM - 02:00 PM'),
    warehouseName: readStr(r, ['warehouseName', 'pickupLocation'], 'Primary Warehouse'),
    status: readStr(r, ['status', 'pickupStatus'], 'SCHEDULED').toUpperCase(),
    createdAt: readStr(r, ['createdAt'], new Date().toISOString()),
  };
}

export function mapPickupLocation(raw: unknown): WarehouseLocation {
  const r = asRecord(raw);
  const line1 = readStr(r, ['addressLine', 'address_line', 'address', 'pickupAddress'], '');
  const line2 = readStr(r, ['addressLine2', 'address_line2'], '');
  return {
    id: readStr(r, ['id', 'pickupLocationId', 'locationId'], `srv-${Math.random()}`),
    name: readStr(r, ['addressName', 'address_name', 'name', 'warehouseName', 'pickupName'], 'Warehouse'),
    contactName: readStr(r, ['contactName', 'contact_name'], 'Dispatch Desk'),
    phone: readStr(r, ['contactNumber', 'contact_number', 'phone', 'mobile'], ''),
    email: readStr(r, ['email'], ''),
    address: [line1, line2].filter(Boolean).join(', '),
    city: readStr(r, ['city', 'pickupCity'], ''),
    state: readStr(r, ['state', 'pickupState'], ''),
    pincode: readStr(r, ['pincode', 'pickupPincode', 'postalCode'], ''),
    isDefault: readBool(r, ['isDefault', 'default', 'is_default'], false),
    verificationStatus: readStr(r, ['verificationStatus', 'verification_status', 'status'], 'VERIFICATION_PENDING').toUpperCase(),
    source: 'server',
  };
}

export function mapCodReconciliationItem(raw: unknown): CodReconciliationItem {
  const r = asRecord(raw);
  const id = readStr(r, ['id', 'orderId', 'order_id'], '');
  const codRemitted = readBool(r, ['codRemitted', 'cod_remitted'], false);
  const codCollected = readBool(r, ['codCollected', 'cod_collected'], false);
  const derivedStatus: CodReconciliationItem['status'] = codRemitted
    ? 'COD_REMITTED'
    : codCollected
    ? 'CASH_COLLECTED'
    : 'PENDING';

  return {
    id,
    orderId: readStr(r, ['orderId', 'order_id', 'id'], id),
    orderNumber: readStr(r, ['orderNumber', 'order_number', 'channelOrderId'], id ? `ORD-${id}` : 'ORD'),
    awbNumber: readStr(r, ['awbNumber', 'awb_number', 'awb', 'trackingNumber'], ''),
    amount: readNum(r, ['codAmount', 'cod_amount', 'orderValue', 'order_value', 'orderAmount', 'amount'], 0),
    status: derivedStatus,
    orderStatus: readStr(r, ['status', 'orderStatus', 'shipmentStatus'], 'PENDING').toUpperCase(),
    courierPartner: readStr(r, ['courierPartner', 'courier_partner', 'courierName'], ''),
    merchantId: readStr(r, ['merchantId', 'merchant_id', 'tenantId', 'tenant_id'], ''),
    clientName: readStr(r, ['clientName', 'merchantName', 'businessName', 'companyName', 'senderName'], 'Merchant'),
    deliveryDate: readStr(r, ['date', 'createdAt', 'created_at'], new Date().toISOString()),
    codCollected,
    codCollectedDate: readStr(r, ['codCollectedDate', 'cod_collected_date'], '') || null,
    codRemitted,
    codRemittedDate: readStr(r, ['codRemittedDate', 'cod_remitted_date'], '') || null,
    codMismatch: readBool(r, ['codMismatch', 'cod_mismatch'], false),
    codMismatchReason: readStr(r, ['codMismatchReason', 'cod_mismatch_reason'], '') || null,
  };
}

export function mapCourierOption(raw: unknown): CourierOption {
  const r = asRecord(raw);
  const rate = readNum(r, ['rate', 'baseCharge', 'freightCharge'], 0);
  const codCharge = readNum(r, ['codCharge', 'codFee'], 0);
  return {
    id: readStr(r, ['id', 'courierId', 'courierCode'], ''),
    courierCode: readStr(r, ['courierCode', 'code'], ''),
    courierName: readStr(r, ['courierName', 'name', 'courierPartner'], 'Courier'),
    serviceType: readStr(r, ['serviceType', 'mode', 'serviceMode'], 'Surface'),
    estimatedDays: readStr(r, ['estimatedDays', 'edd', 'deliveryDays'], '3-5 days'),
    rate,
    codCharge,
    totalCharge: readNum(r, ['totalCharge', 'totalRate', 'amount'], rate + codCharge),
    rating: readNum(r, ['rating', 'score'], 4.5),
    recommended: readBool(r, ['recommended', 'isRecommended'], false),
  };
}

export function mapMerchantCourier(raw: unknown): MerchantCourier {
  const r = asRecord(raw);
  return {
    id: readStr(r, ['id', 'courierId'], ''),
    name: readStr(r, ['name', 'courierName', 'courierPartner'], 'Courier'),
    code: readStr(r, ['code', 'courierCode'], ''),
    serviceMode: readStr(r, ['serviceMode', 'serviceType', 'mode'], 'Surface / Air'),
    enabled: readBool(r, ['enabled', 'isActive', 'active'], true),
    priority: readNum(r, ['priority', 'rank'], 1),
  };
}

export function mapAllocationCouriers(raw: unknown): CourierAllocationSettings {
  const r = asRecord(raw);
  const data = asRecord(r.data ?? r);
  const supportedRaw = Array.isArray(data.supportedProviders)
    ? data.supportedProviders
    : Array.isArray(data.providers)
    ? data.providers
    : [];
  const allowedRaw = Array.isArray(data.allowedProviders) ? data.allowedProviders : [];
  const allowedProviders = allowedRaw
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean);
  const allowedSet = new Set(allowedProviders.map((c) => c.toUpperCase()));

  const supportedProviders = supportedRaw
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      const rec = asRecord(item);
      return String(rec.code || rec.id || '').trim();
    })
    .filter(Boolean);

  const couriers: MerchantCourier[] = supportedRaw
    .map((item, idx) => {
      if (typeof item === 'string') {
        const code = item.trim();
        if (!code) return null;
        return {
          id: code,
          name: formatStatusLabel(code),
          code,
          serviceMode: 'Surface / Air',
          enabled: allowedSet.size === 0 ? true : allowedSet.has(code.toUpperCase()),
          priority: idx + 1,
        } satisfies MerchantCourier;
      }
      const mapped = mapMerchantCourier(item);
      const code = mapped.code || mapped.id;
      return {
        ...mapped,
        id: mapped.id || code,
        code,
        enabled:
          allowedSet.size === 0
            ? mapped.enabled
            : allowedSet.has(code.toUpperCase()),
      } satisfies MerchantCourier;
    })
    .filter((c): c is MerchantCourier => Boolean(c));

  // ROOT CAUSE FIX:
  // SwiftShip backend API enforces: "The maximum cost per order must be more than zero, or empty for no limit."
  // If maxRatePerOrder was null/missing, defaulting to 0 caused the backend validation to fail!
  // It must ONLY be a positive number (> 0), or null if empty / 0 / not set.
  const rawMax =
    data.maxRatePerOrder ??
    data.maxCostPerOrder ??
    data.max_cost_per_order ??
    data.max_rate_per_order;

  let maxRatePerOrder: number | null = null;
  if (rawMax !== null && rawMax !== undefined && rawMax !== '') {
    const parsed = Number(rawMax);
    if (!Number.isNaN(parsed) && parsed > 0) {
      maxRatePerOrder = parsed;
    }
  }

  return {
    couriers,
    allowedProviders,
    supportedProviders,
    autoEnabled: readBool(data, ['autoEnabled'], false),
    autoEnabledAt: readStr(data, ['autoEnabledAt'], ''),
    switchedOffBySupportAt: readStr(data, ['switchedOffBySupportAt'], ''),
    includeCod: readBool(data, ['includeCod'], true),
    maxRatePerOrder,
  };
}

export function mapMerchantProfile(raw: unknown): MerchantProfile {
  const r = asRecord(raw);
  const data = asRecord(r.data ?? r);
  const m = asRecord(data.merchant ?? data.profile ?? {});
  const u = asRecord(data.user ?? {});
  return {
    userId: readStr(data, ['userId', 'id'], readStr(u, ['userId', 'id'], '')),
    tenantId: readStr(data, ['tenantId', 'merchantId'], readStr(m, ['tenantId', 'id'], '')),
    name: readStr(data, ['name', 'fullName', 'ownerName'], readStr(u, ['name'], '')),
    email: readStr(data, ['email', 'emailAddress'], readStr(m, ['email'], readStr(u, ['email'], ''))),
    phone: readStr(m, ['phoneNumber', 'phone', 'mobile'], readStr(data, ['phone', 'mobile', 'phoneNumber'], '')),
    companyName: readStr(m, ['companyName', 'businessName', 'storeName'], readStr(data, ['companyName', 'businessName', 'storeName'], '')),
    gstNumber: readStr(m, ['gstin', 'gstNumber'], readStr(data, ['gstNumber', 'gstin'], '')),
    panNumber: readStr(m, ['panNumber', 'pan'], readStr(data, ['panNumber', 'pan'], '')),
    address: readStr(m, ['address', 'registeredAddress', 'addressLine'], readStr(data, ['address', 'registeredAddress'], '')),
    city: readStr(m, ['city'], readStr(data, ['city'], '')),
    state: readStr(m, ['state'], readStr(data, ['state'], '')),
    pincode: readStr(m, ['pincode', 'postalCode'], readStr(data, ['pincode', 'postalCode'], '')),
  };
}

export function mapBankDetails(raw: unknown): BankDetails {
  const r = asRecord(raw);
  const data = asRecord(r.data ?? r);
  const b = asRecord(data.bankDetails ?? data.bank ?? data.merchant ?? data);
  return {
    accountHolderName: readStr(b, ['accountHolderName', 'beneficiaryName', 'accountName'], readStr(data, ['name'], '')),
    accountNumber: readStr(b, ['accountNumber', 'maskedAccountNumber', 'accNo'], ''),
    ifscCode: readStr(b, ['ifscCode', 'ifsc'], ''),
    bankName: readStr(b, ['bankName'], ''),
    branchName: readStr(b, ['branchName', 'branch'], ''),
    accountType: readStr(b, ['accountType'], 'Current'),
    verified: readBool(b, ['verified', 'isVerified', 'bankVerified'], false),
  };
}

export function extractList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const r = asRecord(payload);
  for (const key of ['data', 'content', 'items', 'orders', 'payouts', 'couriers', 'discrepancies', 'results']) {
    if (Array.isArray(r[key])) {
      return r[key] as unknown[];
    }
  }
  return [];
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function normalizePhone(phone?: string | null): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export function calculateGstBreakdown(taxableAmount: number, rate = 0.18) {
  const safe = Number.isFinite(taxableAmount) ? Math.max(0, taxableAmount) : 0;
  const safeRate = Number.isFinite(rate) ? Math.max(0, rate) : 0.18;
  const baseAmount = safeRate === 0 ? Number(safe.toFixed(2)) : Number((safe / (1 + safeRate)).toFixed(2));
  const totalTax = Number((safe - baseAmount).toFixed(2));
  const cgst = Number((totalTax / 2).toFixed(2));
  const sgst = Number((totalTax - cgst).toFixed(2));
  const ratePercent = Number((safeRate * 100).toFixed(2));
  const halfRatePercent = Number((ratePercent / 2).toFixed(2));
  return {
    baseAmount,
    cgst,
    sgst,
    totalTax,
    grandTotal: Number(safe.toFixed(2)),
    ratePercent,
    halfRatePercent,
  };
}

export function formatStatusLabel(status?: string | null): string {
  const s = (status ?? '').trim();
  if (!s) return 'Pending';
  return s
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
