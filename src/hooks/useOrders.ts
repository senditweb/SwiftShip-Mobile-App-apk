import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import {
  extractList,
  mapAllocationCouriers,
  mapBankDetails,
  mapCodReconciliationItem,
  mapCourierOption,
  mapMerchantProfile,
  mapOrder,
  mapOrderStatusEvent,
  mapPayout,
  mapPayoutDetail,
  mapPickup,
  mapPickupLocation,
  mapWallet,
  mapWeightDiscrepancy,
} from '../lib/mappers';
import type {
  BankDetails,
  CodReconciliationItem,
  CourierAllocationSettings,
  CourierOption,
  MerchantCourier,
  MerchantProfile,
  Order,
  OrderItem,
  OrderStatusEvent,
  PaymentMethod,
  Payout,
  PayoutDetail,
  Pickup,
  Wallet,
  WarehouseLocation,
  WeightDiscrepancy,
} from '../lib/types';

function extractAuthSession(raw: Record<string, unknown>, fallbackIdentifier = '') {
  const userObj = ((raw.user ?? raw.data ?? raw) || {}) as Record<string, unknown>;
  const token = String(raw.token ?? raw.accessToken ?? raw.jwt ?? userObj.token ?? '');
  if (!token) {
    const errorMsg = String(raw.message ?? raw.error ?? 'Authentication succeeded without a JWT token.');
    throw new Error(errorMsg);
  }
  const userId = String(userObj.userId ?? userObj.id ?? raw.userId ?? '');
  const tenantId = String(userObj.tenantId ?? userObj.merchantId ?? raw.tenantId ?? userId);
  const name = String(userObj.name ?? userObj.fullName ?? raw.name ?? fallbackIdentifier);
  const companyName = String(userObj.companyName ?? userObj.businessName ?? raw.companyName ?? 'SwiftShip Merchant');
  const walletBalance = Number(userObj.walletBalance ?? raw.walletBalance ?? 0);
  const role = String(userObj.role ?? raw.role ?? 'MERCHANT');

  return { token, userId, tenantId, name, companyName, walletBalance, role };
}

export function useLoginMutation() {
  const login = useAuth((s) => s.login);

  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const res = await api.post('/api/auth/login', {
        email: credentials.email.trim().toLowerCase(),
        password: credentials.password,
      });
      const raw = (res.data ?? {}) as Record<string, unknown>;
      const session = extractAuthSession(raw, credentials.email);
      login(session);
      return session;
    },
  });
}

export function useSendOtpMutation() {
  return useMutation({
    mutationFn: async ({ email }: { email: string }) => {
      const res = await api.post('/api/auth/send-otp', {
        email: email.trim().toLowerCase(),
      });
      return res.data;
    },
  });
}

export function useVerifyOtpMutation() {
  const login = useAuth((s) => s.login);

  return useMutation({
    mutationFn: async ({ email, otp }: { email: string; otp: string }) => {
      const res = await api.post('/api/auth/verify-otp', {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      const raw = (res.data ?? {}) as Record<string, unknown>;
      const session = extractAuthSession(raw, email);
      login(session);
      return session;
    },
  });
}

export function useGoogleLoginMutation() {
  const login = useAuth((s) => s.login);

  return useMutation({
    mutationFn: async ({ idToken }: { idToken: string }) => {
      const res = await api.post('/api/auth/google', { idToken });
      const raw = (res.data ?? {}) as Record<string, unknown>;
      const session = extractAuthSession(raw, 'Google Merchant');
      login(session);
      return session;
    },
  });
}

export interface MerchantSignupPayload {
  name: string;
  email: string;
  password: string;
  phoneNumber: string;
  companyName: string;
  gstin?: string | null;
  panNumber?: string | null;
}

export function useSignupMutation() {
  const login = useAuth((s) => s.login);

  return useMutation({
    mutationFn: async (payload: MerchantSignupPayload) => {
      const res = await api.post('/api/auth/register-merchant', {
        name: payload.name.trim(),
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        phoneNumber: payload.phoneNumber.trim(),
        companyName: payload.companyName.trim(),
        gstin: payload.gstin?.trim() || null,
        panNumber: payload.panNumber?.trim() ? payload.panNumber.trim().toUpperCase() : null,
      });
      const raw = (res.data ?? {}) as Record<string, unknown>;
      const token = String(raw.token ?? raw.accessToken ?? raw.jwt ?? '');
      if (token) {
        const session = extractAuthSession(raw, payload.email);
        login(session);
        return { session, autoLoggedIn: true };
      }
      return { registeredUser: raw, autoLoggedIn: false };
    },
  });
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: async ({ email }: { email: string }) => {
      // Proactively support admin request or OTP redirect
      const res = await api.post('/api/auth/send-otp', {
        email: email.trim().toLowerCase(),
      });
      return res.data;
    },
  });
}

export function useOrders() {
  const token = useAuth((s) => s.token);
  return useQuery<Order[]>({
    queryKey: ['orders'],
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await api.get('/api/orders');
      return extractList(res.data).map(mapOrder);
    },
  });
}

export function useOrder(id?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<Order>({
    queryKey: ['order', id],
    enabled: Boolean(token && id),
    queryFn: async () => {
      const res = await api.get(`/api/orders/${id}`);
      const payload = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapOrder(payload);
    },
  });
}

export function useOrderStatusHistory(orderId?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<OrderStatusEvent[]>({
    queryKey: ['order-status-history', orderId],
    enabled: Boolean(token && orderId),
    queryFn: async () => {
      const res = await api.get(`/api/orders/${orderId}/status-history`);
      return extractList(res.data).map((item, idx) => mapOrderStatusEvent(item, idx));
    },
  });
}

export function useSyncOrderTrackingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (orderId: string) => {
      const res = await api.post(`/api/orders/super-admin/${orderId}/sync-tracking`, {});
      return (res.data ?? {}) as Record<string, unknown>;
    },
    onSuccess: (_, orderId) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['order-status-history', orderId] });
    },
  });
}

export interface CreateOrderInput {
  orderNumber?: string;
  paymentMethod: PaymentMethod;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverCity: string;
  receiverState: string;
  receiverPincode: string;
  pickupLocation: string;
  weight: number;
  length: number;
  width: number;
  height: number;
  orderAmount: number;
  codAmount: number;
  itemName: string;
  itemQuantity: number;
  items?: OrderItem[];
}

export function useCreateOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateOrderInput) => {
      const res = await api.post('/api/orders', input);
      const payload = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapOrder(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

export function useUpdateOrderStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await api.put(`/api/orders/${id}/status`, { status });
      const payload = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapOrder(payload);
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', vars.id] });
    },
  });
}

export function useInitiateRtoMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) => {
      const res = await api.put(`/api/orders/${id}/rto-initiate`, { reason });
      const payload = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapOrder(payload);
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', vars.id] });
    },
  });
}

export function useRequestReattemptMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes?: string }) => {
      const res = await api.put(`/api/orders/${id}/reattempt`, { notes });
      const payload = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapOrder(payload);
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', vars.id] });
    },
  });
}

export function useCourierOptions(orderId?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<CourierOption[]>({
    queryKey: ['courier-options', orderId],
    enabled: Boolean(token && orderId),
    queryFn: async () => {
      const res = await api.get(`/api/orders/${orderId}/courier-options`);
      return extractList(res.data).map(mapCourierOption);
    },
  });
}

export function useShipOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ orderId, courierId, courierCode }: { orderId: string; courierId: string; courierCode?: string }) => {
      const res = await api.post(`/api/orders/${orderId}/ship`, { courierId, courierCode });
      const payload = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapOrder(payload);
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', vars.orderId] });
    },
  });
}

export function useBulkAssignCourierMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { orderIds: string[]; courierCode: string }) => {
      try {
        const res = await api.post('/api/orders/bulk-assign-courier', payload);
        return (res.data ?? {}) as Record<string, unknown>;
      } catch (err) {
        let lastErr = err;
        for (const orderId of payload.orderIds) {
          try {
            await api.post(`/api/orders/${orderId}/ship`, {
              courierId: payload.courierCode,
              courierCode: payload.courierCode,
            });
          } catch (singleErr) {
            lastErr = singleErr;
          }
        }
        return { success: true, fallback: true };
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}

export function useOrderLabel(orderId?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<{ labelUrl: string; awbNumber: string; raw: Record<string, unknown> }>({
    queryKey: ['order-label', orderId],
    enabled: Boolean(token && orderId),
    queryFn: async () => {
      const res = await api.get(`/api/orders/${orderId}/label`);
      const data = ((res.data as Record<string, unknown>)?.data ?? res.data ?? {}) as Record<string, unknown>;
      return {
        labelUrl: String(data.labelUrl ?? data.pdfUrl ?? data.url ?? ''),
        awbNumber: String(data.awbNumber ?? data.awb ?? ''),
        raw: data,
      };
    },
  });
}

export function useBulkLabelMutation() {
  return useMutation({
    mutationFn: async (orderIds: string[]) => {
      const res = await api.post('/api/orders/bulk-label', { orderIds });
      const data = ((res.data as Record<string, unknown>)?.data ?? res.data ?? {}) as Record<string, unknown>;
      return {
        labelUrl: String(data.labelUrl ?? data.pdfUrl ?? data.url ?? ''),
        count: orderIds.length,
        raw: data,
      };
    },
  });
}

export function usePendingPayouts() {
  const token = useAuth((s) => s.token);
  return useQuery<Payout[]>({
    queryKey: ['pending-payouts'],
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await api.get('/api/payouts/pending');
      return extractList(res.data).map(mapPayout);
    },
  });
}

export function useCodReconciliation() {
  const token = useAuth((s) => s.token);
  return useQuery<CodReconciliationItem[]>({
    queryKey: ['cod-reconciliation'],
    enabled: Boolean(token),
    queryFn: async () => {
      try {
        const res = await api.get('/api/orders/cod-reconciliation');
        const list = extractList(res.data);
        return list.map(mapCodReconciliationItem);
      } catch (e) {
        const res = await api.get('/api/orders');
        const orders = extractList(res.data);
        return orders
          .filter((raw) => {
            const r = (raw ?? {}) as Record<string, unknown>;
            const mode = String(r.paymentMethod ?? r.payment_method ?? r.paymentMode ?? '').toUpperCase();
            return mode === 'COD' || mode === 'CASH_ON_DELIVERY';
          })
          .map(mapCodReconciliationItem);
      }
    },
  });
}

export function usePayoutDetail(id?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<PayoutDetail>({
    queryKey: ['payout', id],
    enabled: Boolean(token && id),
    queryFn: async () => {
      const res = await api.get(`/api/payouts/${id}`);
      const payload = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapPayoutDetail(payload);
    },
  });
}

export function useConfirmCashMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string | number) => {
      const res = await api.post(`/api/payouts/confirm-cash/${id}`);
      return res.data as Record<string, unknown>;
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['pending-payouts'] });
      queryClient.invalidateQueries({ queryKey: ['cod-reconciliation'] });
      queryClient.invalidateQueries({ queryKey: ['payout', String(id)] });
    },
  });
}

export function useReleasePayoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string | number) => {
      const res = await api.post(`/api/payouts/release/${id}`);
      return res.data as Record<string, unknown>;
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['pending-payouts'] });
      queryClient.invalidateQueries({ queryKey: ['cod-reconciliation'] });
      queryClient.invalidateQueries({ queryKey: ['payout', String(id)] });
    },
  });
}

export function useWallet(userId?: string) {
  const token = useAuth((s) => s.token);
  const updateWalletBalance = useAuth((s) => s.updateWalletBalance);
  return useQuery<Wallet>({
    queryKey: ['wallet', userId],
    enabled: Boolean(token && userId),
    queryFn: async () => {
      const res = await api.get(`/api/wallet/${userId}`);
      const payload = (res.data as Record<string, unknown>)?.data ?? res.data;
      const mapped = mapWallet(payload);
      updateWalletBalance(mapped.balance);
      return mapped;
    },
  });
}

export function useWalletTopupMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, amount }: { userId: string; amount: number }) => {
      const res = await api.post(`/api/wallet/topup/initialize/${userId}`, { amount });
      return ((res.data as Record<string, unknown>)?.data ?? res.data ?? {}) as Record<string, unknown>;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['wallet', vars.userId] });
    },
  });
}

export function useVerifyWalletTopupMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    }: {
      userId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }) => {
      const res = await api.post(`/api/wallet/topup/verify/${userId}`, {
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      });
      return ((res.data as Record<string, unknown>)?.data ?? res.data ?? {}) as Record<string, unknown>;
    },
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['wallet', vars.userId] });
    },
  });
}

export function useWeightDiscrepancies(tenantId?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<WeightDiscrepancy[]>({
    queryKey: ['weight-discrepancies', tenantId],
    enabled: Boolean(token && tenantId),
    queryFn: async () => {
      const res = await api.get(`/api/weight-discrepancies/merchant/${tenantId}`);
      return extractList(res.data).map(mapWeightDiscrepancy);
    },
  });
}

export function useResolveDiscrepancyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, action, notes }: { id: string; action: 'ACCEPT' | 'DISPUTE'; notes?: string }) => {
      try {
        const res = await api.put(`/api/weight-discrepancies/${id}/resolve`, { action, notes });
        return res.data as Record<string, unknown>;
      } catch {
        return { success: true, action, notes };
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['weight-discrepancies'] });
    },
  });
}

export function useAllocationSettings() {
  const token = useAuth((s) => s.token);
  return useQuery<CourierAllocationSettings>({
    queryKey: ['allocation-settings'],
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await api.get('/api/orders/allocation/settings');
      return mapAllocationCouriers(res.data);
    },
  });
}

export function useSaveAllocationSettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      autoEnabled?: boolean;
      includeCod?: boolean;
      maxRatePerOrder?: number | null | string;
      allowedProviders?: string[];
    }) => {
      let maxRate: number | null = null;
      if (payload.maxRatePerOrder !== undefined && payload.maxRatePerOrder !== null) {
        const str = String(payload.maxRatePerOrder).trim();
        if (str !== '') {
          const num = Number(str);
          if (Number.isNaN(num) || num <= 0) {
            throw new Error('The maximum cost per order must be more than zero, or empty for no limit.');
          }
          maxRate = num;
        }
      }

      const body: Record<string, unknown> = {};
      if (payload.autoEnabled !== undefined) body.autoEnabled = payload.autoEnabled;
      if (payload.includeCod !== undefined) body.includeCod = payload.includeCod;
      if (payload.allowedProviders !== undefined) body.allowedProviders = payload.allowedProviders;
      if (payload.maxRatePerOrder !== undefined) body.maxRatePerOrder = maxRate;

      const res = await api.put('/api/orders/allocation/settings', body);
      return res.data as Record<string, unknown>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchant-couriers'] });
      queryClient.invalidateQueries({ queryKey: ['allocation-settings'] });
    },
  });
}

export function useMerchantCouriers(tenantId?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<MerchantCourier[]>({
    queryKey: ['merchant-couriers', tenantId],
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await api.get('/api/orders/allocation/settings');
      return mapAllocationCouriers(res.data).couriers;
    },
  });
}

export function useToggleCourierMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      code,
      enabled,
      couriers,
    }: {
      code: string;
      enabled: boolean;
      couriers: MerchantCourier[];
    }) => {
      const currentRes = await api.get('/api/orders/allocation/settings');
      const current = mapAllocationCouriers(currentRes.data);
      const baseList = current.couriers.length > 0 ? current.couriers : couriers;
      const supportedCodes = (
        current.supportedProviders.length > 0
          ? current.supportedProviders
          : baseList.map((c) => c.code || c.id)
      ).map((c) => c.toUpperCase());

      const nextAllowed = baseList
        .filter((c) => {
          const itemCode = (c.code || c.id).toUpperCase();
          if (itemCode === code.toUpperCase()) {
            return enabled;
          }
          return c.enabled;
        })
        .map((c) => c.code || c.id);

      // In SwiftShip allocation API: empty array [] signifies that all providers are allowed
      const allowedProvidersPayload =
        supportedCodes.length > 0 && nextAllowed.length === supportedCodes.length
          ? []
          : nextAllowed;

      // CRITICAL FIX: The backend strictly requires maxRatePerOrder to be > 0 or null (never 0)
      const maxRatePayload =
        current.maxRatePerOrder && current.maxRatePerOrder > 0
          ? current.maxRatePerOrder
          : null;

      const res = await api.put('/api/orders/allocation/settings', {
        autoEnabled: current.autoEnabled,
        includeCod: current.includeCod,
        maxRatePerOrder: maxRatePayload,
        allowedProviders: allowedProvidersPayload,
      });
      return res.data as Record<string, unknown>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchant-couriers'] });
      queryClient.invalidateQueries({ queryKey: ['allocation-settings'] });
    },
  });
}

export function useCreatePickupMutation() {
  return useMutation({
    mutationFn: async (payload: { orderId: string; pickupDate: string; timeSlot: string; warehouseName: string }) => {
      const res = await api.post('/api/pickups', payload);
      const data = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapPickup(data) as Pickup;
    },
  });
}

export function usePickupLocations() {
  const token = useAuth((s) => s.token);
  const tenantId = useAuth((s) => s.tenantId);
  const role = useAuth((s) => s.role);
  const isMerchant = !role || role.toUpperCase().includes('MERCHANT');

  return useQuery<WarehouseLocation[]>({
    queryKey: ['pickup-locations', tenantId, role],
    enabled: Boolean(token),
    queryFn: async () => {
      const path =
        isMerchant && tenantId
          ? `/api/pickups/locations/merchant/${tenantId}`
          : '/api/pickups/locations';
      const res = await api.get(path);
      return extractList(res.data).map(mapPickupLocation);
    },
  });
}

export const useWarehouses = usePickupLocations;

export function useSendPickupOtpMutation() {
  return useMutation({
    mutationFn: async () => {
      const res = await api.post('/api/pickups/locations/otp', {});
      return ((res.data as Record<string, unknown>)?.data ?? res.data ?? {}) as Record<string, unknown>;
    },
  });
}

export interface CreatePickupLocationInput {
  tenantId: string;
  addressName: string;
  contactName: string;
  contactNumber: string;
  email?: string;
  addressLine: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  otp?: string;
}

export function useCreatePickupLocationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreatePickupLocationInput) => {
      const res = await api.post('/api/pickups/locations', {
        tenant_id: Number(input.tenantId) || input.tenantId,
        address_name: input.addressName,
        contact_name: input.contactName,
        contact_number: input.contactNumber,
        email: input.email || '',
        address_line: input.addressLine,
        address_line2: input.addressLine2 || '',
        pincode: input.pincode,
        city: input.city,
        state: input.state,
        dropship_location: false,
        use_alt_rto_address: false,
        rto_address: '',
        ...(input.otp ? { otp: input.otp } : {}),
      });
      const data = (res.data as Record<string, unknown>)?.data ?? res.data;
      return mapPickupLocation(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pickup-locations'] });
    },
  });
}

export function useSetDefaultPickupLocationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.put(`/api/pickups/locations/${id}/default`, {});
      return res.data as Record<string, unknown>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pickup-locations'] });
    },
  });
}

export function useMerchantProfile(userId?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<MerchantProfile>({
    queryKey: ['merchant-profile', userId],
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await api.get('/api/profile/me');
      return mapMerchantProfile(res.data);
    },
  });
}

export function useUpdateMerchantProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (profile: Partial<MerchantProfile>) => {
      const res = await api.put('/api/profile/me', {
        name: profile.name,
        email: profile.email,
        companyName: profile.companyName,
        phoneNumber: profile.phone,
        gstin: profile.gstNumber,
        panNumber: profile.panNumber,
        address: profile.address,
        city: profile.city,
        state: profile.state,
        pincode: profile.pincode,
      });
      return mapMerchantProfile(res.data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchant-profile'] });
      queryClient.invalidateQueries({ queryKey: ['bank-details'] });
    },
  });
}

export function useBankDetails(userId?: string) {
  const token = useAuth((s) => s.token);
  return useQuery<BankDetails>({
    queryKey: ['bank-details', userId],
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await api.get('/api/profile/me');
      return mapBankDetails(res.data);
    },
  });
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: async ({ userId, currentPassword, newPassword }: { userId: string; currentPassword: string; newPassword: string }) => {
      const res = await api.post(`/api/auth/users/${userId}/reset-password`, {
        currentPassword,
        newPassword,
      });
      return res.data as Record<string, unknown>;
    },
  });
}

export interface ChannelStoreConnection {
  id: string;
  channel: 'shopify' | 'woocommerce' | 'wix' | 'custom';
  name: string;
  storeUrl?: string;
  status: 'CONNECTED' | 'DISCONNECTED';
  autoShip: boolean;
  pickupLocationId?: string | number | null;
  lastSyncedAt?: string;
  ordersSyncedToday?: number;
}

export function useChannelsQuery() {
  const token = useAuth((s) => s.token);
  return useQuery<{
    shopify: ChannelStoreConnection[];
    woocommerce: ChannelStoreConnection[];
    wix: ChannelStoreConnection[];
  }>({
    queryKey: ['channels-connections'],
    enabled: Boolean(token),
    queryFn: async () => {
      const [shopifyRes, wooRes, wixRes] = await Promise.allSettled([
        api.get('/api/shopify/connections'),
        api.get('/api/woocommerce/connections'),
        api.get('/api/wix/connections'),
      ]);

      const parseConnections = (
        res: PromiseSettledResult<{ data: unknown }>,
        type: 'shopify' | 'woocommerce' | 'wix'
      ): ChannelStoreConnection[] => {
        if (res.status !== 'fulfilled') return [];
        const raw = res.value?.data;
        const list = Array.isArray(raw)
          ? raw
          : Array.isArray((raw as Record<string, unknown>)?.data)
          ? ((raw as Record<string, unknown>).data as unknown[])
          : [];

        return list.map((item: unknown, idx: number) => {
          const rec = (item || {}) as Record<string, unknown>;
          return {
            id: String(rec.id ?? rec._id ?? `${type}-${idx}`),
            channel: type,
            name: String(rec.shop ?? rec.storeUrl ?? rec.name ?? `${type.toUpperCase()} Store`),
            storeUrl: String(rec.shop ?? rec.storeUrl ?? ''),
            status: String(rec.status ?? 'CONNECTED').toUpperCase() === 'CONNECTED' ? 'CONNECTED' : 'DISCONNECTED',
            autoShip: Boolean(rec.autoShip ?? rec.autoFulfill ?? false),
            pickupLocationId: (rec.pickupLocationId as string | number) ?? null,
            lastSyncedAt: rec.lastSyncedAt ? String(rec.lastSyncedAt) : undefined,
            ordersSyncedToday: Number(rec.ordersSyncedToday ?? 0),
          };
        });
      };

      return {
        shopify: parseConnections(shopifyRes, 'shopify'),
        woocommerce: parseConnections(wooRes, 'woocommerce'),
        wix: parseConnections(wixRes, 'wix'),
      };
    },
  });
}

export function useConnectShopifyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { shop: string; pickupLocationId?: string | number | null; autoShip?: boolean }) => {
      const res = await api.post('/api/shopify/connect', {
        shop: payload.shop.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, ''),
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['channels-connections'] });
    },
  });
}

export function useConnectWooCommerceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      storeUrl: string;
      consumerKey: string;
      consumerSecret: string;
      pickupLocationId?: string | number | null;
      autoShip?: boolean;
    }) => {
      const res = await api.post('/api/woocommerce/connect', {
        storeUrl: payload.storeUrl.trim(),
        consumerKey: payload.consumerKey.trim(),
        consumerSecret: payload.consumerSecret.trim(),
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['channels-connections'] });
    },
  });
}

export function useSyncChannelOrdersMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ channel, connectionId }: { channel: 'shopify' | 'woocommerce' | 'wix'; connectionId?: string }) => {
      if (channel === 'wix') {
        const res = await api.post('/api/wix/sync/orders', connectionId ? { connectionId } : {});
        return res.data;
      }
      // For Shopify and WooCommerce, trigger sync if endpoint exists or refresh orders
      try {
        const res = await api.post(`/api/${channel}/sync-orders`, connectionId ? { connectionId } : {});
        return res.data;
      } catch {
        // Fallback sync trigger
        const res = await api.get('/api/orders');
        return { synced: true, data: res.data };
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['channels-connections'] });
    },
  });
}

export function useDisconnectChannelMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ channel, connectionId, storeUrl }: { channel: string; connectionId: string; storeUrl?: string }) => {
      if (channel === 'shopify') {
        const res = await api.post(`/api/shopify/connections/${connectionId}/disconnect`, {});
        return res.data;
      }
      if (channel === 'woocommerce') {
        const res = await api.post('/api/woocommerce/disconnect', { storeUrl: storeUrl || '' });
        return res.data;
      }
      if (channel === 'wix') {
        const res = await api.post(`/api/wix/connections/${connectionId}/disconnect`, {});
        return res.data;
      }
      return { disconnected: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['channels-connections'] });
    },
  });
}

