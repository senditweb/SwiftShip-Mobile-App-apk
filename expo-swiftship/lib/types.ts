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

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  receiverName: string;
  receiverPhone: string;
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
  weight: number;
  itemName?: string;
  itemQuantity?: number;
  items?: OrderItem[];
  labelUrl?: string;
  createdAt: string;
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
  deliveryDate: string;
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

export interface MerchantCourier {
  id: string;
  name: string;
  code: string;
  serviceMode: string;
  enabled: boolean;
  priority?: number;
}
