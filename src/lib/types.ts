export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'MANIFESTED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'NDR'
  | 'DELIVERY_FAILED'
  | 'RTO_INITIATED'
  | 'RTO_IN_TRANSIT'
  | 'RTO_DELIVERED'
  | 'CANCELLED'
  | (string & {});

export type PaymentMethod = 'COD' | 'PREPAID';

export interface OrderItem {
  name: string;
  sku?: string;
  quantity: number;
  price: number;
  weight: number;
}

export interface WarehouseLocation {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
  verificationStatus?: string;
  source?: 'server' | 'local';
}

export type OrderFilter =
  | 'ALL'
  | 'PENDING_PICKUP'
  | 'IN_TRANSIT'
  | 'ACTIVE'
  | 'DELIVERED'
  | 'NDR'
  | 'RTO'
  | 'COD';

export interface OrderStatusEvent {
  id: string;
  status: string;
  timestamp: string;
  sourceLabel?: string;
  location?: string;
  reason?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  receiverName: string;
  receiverPhone: string;
  receiverEmail?: string;
  receiverAddress: string;
  receiverCity: string;
  receiverState: string;
  receiverPincode: string;
  pickupLocation?: string;
  awbNumber: string;
  courierPartner: string;
  freightCharge: number;
  codAmount: number;
  orderAmount: number;
  gstRate?: number;
  weight: number;
  length?: number;
  width?: number;
  height?: number;
  itemName?: string;
  itemQuantity?: number;
  items?: OrderItem[];
  labelUrl?: string;
  trackingUrl?: string;
  expectedDelivery?: string;
  manifestedAt?: string;
  pickedUpAt?: string;
  inTransitAt?: string;
  outForDeliveryAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Payout {
  id: number;
  amount: number;
  orderId: string;
  orderNumber?: string;
  status: string;
  createdAt: string;
  payoutDate: string;
}

export interface PayoutDetail extends Payout {
  awbNumber?: string;
  courierPartner?: string;
  utrNumber?: string;
  codCollected?: number;
  deductions?: number;
  freightDeducted?: number;
  settlementBatch?: string;
  notes?: string;
}

export interface CodReconciliationItem {
  id: string;
  orderId: string;
  orderNumber: string;
  awbNumber: string;
  amount: number;
  status: 'PENDING' | 'CASH_COLLECTED' | 'COD_REMITTED';
  orderStatus: string;
  courierPartner?: string;
  merchantId?: string;
  clientName?: string;
  deliveryDate: string;
  codCollected: boolean;
  codCollectedDate?: string | null;
  codRemitted: boolean;
  codRemittedDate?: string | null;
  codMismatch?: boolean;
  codMismatchReason?: string | null;
}

export interface WalletTransaction {
  id: string;
  type: 'CREDIT' | 'DEBIT';
  amount: number;
  description: string;
  referenceId?: string;
  balanceAfter?: number;
  createdAt: string;
}

export interface Wallet {
  userId: string;
  balance: number;
  currency: string;
  creditLimit?: number;
  transactions: WalletTransaction[];
}

export interface WeightDiscrepancy {
  id: string;
  orderId: string;
  orderNumber?: string;
  awbNumber?: string;
  declaredWeight: number;
  chargedWeight: number;
  diffAmount: number;
  status: string;
  courierName: string;
  createdAt?: string;
  evidenceUrl?: string;
}

export interface CourierOption {
  id: string;
  courierCode: string;
  courierName: string;
  serviceType: string;
  estimatedDays: string;
  rate: number;
  codCharge: number;
  totalCharge: number;
  rating?: number;
  recommended?: boolean;
}

export interface MerchantCourier {
  id: string;
  name: string;
  code: string;
  serviceMode: string;
  enabled: boolean;
  priority?: number;
}

export interface CourierAllocationSettings {
  couriers: MerchantCourier[];
  allowedProviders: string[];
  supportedProviders: string[];
  autoEnabled: boolean;
  autoEnabledAt?: string;
  switchedOffBySupportAt?: string;
  includeCod: boolean;
  maxRatePerOrder: number | null;
}

export interface Pickup {
  id: string;
  orderId: string;
  pickupDate: string;
  timeSlot: string;
  warehouseName: string;
  status: string;
  createdAt: string;
}

export interface MerchantProfile {
  userId: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  companyName: string;
  gstNumber: string;
  panNumber: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

export interface BankDetails {
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  bankName: string;
  branchName: string;
  accountType: string;
  verified: boolean;
}

export interface AuthSession {
  token: string | null;
  userId: string;
  tenantId: string;
  name: string;
  companyName: string;
  walletBalance: number;
  role: string;
}
