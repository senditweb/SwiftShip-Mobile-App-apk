import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Tag,
  Trash2,
  Truck,
  WifiOff,
} from 'lucide-react';
import { OfflineDraftsBanner } from '../components/OfflineDraftsBanner';
import { OrderTrackingTimeline } from '../components/OrderTrackingTimeline';
import { ShippingLabelCard, type DocumentPrintMode } from '../components/ShippingLabelCard';
import { OrderStatusLabel } from '../components/StatusText';
import { WhatsAppModal } from '../components/WhatsAppModal';
import {
  useCourierOptions,
  useCreateOrderMutation,
  useCreatePickupMutation,
  useInitiateRtoMutation,
  useMerchantProfile,
  useOrder,
  useOrderLabel,
  useOrderStatusHistory,
  useOrders,
  usePickupLocations,
  useRequestReattemptMutation,
  useShipOrderMutation,
  useSyncOrderTrackingMutation,
  type CreateOrderInput,
} from '../hooks/useOrders';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getApiErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import {
  calculateGstBreakdown,
  formatCurrency,
  formatDate,
  isActive,
  isCOD,
  isNDR,
  isRTO,
  isSafeWebUrl,
} from '../lib/mappers';
import {
  clearWorkingDraft,
  isNetworkOrUnstableError,
  loadWorkingDraft,
  saveWorkingDraft,
  useOfflineOrderQueue,
  type OfflineOrderDraft,
  type OfflineOrderFormSnapshot,
} from '../lib/offline-order-queue';
import { loadLabelPrefs } from '../lib/label-prefs';
import {
  GST_RATE_OPTIONS,
  resolveOrderGstRate,
  saveOrderGstRate,
  type GstPricingMode,
} from '../lib/order-gst-store';
import { buildOrdersDocumentPdf, type PdfGenerationResult } from '../lib/pdf-generator';
import { useAppRouter } from '../lib/router';
import { loadLocalProfile, mergeWarehouses, useWarehouses } from '../lib/warehouse-store';
import type { OrderItem, PaymentMethod } from '../lib/types';

export const OrderDetailScreen: React.FC<{ id: string }> = ({ id }) => {
  const { navigate } = useAppRouter();
  const { role, userId } = useAuth();
  const ordersQuery = useOrders();
  const orderQuery = useOrder(id);
  const cachedOrder = useMemo(
    () => (ordersQuery.data ?? []).find((o) => o.id === id || o.orderNumber === id),
    [ordersQuery.data, id]
  );
  const resolvedId = orderQuery.data?.id || cachedOrder?.id || id;
  const historyQuery = useOrderStatusHistory(resolvedId);
  const syncTrackingMutation = useSyncOrderTrackingMutation();
  const initiateRtoMutation = useInitiateRtoMutation();
  const requestReattemptMutation = useRequestReattemptMutation();
  const [waOpen, setWaOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const canSync = (role ?? '').toUpperCase().includes('ADMIN');

  const order = orderQuery.data ?? cachedOrder;

  if (!order && orderQuery.isLoading) {
    return <div className="p-6 rounded-2xl bg-white border border-[#E5E7EB] text-sm text-[#6B7280]">Loading order details...</div>;
  }

  if (!order) {
    return (
      <div className="p-6 rounded-2xl bg-white border border-[#E5E7EB] space-y-3">
        <p className="text-sm text-[#DC2626] font-medium">
          {orderQuery.error ? getApiErrorMessage(orderQuery.error) : 'Order not found.'}
        </p>
        <button
          type="button"
          onClick={() => void orderQuery.refetch()}
          className="h-11 px-4 rounded-xl border border-[#E5E7EB] text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  const handleInitiateRto = async () => {
    setFeedback(null);
    try {
      await initiateRtoMutation.mutateAsync({ id: order.id, reason: 'Merchant requested RTO from mobile' });
      setFeedback('RTO initiated successfully.');
    } catch (e) {
      setFeedback(getApiErrorMessage(e));
    }
  };

  const handleRequestReattempt = async () => {
    setFeedback(null);
    try {
      await requestReattemptMutation.mutateAsync({ id: order.id, notes: 'Merchant requested re-attempt from mobile' });
      setFeedback('Re-attempt request submitted successfully to courier partner.');
    } catch (e) {
      setFeedback(getApiErrorMessage(e));
    }
  };

  const handleSendWhatsAppAlert = () => {
    const phone = order.receiverPhone || '';
    const cleanPhone = phone.replace(/\D/g, '');
    const msg = encodeURIComponent(
      `Hello ${order.receiverName}, your order #${order.orderNumber} is on the way via ${order.courierPartner || 'SwiftShip'}. AWB: ${order.awbNumber || 'Pending'}. Track live: https://swiftship.sendit.co.in/track/${order.awbNumber || order.orderNumber}`
    );
    window.open(cleanPhone ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${msg}` : `https://wa.me/?text=${msg}`, '_blank');
  };

  return (
    <div className="space-y-4">
      {/* WhatsApp Dispatch Alert Banner */}
      <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-2xl p-4 shadow-2xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-emerald-900">WhatsApp Dispatch Alert</p>
            <p className="text-[11px] text-emerald-700 truncate mt-0.5">
              Send tracking link &amp; AWB details instantly to {order.receiverPhone || 'buyer'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSendWhatsAppAlert}
          className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 active:scale-[0.98] transition shrink-0 flex items-center gap-1.5 shadow-2xs"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>Send Alert</span>
        </button>
      </div>

      {/* NDR Action Center Box */}
      {isNDR(order.status) && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <h2 className="font-display text-sm font-bold text-rose-900">NDR Resolution Center</h2>
          </div>
          <p className="text-xs text-rose-800 leading-relaxed">
            Delivery attempt failed or buyer was unreachable. Raise a re-attempt request or update customer details immediately to prevent RTO return.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={requestReattemptMutation.isPending}
              onClick={handleRequestReattempt}
              className="h-10 px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 active:scale-[0.98] transition disabled:opacity-60 flex items-center gap-2"
            >
              {requestReattemptMutation.isPending ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <span>Request Re-attempt</span>
              )}
            </button>
            <button
              type="button"
              disabled={initiateRtoMutation.isPending}
              onClick={handleInitiateRto}
              className="h-10 px-4 rounded-xl border border-rose-300 bg-white text-rose-800 text-xs font-semibold hover:bg-rose-50 active:scale-[0.98] transition disabled:opacity-60"
            >
              {initiateRtoMutation.isPending ? 'Processing...' : 'Initiate RTO Return'}
            </button>
          </div>
        </div>
      )}
      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5">
        <div className="flex items-start justify-between gap-3 min-w-0">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-lg font-bold text-[#111827] truncate">{order.orderNumber}</p>
            <p className="text-xs text-[#6B7280] mt-0.5 truncate">
              Created {formatDate(order.createdAt)} · {isCOD(order.paymentMethod) ? 'COD' : 'PREPAID'}
            </p>
          </div>
          <OrderStatusLabel status={order.status} className="shrink-0" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-4 border-t border-[#E5E7EB]">
          <div>
            <p className="text-xs text-[#6B7280]">Order Amount</p>
            <p className="font-mono text-sm font-bold text-[#111827] tabular-nums mt-0.5">
              {formatCurrency(order.orderAmount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B7280]">Freight Charge</p>
            <p className="font-mono text-sm font-bold text-[#111827] tabular-nums mt-0.5">
              {formatCurrency(order.freightCharge)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B7280]">Weight</p>
            <p className="font-mono text-sm font-bold text-[#111827] tabular-nums mt-0.5">
              {order.weight} kg
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B7280]">AWB / Courier</p>
            <p className="font-mono text-xs font-semibold text-[#111827] mt-0.5 truncate">
              {order.awbNumber || 'Unassigned'}
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-white border border-[#3B82F6]/30 px-4 py-3 text-xs font-medium text-[#111827]">
          {feedback}
        </div>
      )}

      <OrderTrackingTimeline
        order={order}
        history={historyQuery.data}
        loading={historyQuery.isLoading}
        isFetching={historyQuery.isFetching || orderQuery.isFetching}
        canSync={canSync}
        syncing={syncTrackingMutation.isPending}
        onRefresh={() => {
          void orderQuery.refetch();
          void historyQuery.refetch();
        }}
        onSyncTracking={async () => {
          setFeedback(null);
          try {
            const res = await syncTrackingMutation.mutateAsync(order.id);
            setFeedback(String(res.message ?? 'Tracking synced with courier.'));
          } catch (e) {
            setFeedback(getApiErrorMessage(e));
          }
        }}
      />

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-[#111827]">Receiver Details</h2>
          <button
            type="button"
            onClick={() => setWaOpen(true)}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#16A34A] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#15803D]"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp / Call
          </button>
        </div>
        <p className="text-sm font-semibold text-[#111827]">{order.receiverName}</p>
        <p className="text-xs text-[#6B7280]">
          {order.receiverAddress || 'No street address'}
          {order.receiverCity ? `, ${order.receiverCity}` : ''}
          {order.receiverState ? `, ${order.receiverState}` : ''}
          {order.receiverPincode ? ` - ${order.receiverPincode}` : ''}
        </p>
        <p className="text-xs font-mono text-[#111827]">{order.receiverPhone || '—'}</p>
      </div>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-[#111827]">Shipment Items &amp; Pickup</h2>
          <span className="text-xs text-[#6B7280]">{order.pickupLocation || 'Primary Warehouse'}</span>
        </div>
        {order.items && order.items.length > 0 ? (
          <div className="divide-y divide-[#E5E7EB]">
            {order.items.map((item, idx) => (
              <div key={`${item.name}-${idx}`} className="py-2 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#111827]">
                    {item.name} {item.sku ? <span className="font-mono text-[#6B7280]">({item.sku})</span> : null}
                  </p>
                  <p className="text-[#6B7280]">
                    Qty {item.quantity} · {item.weight} kg
                  </p>
                </div>
                <span className="font-mono font-semibold text-[#111827] tabular-nums">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#111827] font-medium">
              {order.itemName || 'Parcel Shipment'} × {order.itemQuantity || 1}
            </span>
            <span className="font-mono font-semibold text-[#111827] tabular-nums">
              {formatCurrency(order.orderAmount)}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => navigate({ name: 'courier-assignment', orderId: order.id })}
          className="h-12 rounded-xl bg-[#3B82F6] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#2563EB]"
        >
          <Truck className="w-4 h-4" />
          Assign / Change Courier
        </button>

        <button
          type="button"
          onClick={() => navigate({ name: 'label-pickup', orderId: order.id })}
          className="h-12 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#F5F6FA]"
        >
          <Tag className="w-4 h-4 text-[#3B82F6]" />
          Label &amp; Pickup
        </button>

        <button
          type="button"
          onClick={() => navigate({ name: 'invoice', id: order.id })}
          className="h-12 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#F5F6FA]"
        >
          <FileText className="w-4 h-4 text-[#3B82F6]" />
          GST Invoice ({resolveOrderGstRate(order, userId)}%)
        </button>

        {isActive(order.status) && !isRTO(order.status) && (
          <button
            type="button"
            disabled={initiateRtoMutation.isPending}
            onClick={() => void handleInitiateRto()}
            className="h-12 rounded-xl border border-[#F59E0B]/40 bg-white text-[#F59E0B] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#F59E0B]/5"
          >
            <RotateCcw className="w-4 h-4" />
            {initiateRtoMutation.isPending ? 'Initiating RTO...' : 'Initiate RTO'}
          </button>
        )}
      </div>

      <WhatsAppModal
        isOpen={waOpen}
        onClose={() => setWaOpen(false)}
        receiverName={order.receiverName}
        receiverPhone={order.receiverPhone}
        orderNumber={order.orderNumber}
        awbNumber={order.awbNumber}
      />
    </div>
  );
};

export const CreateShipmentScreen: React.FC<{ initialDraftId?: string }> = ({ initialDraftId }) => {
  const { navigate } = useAppRouter();
  const { userId } = useAuth();
  const isOnline = useOnlineStatus();
  const createOrder = useCreateOrderMutation();
  const pickupQuery = usePickupLocations();
  const { warehouses: localWarehouses, addWarehouse } = useWarehouses();
  const drafts = useOfflineOrderQueue((s) => s.items);
  const saveDraftItem = useOfflineOrderQueue((s) => s.saveItem);
  const removeDraftItem = useOfflineOrderQueue((s) => s.removeItem);

  const warehouses = useMemo(
    () => mergeWarehouses(pickupQuery.data ?? [], localWarehouses),
    [pickupQuery.data, localWarehouses]
  );
  const defaultWarehouse = warehouses.find((w) => w.isDefault)?.name || warehouses[0]?.name || 'Primary Warehouse';

  const initialSource = useMemo<OfflineOrderFormSnapshot | null>(() => {
    if (initialDraftId) {
      const match = drafts.find((d) => d.id === initialDraftId);
      if (match) return match.form;
    }
    return loadWorkingDraft(userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [activeDraftId, setActiveDraftId] = useState<string | null>(() => {
    if (initialDraftId && drafts.some((d) => d.id === initialDraftId)) {
      return initialDraftId;
    }
    return null;
  });
  const [draftFeedback, setDraftFeedback] = useState<{
    kind: 'draft' | 'queued' | 'error';
    msg: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    initialSource?.paymentMethod ?? 'PREPAID'
  );
  const [receiverName, setReceiverName] = useState(initialSource?.receiverName ?? '');
  const [receiverPhone, setReceiverPhone] = useState(initialSource?.receiverPhone ?? '');
  const [receiverAddress, setReceiverAddress] = useState(initialSource?.receiverAddress ?? '');
  const [receiverCity, setReceiverCity] = useState(initialSource?.receiverCity ?? '');
  const [receiverState, setReceiverState] = useState(initialSource?.receiverState ?? '');
  const [receiverPincode, setReceiverPincode] = useState(initialSource?.receiverPincode ?? '');
  const [pickupLocation, setPickupLocation] = useState(
    initialSource?.pickupLocation || defaultWarehouse
  );

  useEffect(() => {
    if (defaultWarehouse && (!pickupLocation || pickupLocation === 'Primary Warehouse')) {
      setPickupLocation(defaultWarehouse);
    }
  }, [defaultWarehouse, pickupLocation]);

  const [showAddWarehouse, setShowAddWarehouse] = useState(false);
  const [whName, setWhName] = useState('');
  const [whContact, setWhContact] = useState('');
  const [whPhone, setWhPhone] = useState('');
  const [whAddress, setWhAddress] = useState('');
  const [whCity, setWhCity] = useState('');
  const [whState, setWhState] = useState('');
  const [whPincode, setWhPincode] = useState('');

  const [items, setItems] = useState<OrderItem[]>(
    initialSource?.items && initialSource.items.length > 0
      ? initialSource.items
      : [{ name: '', sku: '', quantity: 1, price: 0, weight: 0.5 }]
  );
  const [customOrderAmount, setCustomOrderAmount] = useState(
    initialSource?.customOrderAmount ?? ''
  );
  const [customWeight, setCustomWeight] = useState(initialSource?.customWeight ?? '');
  const [codAmount, setCodAmount] = useState(initialSource?.codAmount ?? '');
  const [gstRate, setGstRate] = useState<number>(initialSource?.gstRate ?? 18);
  const [gstMode, setGstMode] = useState<GstPricingMode>(initialSource?.gstMode ?? 'INCLUSIVE');

  const applySnapshot = (snap: OfflineOrderFormSnapshot) => {
    setPaymentMethod(snap.paymentMethod ?? 'PREPAID');
    setReceiverName(snap.receiverName ?? '');
    setReceiverPhone(snap.receiverPhone ?? '');
    setReceiverAddress(snap.receiverAddress ?? '');
    setReceiverCity(snap.receiverCity ?? '');
    setReceiverState(snap.receiverState ?? '');
    setReceiverPincode(snap.receiverPincode ?? '');
    setPickupLocation(snap.pickupLocation || defaultWarehouse);
    setItems(
      snap.items && snap.items.length > 0
        ? snap.items
        : [{ name: '', sku: '', quantity: 1, price: 0, weight: 0.5 }]
    );
    setCustomOrderAmount(snap.customOrderAmount ?? '');
    setCustomWeight(snap.customWeight ?? '');
    setCodAmount(snap.codAmount ?? '');
    setGstRate(typeof snap.gstRate === 'number' ? snap.gstRate : 18);
    setGstMode(snap.gstMode ?? 'INCLUSIVE');
  };

  useEffect(() => {
    if (!initialDraftId) return;
    const match = drafts.find((d) => d.id === initialDraftId);
    if (match) {
      applySnapshot(match.form);
      setActiveDraftId(match.id);
      setDraftFeedback(null);
      setSubmitError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDraftId]);

  const resetForm = () => {
    setActiveDraftId(null);
    setPaymentMethod('PREPAID');
    setReceiverName('');
    setReceiverPhone('');
    setReceiverAddress('');
    setReceiverCity('');
    setReceiverState('');
    setReceiverPincode('');
    setPickupLocation(defaultWarehouse);
    setItems([{ name: '', sku: '', quantity: 1, price: 0, weight: 0.5 }]);
    setCustomOrderAmount('');
    setCustomWeight('');
    setCodAmount('');
    setGstRate(18);
    setGstMode('INCLUSIVE');
    clearWorkingDraft(userId);
  };

  // Auto-save in-progress form fields so unstable networks or accidental refreshes don't lose work
  useEffect(() => {
    if (activeDraftId) return;
    const hasContent = Boolean(
      receiverName.trim() ||
        receiverPhone.trim() ||
        receiverAddress.trim() ||
        receiverCity.trim() ||
        receiverPincode.trim() ||
        items.some((it) => it.name.trim() || Number(it.price) > 0) ||
        customOrderAmount.trim()
    );
    if (!hasContent) {
      clearWorkingDraft(userId);
      return;
    }
    saveWorkingDraft(userId, {
      paymentMethod,
      receiverName,
      receiverPhone,
      receiverAddress,
      receiverCity,
      receiverState,
      receiverPincode,
      pickupLocation,
      items,
      customOrderAmount,
      customWeight,
      codAmount,
      gstRate,
      gstMode,
    });
  }, [
    activeDraftId,
    userId,
    paymentMethod,
    receiverName,
    receiverPhone,
    receiverAddress,
    receiverCity,
    receiverState,
    receiverPincode,
    pickupLocation,
    items,
    customOrderAmount,
    customWeight,
    codAmount,
    gstRate,
    gstMode,
  ]);

  const computedAmount = items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
  const computedWeight = Number(
    items.reduce((sum, item) => sum + (Number(item.weight) || 0) * (Number(item.quantity) || 1), 0).toFixed(2)
  );
  const totalQuantity = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);

  const rawOrderAmount = customOrderAmount !== '' ? Number(customOrderAmount) || 0 : computedAmount;
  const effectiveAmount =
    gstMode === 'EXCLUSIVE' && gstRate > 0
      ? Number((rawOrderAmount * (1 + gstRate / 100)).toFixed(2))
      : rawOrderAmount;
  const gstPreview = calculateGstBreakdown(effectiveAmount, gstRate / 100);
  const effectiveWeight = customWeight !== '' ? Number(customWeight) || 0.5 : Math.max(0.1, computedWeight);

  const updateItem = (index: number, patch: Partial<OrderItem>) => {
    setItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it)));
  };

  const addItemRow = () => {
    setItems((prev) => [...prev, { name: '', sku: '', quantity: 1, price: 0, weight: 0.5 }]);
  };

  const removeItemRow = (index: number) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev));
  };

  const handleSaveWarehouseInline = () => {
    if (!whName.trim()) return;
    const created = addWarehouse({
      name: whName.trim(),
      contactName: whContact.trim() || 'Dispatch Desk',
      phone: whPhone.trim(),
      address: whAddress.trim(),
      city: whCity.trim(),
      state: whState.trim(),
      pincode: whPincode.trim(),
      isDefault: false,
    });
    setPickupLocation(created.name);
    setWhName('');
    setWhContact('');
    setWhPhone('');
    setWhAddress('');
    setWhCity('');
    setWhState('');
    setWhPincode('');
    setShowAddWarehouse(false);
  };

  const buildOrderPayloadAndSnapshot = (): {
    snapshot: OfflineOrderFormSnapshot;
    payload: CreateOrderInput;
  } => {
    const cleanedItems: OrderItem[] = items.map((it) => ({
      name: it.name.trim() || 'Parcel Item',
      sku: it.sku?.trim() || undefined,
      quantity: Math.max(1, Number(it.quantity) || 1),
      price: Math.max(0, Number(it.price) || 0),
      weight: Math.max(0.1, Number(it.weight) || 0.5),
    }));
    const itemSummary = cleanedItems.map((it) => `${it.name} × ${it.quantity}`).join(', ');

    const snapshot: OfflineOrderFormSnapshot = {
      paymentMethod,
      receiverName,
      receiverPhone,
      receiverAddress,
      receiverCity,
      receiverState,
      receiverPincode,
      pickupLocation: pickupLocation.trim() || defaultWarehouse,
      items,
      customOrderAmount,
      customWeight,
      codAmount,
      gstRate,
      gstMode,
    };

    const payload: CreateOrderInput = {
      paymentMethod,
      receiverName: receiverName.trim(),
      receiverPhone: receiverPhone.trim(),
      receiverAddress: receiverAddress.trim(),
      receiverCity: receiverCity.trim(),
      receiverState: receiverState.trim(),
      receiverPincode: receiverPincode.trim(),
      pickupLocation: pickupLocation.trim() || defaultWarehouse,
      itemName: itemSummary,
      itemQuantity: totalQuantity,
      items: cleanedItems,
      weight: effectiveWeight,
      length: 15,
      width: 12,
      height: 10,
      orderAmount: effectiveAmount,
      codAmount: isCOD(paymentMethod) ? Number(codAmount || effectiveAmount) || 0 : 0,
    };

    return { snapshot, payload };
  };

  const handleSaveDraft = () => {
    setSubmitError(null);
    const { snapshot, payload } = buildOrderPayloadAndSnapshot();
    const saved = saveDraftItem({
      id: activeDraftId ?? undefined,
      userId,
      status: 'DRAFT',
      form: snapshot,
      payload,
    });
    setActiveDraftId(saved.id);
    clearWorkingDraft(userId);
    setDraftFeedback({
      kind: 'draft',
      msg: 'Order draft saved offline on this device. Edit or queue it whenever ready.',
    });
  };

  const handleLoadDraft = (draft: OfflineOrderDraft) => {
    applySnapshot(draft.form);
    setActiveDraftId(draft.id);
    setDraftFeedback(null);
    setSubmitError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setDraftFeedback(null);

    const { snapshot, payload } = buildOrderPayloadAndSnapshot();

    if (!isOnline) {
      saveDraftItem({
        id: activeDraftId ?? undefined,
        userId,
        status: 'QUEUED',
        form: snapshot,
        payload,
        lastError: 'Offline — queued for automatic sync when connected',
      });
      resetForm();
      setDraftFeedback({
        kind: 'queued',
        msg: 'Offline: Order queued locally and will sync automatically once connected.',
      });
      return;
    }

    try {
      const created = await createOrder.mutateAsync(payload);
      saveOrderGstRate(
        userId,
        { orderId: created.id, orderNumber: created.orderNumber },
        gstRate
      );
      if (activeDraftId) {
        removeDraftItem(activeDraftId);
      }
      clearWorkingDraft(userId);
      navigate({ name: 'courier-assignment', orderId: created.id });
    } catch (err) {
      if (isNetworkOrUnstableError(err)) {
        saveDraftItem({
          id: activeDraftId ?? undefined,
          userId,
          status: 'QUEUED',
          form: snapshot,
          payload,
          lastError: 'Network unstable — waiting to auto-sync',
        });
        resetForm();
        setDraftFeedback({
          kind: 'queued',
          msg: 'Connection unstable — order queued locally and will sync automatically once connected.',
        });
      } else {
        setSubmitError(getApiErrorMessage(err));
      }
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">Create Shipment</h1>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Synced to SwiftShip · Save drafts or queue orders when offline
            </p>
          </div>
          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline Queue Ready</span>
            </span>
          )}
        </div>

        {!isOnline && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
            <WifiOff className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              You&apos;re offline. You can save incomplete drafts or queue completed orders — queued orders will sync automatically as soon as your connection returns.
            </span>
          </div>
        )}

        {activeDraftId && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">Editing saved offline draft</span>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setDraftFeedback(null);
              }}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Start Fresh Order
            </button>
          </div>
        )}

        {draftFeedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
              draftFeedback.kind === 'queued'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{draftFeedback.msg}</span>
            </div>
            {draftFeedback.kind === 'draft' && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setDraftFeedback(null);
                }}
                className="font-semibold underline shrink-0"
              >
                New Order
              </button>
            )}
          </div>
        )}

        {submitError && (
          <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/5 px-4 py-3 text-xs text-[#DC2626] font-medium">
            {submitError}
          </div>
        )}

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4">
        <div>
          <span className="block text-xs font-medium text-[#6B7280] mb-1.5">Payment Mode</span>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F5F6FA] border border-[#E5E7EB]">
            {(['PREPAID', 'COD'] as PaymentMethod[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaymentMethod(mode)}
                className={`h-10 rounded-lg text-xs font-semibold transition ${
                  paymentMethod === mode ? 'bg-[#3B82F6] text-white' : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="pickup-wh-select" className="block text-xs font-medium text-[#111827]">
              Pickup Warehouse
            </label>
            <button
              type="button"
              onClick={() => setShowAddWarehouse((prev) => !prev)}
              className="text-xs font-semibold text-[#3B82F6] flex items-center gap-1 hover:underline"
            >
              <MapPin className="w-3.5 h-3.5" />
              {showAddWarehouse ? 'Cancel' : '+ Add Warehouse'}
            </button>
          </div>
          <select
            id="pickup-wh-select"
            value={pickupLocation}
            onChange={(e) => setPickupLocation(e.target.value)}
            className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm text-[#111827]"
          >
            {warehouses.map((wh) => (
              <option key={wh.id} value={wh.name}>
                {wh.name}
                {wh.city ? ` (${wh.city}${wh.pincode ? ` - ${wh.pincode}` : ''})` : ''}
              </option>
            ))}
          </select>

          {showAddWarehouse && (
            <div className="rounded-xl border border-[#3B82F6]/30 bg-[#F5F6FA] p-3.5 space-y-3">
              <p className="text-xs font-bold text-[#111827]">New Pickup Warehouse</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="Warehouse Name (e.g. Delhi Hub)"
                  className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs"
                />
                <input
                  value={whPhone}
                  onChange={(e) => setWhPhone(e.target.value)}
                  placeholder="Contact Phone"
                  className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-mono"
                />
              </div>
              <input
                value={whAddress}
                onChange={(e) => setWhAddress(e.target.value)}
                placeholder="Street Address"
                className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs"
              />
              <div className="grid grid-cols-3 gap-2.5">
                <input
                  value={whCity}
                  onChange={(e) => setWhCity(e.target.value)}
                  placeholder="City"
                  className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs"
                />
                <input
                  value={whState}
                  onChange={(e) => setWhState(e.target.value)}
                  placeholder="State"
                  className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs"
                />
                <input
                  value={whPincode}
                  onChange={(e) => setWhPincode(e.target.value)}
                  placeholder="Pincode"
                  className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-mono"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveWarehouseInline}
                disabled={!whName.trim()}
                className="h-10 px-4 rounded-lg bg-[#3B82F6] text-white text-xs font-semibold disabled:opacity-50"
              >
                Save &amp; Select Warehouse
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1">Receiver Name</label>
            <input
              required
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              placeholder="Aarav Sharma"
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1">Receiver Phone</label>
            <input
              required
              type="tel"
              value={receiverPhone}
              onChange={(e) => setReceiverPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#111827] mb-1">Delivery Address</label>
          <input
            required
            value={receiverAddress}
            onChange={(e) => setReceiverAddress(e.target.value)}
            placeholder="House 42, Indiranagar 100ft Rd"
            className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1">City</label>
            <input
              required
              value={receiverCity}
              onChange={(e) => setReceiverCity(e.target.value)}
              placeholder="Bengaluru"
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1">State</label>
            <input
              required
              value={receiverState}
              onChange={(e) => setReceiverState(e.target.value)}
              placeholder="Karnataka"
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1">Pincode</label>
            <input
              required
              value={receiverPincode}
              onChange={(e) => setReceiverPincode(e.target.value)}
              placeholder="560038"
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#111827]">Order Items ({items.length})</h2>
            <p className="text-xs text-[#6B7280]">Add one or multiple products inside this shipment</p>
          </div>
          <button
            type="button"
            onClick={addItemRow}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#3B82F6]/10 text-[#3B82F6] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#3B82F6]/15"
          >
            <Plus className="w-4 h-4" />
            Add Item
          </button>
        </div>

        <div className="space-y-3">
          {items.map((item, idx) => (
            <div key={idx} className="rounded-xl border border-[#E5E7EB] bg-[#F5F6FA]/70 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#6B7280]">Item #{idx + 1}</span>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItemRow(idx)}
                    aria-label={`Remove item ${idx + 1}`}
                    className="min-h-[36px] px-2 rounded-lg text-xs font-medium text-[#DC2626] hover:bg-[#DC2626]/10 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Item Name</label>
                  <input
                    required
                    value={item.name}
                    onChange={(e) => updateItem(idx, { name: e.target.value })}
                    placeholder="Cotton Jacket"
                    className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">SKU (optional)</label>
                  <input
                    value={item.sku ?? ''}
                    onChange={(e) => updateItem(idx, { sku: e.target.value })}
                    placeholder="SKU-101"
                    className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Qty</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Unit Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={item.price || ''}
                    onChange={(e) => updateItem(idx, { price: Number(e.target.value) || 0 })}
                    placeholder="699"
                    className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    required
                    value={item.weight}
                    onChange={(e) => updateItem(idx, { weight: Number(e.target.value) || 0.1 })}
                    className="w-full h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 pt-2 border-t border-[#E5E7EB]">
          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1">
              Total Weight (kg)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={customWeight !== '' ? customWeight : effectiveWeight}
              onChange={(e) => setCustomWeight(e.target.value)}
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1">
              {gstMode === 'EXCLUSIVE' && gstRate > 0 ? 'Base Order Value (₹)' : 'Order Total (₹)'}
            </label>
            <input
              required
              type="number"
              min="1"
              value={customOrderAmount !== '' ? customOrderAmount : (computedAmount || '')}
              onChange={(e) => setCustomOrderAmount(e.target.value)}
              placeholder="1299"
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
            />
          </div>
          {isCOD(paymentMethod) && (
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-[#111827] mb-1">COD Collect (₹)</label>
              <input
                type="number"
                min="1"
                value={codAmount}
                onChange={(e) => setCodAmount(e.target.value)}
                placeholder={String(effectiveAmount || 1299)}
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
              />
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-[#E5E7EB] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#111827]">GST Rate (Tax Invoice)</span>
            <div className="inline-flex rounded-lg bg-[#F5F6FA] border border-[#E5E7EB] p-0.5">
              {(
                [
                  { id: 'INCLUSIVE', label: 'GST Inclusive' },
                  { id: 'EXCLUSIVE', label: 'Add GST (+Extra)' },
                ] as { id: GstPricingMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setGstMode(m.id)}
                  className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition ${
                    gstMode === m.id ? 'bg-white text-[#111827] shadow-2xs' : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {GST_RATE_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setGstRate(rate)}
                className={`min-h-[40px] rounded-xl border text-xs font-semibold transition ${
                  gstRate === rate
                    ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                    : 'border-[#E5E7EB] bg-[#F5F6FA] text-[#111827] hover:bg-white'
                }`}
              >
                {rate === 0 ? '0% Exempt' : `${rate}%`}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-[#6B7280] tabular-nums">
            Taxable Base: <span className="font-mono font-semibold text-[#111827]">{formatCurrency(gstPreview.baseAmount)}</span>
            {' · '}
            GST ({gstPreview.ratePercent}%): <span className="font-mono font-semibold text-[#111827]">{formatCurrency(gstPreview.totalTax)}</span>
            {' · '}
            Final Total: <span className="font-mono font-semibold text-[#111827]">{formatCurrency(gstPreview.grandTotal)}</span>
          </p>
        </div>
      </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="h-12 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#F5F6FA] transition"
          >
            <Bookmark className="w-4 h-4 text-[#3B82F6]" />
            <span>{activeDraftId ? 'Update Draft' : 'Save Draft'}</span>
          </button>

          <button
            type="submit"
            disabled={createOrder.isPending}
            className={`sm:col-span-2 h-12 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition ${
              isOnline
                ? 'bg-[#3B82F6] hover:bg-[#2563EB]'
                : 'bg-[#D97706] hover:bg-[#B45309]'
            }`}
          >
            {!isOnline && <CloudUpload className="w-4 h-4 shrink-0" />}
            <span>
              {createOrder.isPending
                ? 'Creating Order...'
                : isOnline
                ? `Create Order (${totalQuantity} items · ${formatCurrency(effectiveAmount)})`
                : `Queue Order (${totalQuantity} items · ${formatCurrency(effectiveAmount)})`}
            </span>
          </button>
        </div>
      </form>

      <OfflineDraftsBanner
        onLoadDraft={handleLoadDraft}
        activeDraftId={activeDraftId}
      />
    </div>
  );
};

export const CourierAssignmentScreen: React.FC<{ initialOrderId?: string }> = ({ initialOrderId }) => {
  const { navigate } = useAppRouter();
  const ordersQuery = useOrders();
  const [selectedOrderId, setSelectedOrderId] = useState(initialOrderId ?? '');
  const optionsQuery = useCourierOptions(selectedOrderId || undefined);
  const shipMutation = useShipOrderMutation();

  const orders = ordersQuery.data ?? [];
  const options = optionsQuery.data ?? [];

  const handleAssign = async (courierId: string, courierCode: string) => {
    if (!selectedOrderId) return;
    await shipMutation.mutateAsync({ orderId: selectedOrderId, courierId, courierCode });
    navigate({ name: 'order-detail', id: selectedOrderId });
  };

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
        Courier Assignment
      </h1>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4">
        <label htmlFor="select-order-assign" className="block text-xs font-medium text-[#6B7280] mb-1.5">
          Select Order
        </label>
        <select
          id="select-order-assign"
          value={selectedOrderId}
          onChange={(e) => setSelectedOrderId(e.target.value)}
          className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm text-[#111827]"
        >
          <option value="">Choose an order...</option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.orderNumber} · {o.receiverName} ({o.receiverCity || '—'})
            </option>
          ))}
        </select>
      </div>

      {shipMutation.isError && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/5 px-4 py-3 text-xs text-[#DC2626]">
          {getApiErrorMessage(shipMutation.error)}
        </div>
      )}

      {selectedOrderId && (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#E5E7EB]">
            <h2 className="font-display text-sm font-bold text-[#111827]">Available Courier Partners</h2>
          </div>
          {optionsQuery.isLoading ? (
            <div className="p-6 text-sm text-[#6B7280]">Fetching courier rates...</div>
          ) : optionsQuery.isError ? (
            <div className="p-6 text-sm text-[#DC2626]">{getApiErrorMessage(optionsQuery.error)}</div>
          ) : options.length === 0 ? (
            <div className="p-6 text-sm text-[#6B7280]">No courier options returned for this shipment.</div>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {options.map((opt) => (
                <div key={opt.id || opt.courierCode} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111827]">
                      {opt.courierName} · <span className="text-xs font-normal text-[#6B7280]">{opt.serviceType}</span>
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      EDD {opt.estimatedDays} · Freight {formatCurrency(opt.rate)}
                      {opt.codCharge > 0 ? ` + COD ${formatCurrency(opt.codCharge)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                      {formatCurrency(opt.totalCharge)}
                    </span>
                    <button
                      type="button"
                      disabled={shipMutation.isPending}
                      onClick={() => void handleAssign(opt.id, opt.courierCode)}
                      className="min-h-[44px] px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold hover:bg-[#2563EB]"
                    >
                      Ship
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const WarehouseSelect: React.FC<{ value: string; onChange: (val: string) => void }> = ({ value, onChange }) => {
  const pickupQuery = usePickupLocations();
  const { warehouses: localWarehouses } = useWarehouses();
  const warehouses = useMemo(
    () => mergeWarehouses(pickupQuery.data ?? [], localWarehouses),
    [pickupQuery.data, localWarehouses]
  );
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm text-[#111827]"
    >
      {warehouses.map((wh) => (
        <option key={wh.id} value={wh.name}>
          {wh.name}
          {wh.city ? ` (${wh.city}${wh.pincode ? ` - ${wh.pincode}` : ''})` : ''}
        </option>
      ))}
    </select>
  );
};

export const LabelPickupScreen: React.FC<{ initialOrderId?: string }> = ({ initialOrderId }) => {
  const { navigate } = useAppRouter();
  const ordersQuery = useOrders();
  const { userId, companyName } = useAuth();
  const profileQuery = useMerchantProfile(userId);
  const pickupQuery = usePickupLocations();
  const { warehouses: localWarehouses } = useWarehouses();
  const warehouses = useMemo(
    () => mergeWarehouses(pickupQuery.data ?? [], localWarehouses),
    [pickupQuery.data, localWarehouses]
  );
  const sellerProfile = profileQuery.data ?? loadLocalProfile(userId);
  const labelPrefs = useMemo(() => loadLabelPrefs(userId), [userId]);
  const defaultWarehouse = warehouses.find((w) => w.isDefault)?.name || warehouses[0]?.name || 'Primary Warehouse';
  const [selectedOrderId, setSelectedOrderId] = useState(initialOrderId ?? '');
  const [docMode, setDocMode] = useState<DocumentPrintMode>('clubbed');
  const [generatedPdf, setGeneratedPdf] = useState<PdfGenerationResult | null>(null);
  const labelQuery = useOrderLabel(selectedOrderId || undefined);
  const pickupMutation = useCreatePickupMutation();

  const [pickupDate, setPickupDate] = useState(new Date().toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState('10:00 AM - 02:00 PM');
  const [warehouseName, setWarehouseName] = useState(defaultWarehouse);

  useEffect(() => {
    if (defaultWarehouse && (!warehouseName || warehouseName === 'Primary Warehouse')) {
      setWarehouseName(defaultWarehouse);
    }
  }, [defaultWarehouse, warehouseName]);

  useEffect(() => {
    return () => {
      if (generatedPdf?.blobUrl) {
        URL.revokeObjectURL(generatedPdf.blobUrl);
      }
    };
  }, [generatedPdf]);

  const orders = ordersQuery.data ?? [];
  const selectedOrder = orders.find((o) => o.id === selectedOrderId);
  const matchedWh = selectedOrder
    ? warehouses.find((w) => w.name.toLowerCase() === (selectedOrder.pickupLocation || '').toLowerCase()) ??
      warehouses.find((w) => w.isDefault) ??
      warehouses[0] ??
      null
    : null;

  const handlePrintPdf = () => {
    if (!selectedOrder) return;
    if (generatedPdf?.blobUrl) {
      URL.revokeObjectURL(generatedPdf.blobUrl);
    }
    const result = buildOrdersDocumentPdf([selectedOrder], {
      mode: docMode,
      companyName,
      sellerProfile,
      warehouses,
      labelPrefs,
      userId,
    });
    setGeneratedPdf(result);
    try {
      window.print();
    } catch {
      // Ignore iframe print restrictions
    }
    result.save();
  };

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    await pickupMutation.mutateAsync({
      orderId: selectedOrderId,
      pickupDate,
      timeSlot,
      warehouseName,
    });
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight print:hidden">
        Label, Clubbed GST &amp; Pickup
      </h1>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 print:hidden">
        <label htmlFor="select-order-label" className="block text-xs font-medium text-[#6B7280] mb-1.5">
          Select Order
        </label>
        <select
          id="select-order-label"
          value={selectedOrderId}
          onChange={(e) => {
            setSelectedOrderId(e.target.value);
            setGeneratedPdf(null);
          }}
          className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm text-[#111827]"
        >
          <option value="">Choose an order...</option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.orderNumber} · {o.awbNumber || 'No AWB yet'}
            </option>
          ))}
        </select>
      </div>

      {selectedOrderId && (
        <>
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4 print:border-0 print:p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-1 p-1 bg-[#F5F6FA] border border-[#E5E7EB] rounded-xl overflow-x-auto max-w-full min-w-0">
                {(
                  [
                    { key: 'clubbed', label: 'Clubbed (Label + GST)' },
                    { key: 'label', label: 'Label Only' },
                    { key: 'invoice', label: 'GST Invoice' },
                  ] as { key: DocumentPrintMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setDocMode(m.key)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                      docMode === m.key ? 'bg-[#3B82F6] text-white' : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!selectedOrder}
                onClick={handlePrintPdf}
                className="min-h-[44px] px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold flex items-center gap-2 hover:bg-[#2563EB] disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                Download &amp; Print PDF
              </button>
            </div>

            {generatedPdf && (
              <div className="rounded-xl bg-[#16A34A]/10 border border-[#16A34A]/30 px-4 py-2.5 text-xs text-[#16A34A] flex flex-wrap items-center justify-between gap-2 print:hidden">
                <span className="font-semibold">PDF ready: {generatedPdf.filename}</span>
                <div className="flex items-center gap-3">
                  <a
                    href={generatedPdf.blobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open PDF
                  </a>
                  <a
                    href={generatedPdf.blobUrl}
                    download={generatedPdf.filename}
                    className="font-semibold underline inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save PDF
                  </a>
                </div>
              </div>
            )}

            {labelQuery.data?.labelUrl && isSafeWebUrl(labelQuery.data.labelUrl) ? (
              <a
                href={labelQuery.data.labelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-12 rounded-xl border border-[#3B82F6] text-[#3B82F6] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#3B82F6]/5 print:hidden"
              >
                <Printer className="w-4 h-4" />
                Open Courier Label PDF ({labelQuery.data.awbNumber || 'Download'})
              </a>
            ) : null}

            {selectedOrder && (
              <ShippingLabelCard
                order={selectedOrder}
                companyName={companyName}
                mode={docMode}
                sellerProfile={sellerProfile}
                warehouse={matchedWh}
                labelPrefs={labelPrefs}
              />
            )}
          </div>

          <form onSubmit={(e) => void handleSchedule(e)} className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4 print:hidden">
            <h2 className="font-display text-base font-bold text-[#111827]">Schedule Courier Pickup</h2>

            {pickupMutation.isSuccess && (
              <div className="rounded-xl bg-[#16A34A]/10 px-3.5 py-2.5 text-xs font-semibold text-[#16A34A] flex items-center gap-2">
                <Check className="w-4 h-4" />
                Pickup scheduled ({pickupMutation.data.status})
              </div>
            )}
            {pickupMutation.isError && (
              <div className="rounded-xl bg-[#DC2626]/10 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
                {getApiErrorMessage(pickupMutation.error)}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Pickup Date</label>
                <input
                  type="date"
                  required
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Time Slot</label>
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
                >
                  <option>10:00 AM - 02:00 PM</option>
                  <option>02:00 PM - 06:00 PM</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-[#111827]">Warehouse</label>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'warehouses' })}
                  className="text-xs font-semibold text-[#3B82F6] hover:underline"
                >
                  Manage Warehouses
                </button>
              </div>
              <WarehouseSelect value={warehouseName} onChange={setWarehouseName} />
            </div>

            <button
              type="submit"
              disabled={pickupMutation.isPending}
              className="w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] disabled:opacity-60"
            >
              {pickupMutation.isPending ? 'Scheduling...' : 'Schedule Pickup'}
            </button>
          </form>
        </>
      )}
    </div>
  );
};

export const InvoiceScreen: React.FC<{ id: string }> = ({ id }) => {
  const orderQuery = useOrder(id);
  const { userId, companyName } = useAuth();
  const profileQuery = useMerchantProfile(userId);
  const pickupQuery = usePickupLocations();
  const { warehouses: localWarehouses } = useWarehouses();
  const warehouses = useMemo(
    () => mergeWarehouses(pickupQuery.data ?? [], localWarehouses),
    [pickupQuery.data, localWarehouses]
  );
  const sellerProfile = profileQuery.data ?? loadLocalProfile(userId);
  const [selectedGstRate, setSelectedGstRate] = useState<number | null>(null);

  useEffect(() => {
    if (orderQuery.data) {
      setSelectedGstRate(resolveOrderGstRate(orderQuery.data, userId));
    }
  }, [orderQuery.data, userId]);

  if (orderQuery.isLoading) {
    return <div className="p-6 rounded-2xl bg-white border border-[#E5E7EB] text-sm text-[#6B7280]">Loading invoice...</div>;
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="p-6 rounded-2xl bg-white border border-[#E5E7EB] text-sm text-[#DC2626]">
        {orderQuery.error ? getApiErrorMessage(orderQuery.error) : 'Order not found.'}
      </div>
    );
  }

  const order = orderQuery.data;
  const activeGstRate =
    selectedGstRate !== null ? selectedGstRate : resolveOrderGstRate(order, userId);
  const gstDecimal = activeGstRate / 100;
  const gst = calculateGstBreakdown(order.orderAmount, gstDecimal);
  const matchedWh =
    warehouses.find((w) => w.name.toLowerCase() === (order.pickupLocation || '').toLowerCase()) ??
    warehouses.find((w) => w.isDefault) ??
    warehouses[0] ??
    null;
  const sellerName = sellerProfile?.companyName || companyName || 'SwiftShip Merchant';
  const sellerAddress = [
    matchedWh?.address || sellerProfile?.address,
    matchedWh?.city || sellerProfile?.city,
    matchedWh?.state || sellerProfile?.state,
    matchedWh?.pincode || sellerProfile?.pincode,
  ]
    .filter(Boolean)
    .join(', ');
  const sellerState = (matchedWh?.state || sellerProfile?.state || '').trim().toLowerCase();
  const receiverState = (order.receiverState || '').trim().toLowerCase();
  const isInterState = Boolean(sellerState && receiverState && sellerState !== receiverState);

  const handleGstRateChange = (rate: number) => {
    setSelectedGstRate(rate);
    saveOrderGstRate(userId, { orderId: order.id, orderNumber: order.orderNumber }, rate);
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
          {gst.ratePercent === 0 ? 'Bill of Supply (0% GST)' : 'GST Tax Invoice'}
        </h1>
        <button
          type="button"
          onClick={() => {
            const pdf = buildOrdersDocumentPdf([order], {
              mode: 'invoice',
              companyName,
              sellerProfile,
              warehouses,
              userId,
              gstRatePercent: activeGstRate,
            });
            try {
              window.print();
            } catch {
              // Ignore iframe print restrictions
            }
            pdf.save();
          }}
          className="h-11 px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold flex items-center gap-2 hover:bg-[#2563EB]"
        >
          <Download className="w-4 h-4" />
          Download / Print PDF
        </button>
      </div>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 space-y-2 print:hidden">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[#111827]">Select GST Slab for this Invoice</span>
          <span className="font-mono font-semibold text-[#3B82F6]">{activeGstRate}%</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {GST_RATE_OPTIONS.map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => handleGstRateChange(rate)}
              className={`min-h-[38px] rounded-xl border text-xs font-semibold transition ${
                activeGstRate === rate
                  ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                  : 'border-[#E5E7EB] bg-[#F5F6FA] text-[#111827] hover:bg-white'
              }`}
            >
              {rate === 0 ? '0% Nil' : `${rate}%`}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 space-y-5 print:border-[#111827]">
        <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-4 gap-4">
          <div>
            <p className="text-base font-bold text-[#111827]">{sellerName}</p>
            {sellerAddress ? <p className="text-xs text-[#6B7280] mt-0.5">{sellerAddress}</p> : null}
            <p className="text-xs text-[#6B7280] mt-0.5">
              {sellerProfile?.gstNumber
                ? `GSTIN: ${sellerProfile.gstNumber}`
                : gst.ratePercent === 0
                ? 'Bill of Supply · 0% GST Exempt'
                : `Tax Invoice · ${gst.ratePercent}% GST Included`}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono text-sm font-bold text-[#111827]">INV-{order.orderNumber}</p>
            <p className="text-xs text-[#6B7280]">{formatDate(order.createdAt)}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <p className="font-semibold text-[#6B7280] mb-1">Billed To</p>
            <p className="text-sm font-semibold text-[#111827]">{order.receiverName}</p>
            <p className="text-[#6B7280] mt-0.5">
              {order.receiverAddress}, {order.receiverCity} {order.receiverState} {order.receiverPincode}
            </p>
            <p className="font-mono text-[#111827] mt-0.5">{order.receiverPhone}</p>
          </div>
          <div>
            <p className="font-semibold text-[#6B7280] mb-1">Dispatch Details</p>
            <p className="text-[#111827]">Courier: {order.courierPartner || 'Standard'}</p>
            <p className="font-mono text-[#111827] mt-0.5">AWB: {order.awbNumber || 'Pending'}</p>
            <p className="text-[#111827] mt-0.5">Payment: {isCOD(order.paymentMethod) ? 'COD' : 'PREPAID'}</p>
            <p className="text-[#111827] mt-0.5">Place of Supply: {order.receiverState || order.receiverCity || 'India'}</p>
          </div>
        </div>

        <div className="border-t border-b border-[#E5E7EB] py-3 space-y-2 text-sm">
          {order.items && order.items.length > 0 ? (
            order.items.map((it, idx) => (
              <div key={`${it.name}-${idx}`} className="flex justify-between">
                <span className="text-[#111827] flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#6B7280]" />
                  {it.name} × {it.quantity}
                </span>
                <span className="font-mono tabular-nums text-[#111827]">
                  {formatCurrency(calculateGstBreakdown(it.price * it.quantity, gstDecimal).baseAmount)}
                </span>
              </div>
            ))
          ) : (
            <div className="flex justify-between">
              <span className="text-[#111827] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#6B7280]" />
                {order.itemName || 'Shipment Item'} × {order.itemQuantity || 1}
              </span>
              <span className="font-mono tabular-nums text-[#111827]">{formatCurrency(gst.baseAmount)}</span>
            </div>
          )}
          {gst.ratePercent === 0 ? (
            <div className="flex justify-between text-xs text-[#6B7280]">
              <span>GST (Exempt / Nil)</span>
              <span className="font-mono tabular-nums">{formatCurrency(0)}</span>
            </div>
          ) : isInterState ? (
            <div className="flex justify-between text-xs text-[#6B7280]">
              <span>IGST ({gst.ratePercent}%)</span>
              <span className="font-mono tabular-nums">{formatCurrency(gst.totalTax)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between text-xs text-[#6B7280]">
                <span>CGST ({gst.halfRatePercent}%)</span>
                <span className="font-mono tabular-nums">{formatCurrency(gst.cgst)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#6B7280]">
                <span>SGST ({gst.halfRatePercent}%)</span>
                <span className="font-mono tabular-nums">{formatCurrency(gst.sgst)}</span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-[#111827]">Grand Total</span>
          <span className="font-mono text-xl font-bold text-[#111827] tabular-nums">
            {formatCurrency(gst.grandTotal)}
          </span>
        </div>
      </div>
    </div>
  );
};
