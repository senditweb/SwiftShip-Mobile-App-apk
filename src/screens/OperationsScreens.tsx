import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Landmark,
  Layers,
  MapPin,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Search,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { OrderTrackingTimeline } from '../components/OrderTrackingTimeline';
import { ShippingLabelCard, type DocumentPrintMode } from '../components/ShippingLabelCard';
import { OrderStatusLabel } from '../components/StatusText';
import {
  useBulkAssignCourierMutation,
  useCodReconciliation,
  useConfirmCashMutation,
  useMerchantCouriers,
  useMerchantProfile,
  useOrderStatusHistory,
  useOrders,
  usePayoutDetail,
  usePendingPayouts,
  usePickupLocations,
  useReleasePayoutMutation,
  useResolveDiscrepancyMutation,
  useSyncOrderTrackingMutation,
  useToggleCourierMutation,
  useVerifyWalletTopupMutation,
  useWallet,
  useWalletTopupMutation,
  useWeightDiscrepancies,
} from '../hooks/useOrders';
import { getApiErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import {
  formatCurrency,
  formatDate,
  isActive,
  isDelivered,
  isInTransit,
  isNDR,
  isPendingPickup,
  isRTO,
} from '../lib/mappers';
import { buildOrdersDocumentPdf, type PdfGenerationResult } from '../lib/pdf-generator';
import { useAppRouter } from '../lib/router';
import type { MerchantCourier } from '../lib/types';
import {
  loadLocalCouriers,
  loadLocalProfile,
  loadSellerBillingTerms,
  mergeWarehouses,
  saveLocalCouriers,
  useWarehouses,
} from '../lib/warehouse-store';

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
    code?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', handler: (response: RazorpayFailureResponse) => void) => void;
}

interface RazorpayConstructor {
  new (options: {
    key: string;
    amount: number;
    currency: string;
    name: string;
    description: string;
    order_id: string;
    handler: (response: RazorpaySuccessResponse) => void;
    prefill?: {
      name?: string;
      email?: string;
      contact?: string;
    };
    theme?: {
      color?: string;
    };
    modal?: {
      ondismiss?: () => void;
    };
  }): RazorpayInstance;
}

function loadRazorpayCheckoutScript(): Promise<RazorpayConstructor> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout is only available in browser contexts.'));
  }
  const existing = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (existing) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    const onDone = () => {
      const ctor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (ctor) resolve(ctor);
      else reject(new Error('Razorpay SDK loaded but window.Razorpay is unavailable.'));
    };
    const onError = () => reject(new Error('Failed to load Razorpay Checkout SDK. Check your internet connection.'));

    if (existingScript) {
      existingScript.addEventListener('load', onDone, { once: true });
      existingScript.addEventListener('error', onError, { once: true });
      setTimeout(() => {
        const ctor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
        if (ctor) resolve(ctor);
      }, 2500);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.addEventListener('load', onDone, { once: true });
    script.addEventListener('error', onError, { once: true });
    document.head.appendChild(script);
  });
}

export const WalletRechargeScreen: React.FC = () => {
  const { userId, name, companyName, walletBalance } = useAuth();
  const walletQuery = useWallet(userId);
  const profileQuery = useMerchantProfile(userId);
  const topupMutation = useWalletTopupMutation();
  const verifyMutation = useVerifyWalletTopupMutation();
  const [amount, setAmount] = useState('1000');
  const [gatewayBusy, setGatewayBusy] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<{
    amount: number;
    paymentId: string;
    orderId: string;
  } | null>(null);

  const presets = [500, 1000, 2500, 5000];
  const displayedBalance = walletQuery.data?.balance ?? walletBalance;

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!numeric || numeric < 100 || !userId) {
      setPaymentError('Minimum wallet recharge amount is ₹100.');
      return;
    }

    setPaymentError(null);
    setPaymentSuccess(null);
    setGatewayBusy(true);

    try {
      const [RazorpayCtor, initData] = await Promise.all([
        loadRazorpayCheckoutScript(),
        topupMutation.mutateAsync({ userId, amount: numeric }),
      ]);

      const keyId = String(initData.keyId ?? initData.key ?? initData.razorpayKey ?? '').trim();
      const orderId = String(initData.orderId ?? initData.razorpayOrderId ?? '').trim();
      const orderAmount = Number(initData.amount ?? Math.round(numeric * 100));
      const currency = String(initData.currency ?? 'INR');

      if (!keyId || !orderId) {
        throw new Error('Payment gateway did not return a valid Razorpay key or order ID.');
      }

      const rzp = new RazorpayCtor({
        key: keyId,
        amount: orderAmount,
        currency,
        name: 'SwiftShip Solutions',
        description: `Wallet Top-up for ${companyName || name || 'Merchant'}`,
        order_id: orderId,
        handler: async (response) => {
          try {
            await verifyMutation.mutateAsync({
              userId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            await walletQuery.refetch();
            setPaymentSuccess({
              amount: numeric,
              paymentId: response.razorpay_payment_id,
              orderId: response.razorpay_order_id,
            });
          } catch (verifyErr) {
            setPaymentError(
              getApiErrorMessage(verifyErr) ||
                'Payment succeeded at Razorpay, but verification failed. Please contact support with Payment ID: ' +
                  response.razorpay_payment_id
            );
          } finally {
            setGatewayBusy(false);
          }
        },
        prefill: {
          name: profileQuery.data?.name || name || '',
          email: profileQuery.data?.email || '',
          contact: profileQuery.data?.phone || '',
        },
        theme: { color: '#3B82F6' },
        modal: {
          ondismiss: () => {
            setGatewayBusy(false);
          },
        },
      });

      rzp.on('payment.failed', (failure) => {
        setGatewayBusy(false);
        setPaymentError(failure.error?.description || 'Razorpay payment failed. Please try again.');
      });

      rzp.open();
    } catch (err) {
      setGatewayBusy(false);
      setPaymentError(getApiErrorMessage(err));
    }
  };

  const isWorking = gatewayBusy || topupMutation.isPending || verifyMutation.isPending;

  return (
    <div className="space-y-5 max-w-xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
          Wallet Recharge
        </h1>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Current balance: <span className="font-mono font-semibold text-[#111827]">{formatCurrency(displayedBalance)}</span>
        </p>
      </div>

      <form onSubmit={(e) => void handlePayNow(e)} className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4">
        <div>
          <label htmlFor="recharge-amt" className="block text-xs font-medium text-[#111827] mb-1.5">
            Recharge Amount (INR)
          </label>
          <input
            id="recharge-amt"
            type="number"
            min="100"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full h-12 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-4 text-lg font-mono font-bold text-[#111827]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {presets.map((val) => (
            <button
              key={val}
              type="button"
              disabled={isWorking}
              onClick={() => setAmount(String(val))}
              className={`min-h-[44px] rounded-xl border text-xs font-mono font-semibold transition ${
                Number(amount) === val
                  ? 'border-[#3B82F6] bg-[#3B82F6]/10 text-[#3B82F6]'
                  : 'border-[#E5E7EB] bg-[#F5F6FA] text-[#111827]'
              }`}
            >
              ₹{val}
            </button>
          ))}
        </div>

        {paymentError && (
          <div className="rounded-xl bg-[#DC2626]/10 px-3.5 py-2.5 text-xs text-[#DC2626] font-medium">
            {paymentError}
          </div>
        )}

        {paymentSuccess && (
          <div className="rounded-xl bg-[#16A34A]/10 px-4 py-3 text-xs text-[#16A34A] space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              {formatCurrency(paymentSuccess.amount)} added to your wallet
            </p>
            <p className="font-mono text-[#111827] break-all">
              Payment ID: {paymentSuccess.paymentId}
            </p>
            <p className="font-mono text-[#6B7280] break-all">
              Order ID: {paymentSuccess.orderId}
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={isWorking}
          className="w-full h-12 rounded-xl bg-[#3B82F6] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#2563EB] disabled:opacity-60"
        >
          <CreditCard className="w-4 h-4" />
          {verifyMutation.isPending
            ? 'Verifying Payment...'
            : isWorking
              ? 'Opening Razorpay...'
              : `Proceed to Pay ${formatCurrency(Number(amount) || 0)}`}
        </button>
      </form>
    </div>
  );
};

type CodTab = 'ALL' | 'PENDING' | 'CASH_COLLECTED' | 'PROCESSED';

export const PendingPayoutsScreen: React.FC = () => {
  const { navigate } = useAppRouter();
  const codQuery = useCodReconciliation();
  const payoutsQuery = usePendingPayouts();
  const [tab, setTab] = useState<CodTab>('PENDING');
  const [search, setSearch] = useState('');

  const items = codQuery.data ?? [];

  const { userId } = useAuth();
  const billingTerms = loadSellerBillingTerms(userId);

  const totalQueueAmount = useMemo(
    () =>
      items
        .filter((i) => i.status !== 'COD_REMITTED')
        .reduce((sum, i) => {
          const gross = i.amount;
          const hasRates = Boolean(
            i.awbNumber &&
              i.awbNumber.trim() !== '' &&
              i.courierPartner &&
              i.courierPartner !== 'Unassigned'
          );
          const freight =
            billingTerms.billingType === 'POSTPAID_CREDIT' && hasRates ? 45 : 0;
          const comm =
            billingTerms.billingType === 'POSTPAID_CREDIT'
              ? Number(
                  (
                    (gross *
                      (billingTerms.codCommissionPct || 1.5)) /
                    100
                  ).toFixed(2)
                )
              : 0;
          return sum + Math.max(0, gross - freight - comm);
        }, 0),
    [items, billingTerms]
  );
  const cashCollectedCount = useMemo(
    () => items.filter((i) => i.status === 'CASH_COLLECTED').length,
    [items]
  );
  const settledCount = useMemo(
    () => items.filter((i) => i.status === 'COD_REMITTED').length,
    [items]
  );

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (tab === 'PENDING' && item.status !== 'PENDING') return false;
      if (tab === 'CASH_COLLECTED' && item.status !== 'CASH_COLLECTED') return false;
      if (tab === 'PROCESSED' && item.status !== 'COD_REMITTED') return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        item.orderNumber.toLowerCase().includes(q) ||
        item.awbNumber.toLowerCase().includes(q) ||
        (item.merchantId || '').toLowerCase().includes(q)
      );
    });
  }, [items, tab, search]);

  const tabOptions: { key: CodTab; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING', label: 'Pending' },
    { key: 'CASH_COLLECTED', label: 'Cash Collected' },
    { key: 'PROCESSED', label: 'Processed' },
  ];

  const getCourierStageLabel = (item: (typeof items)[number]) => {
    if (item.status === 'COD_REMITTED') return 'SETTLED';
    if (item.status === 'CASH_COLLECTED') return 'CASH COLLECTED';
    if (item.orderStatus === 'DELIVERED') return 'DELIVERED';
    if (item.orderStatus.startsWith('RTO')) return item.orderStatus.replace(/_/g, ' ');
    return 'WITH COURIER';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            COD Reconciliation
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Synced live with SwiftShip COD queue &amp; pending payouts
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ name: 'pending-payouts-grouped' })}
          className="min-h-[44px] px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#3B82F6]"
        >
          7-Day Grouped View
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">Total COD Queue</p>
          <p className="font-mono text-xl font-bold text-[#111827] tabular-nums mt-1">
            {formatCurrency(totalQueueAmount)}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">Remittance Count</p>
          <p className="font-mono text-xl font-bold text-[#111827] tabular-nums mt-1">
            {items.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">Cash Collected</p>
          <p className="font-mono text-xl font-bold text-[#111827] tabular-nums mt-1">
            {cashCollectedCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">Settled to Merchant</p>
          <p className="font-mono text-xl font-bold text-[#16A34A] tabular-nums mt-1">
            {settledCount}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 min-w-0">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-xl overflow-x-auto max-w-full min-w-0">
          {tabOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setTab(opt.key)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                tab === opt.key ? 'bg-[#3B82F6] text-white' : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Order ID or AWB..."
          className="flex-1 h-11 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827]"
        />
      </div>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
        {codQuery.isLoading && payoutsQuery.isLoading ? (
          <div className="p-6 text-sm text-[#6B7280]">Loading COD reconciliation...</div>
        ) : codQuery.isError && payoutsQuery.isError ? (
          <div className="p-6 text-sm text-[#DC2626]">{getApiErrorMessage(codQuery.error)}</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B7280]">No COD remittances match this filter.</div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {filtered.map((item) => (
              <button
                key={item.id || item.orderNumber}
                type="button"
                onClick={() => navigate({ name: 'payout-detail', id: String(item.id || item.orderId) })}
                className="w-full text-left px-4 py-3.5 min-h-[64px] flex items-center justify-between gap-3 hover:bg-[#F5F6FA]/70"
              >
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold text-[#111827] truncate">
                    {item.orderNumber}
                  </p>
                  <p className="text-xs text-[#6B7280] mt-0.5 truncate">
                    {item.awbNumber ? `AWB ${item.awbNumber}` : 'No AWB yet'} · {getCourierStageLabel(item)}
                    {item.merchantId ? ` · M-${item.merchantId}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-sm font-bold text-[#16A34A] tabular-nums">
                    {formatCurrency(item.amount)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#6B7280]" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const PendingPayoutsGroupedScreen: React.FC = () => {
  const { navigate } = useAppRouter();
  const codQuery = useCodReconciliation();

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; total: number; items: NonNullable<typeof codQuery.data> }>();
    for (const p of codQuery.data ?? []) {
      const date = new Date(p.deliveryDate);
      const key = Number.isNaN(date.getTime())
        ? 'Scheduled Cycle'
        : `Week of ${new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`;
      const existing = map.get(key) ?? { label: key, total: 0, items: [] };
      existing.total += p.amount;
      existing.items.push(p);
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [codQuery.data]);

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
        7-Day Settlement Cycles
      </h1>

      {codQuery.isLoading ? (
        <div className="p-6 rounded-2xl bg-white border border-[#E5E7EB] text-sm text-[#6B7280]">Grouping settlements...</div>
      ) : grouped.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white border border-[#E5E7EB] text-center text-sm text-[#6B7280]">
          No settlement batches available.
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map((batch) => (
            <div key={batch.label} className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
              <div className="px-4 py-3 bg-[#F5F6FA] border-b border-[#E5E7EB] flex items-center justify-between">
                <span className="text-xs font-bold text-[#111827]">{batch.label}</span>
                <span className="font-mono text-sm font-bold text-[#16A34A] tabular-nums">
                  {formatCurrency(batch.total)}
                </span>
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {batch.items.map((p) => (
                  <button
                    key={p.id || p.orderNumber}
                    type="button"
                    onClick={() => navigate({ name: 'payout-detail', id: String(p.id || p.orderId) })}
                    className="w-full text-left px-4 py-3 min-h-[52px] flex items-center justify-between hover:bg-[#F5F6FA]/60"
                  >
                    <span className="font-mono text-xs text-[#111827]">
                      {p.orderNumber} · {p.status}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#111827] tabular-nums">
                      {formatCurrency(p.amount)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const PayoutDetailScreen: React.FC<{ id: string }> = ({ id }) => {
  const { navigate } = useAppRouter();
  const { role } = useAuth();
  const isAdmin = (role ?? '').toUpperCase().includes('ADMIN');
  const payoutQuery = usePayoutDetail(id);
  const pendingQuery = usePendingPayouts();
  const codQuery = useCodReconciliation();
  const ordersQuery = useOrders();
  const confirmCashMutation = useConfirmCashMutation();
  const releaseMutation = useReleasePayoutMutation();

  const listFallback = (pendingQuery.data ?? []).find((item) => String(item.id) === String(id));
  const codFallback = (codQuery.data ?? []).find(
    (item) => String(item.id) === String(id) || String(item.orderId) === String(id)
  );
  const detail = payoutQuery.data;

  if (payoutQuery.isLoading && !listFallback && !codFallback) {
    return <div className="p-6 rounded-2xl bg-white border border-[#E5E7EB] text-sm text-[#6B7280]">Loading payout detail...</div>;
  }

  if (!detail && !listFallback && !codFallback) {
    return (
      <div className="p-6 rounded-2xl bg-white border border-[#E5E7EB] text-sm text-[#DC2626]">
        {payoutQuery.error ? getApiErrorMessage(payoutQuery.error) : 'Payout not found.'}
      </div>
    );
  }

  const p = detail ?? (listFallback
    ? {
        ...listFallback,
        awbNumber: codFallback?.awbNumber || '',
        courierPartner: codFallback?.courierPartner || '',
        utrNumber: '',
        codCollected: listFallback.amount,
        deductions: 0,
        freightDeducted: 0,
        settlementBatch: '',
        notes: '',
      }
    : {
        id: Number(codFallback!.id) || 0,
        amount: codFallback!.amount,
        orderId: codFallback!.orderId,
        orderNumber: codFallback!.orderNumber,
        status: codFallback!.status,
        createdAt: codFallback!.deliveryDate,
        payoutDate: codFallback!.codRemittedDate || codFallback!.deliveryDate,
        awbNumber: codFallback!.awbNumber,
        courierPartner: codFallback!.courierPartner || '',
        utrNumber: '',
        codCollected: codFallback!.amount,
        deductions: 0,
        freightDeducted: 0,
        settlementBatch: '',
        notes: `Order Status: ${codFallback!.orderStatus}`,
      });

  const linkedOrder = (ordersQuery.data ?? []).find(
    (o) => (p.orderId && o.id === p.orderId) || (p.orderNumber && o.orderNumber === p.orderNumber)
  );

  const { userId } = useAuth();
  const billingTerms = loadSellerBillingTerms(userId);

  // Expected settlement date = delivery/creation date + creditTimelineDays
  const baseDateStr = codFallback?.deliveryDate || p.createdAt || new Date().toISOString();
  const baseDate = new Date(baseDateStr);
  const settlementDate = new Date(baseDate);
  settlementDate.setDate(settlementDate.getDate() + (billingTerms.creditTimelineDays || 7));

  // Postpaid / credit system deductions
  const grossAmount = p.codCollected || p.amount;
  const hasCourierRates = Boolean(
    (p.freightDeducted && p.freightDeducted > 0) ||
      (linkedOrder && linkedOrder.freightCharge > 0) ||
      (linkedOrder?.courierPartner &&
        linkedOrder.courierPartner.trim() !== '' &&
        linkedOrder.courierPartner !== 'Unassigned') ||
      (p.awbNumber && p.awbNumber.trim() !== '') ||
      (codFallback?.awbNumber && codFallback.awbNumber.trim() !== '')
  );

  const baseFreight =
    billingTerms.billingType === 'POSTPAID_CREDIT' && hasCourierRates
      ? p.freightDeducted || linkedOrder?.freightCharge || 45
      : 0;
  const isRtoOrder =
    hasCourierRates &&
    (isRTO(linkedOrder?.status) ||
      (p.notes || '').toUpperCase().includes('RTO'));
  const isReturn =
    hasCourierRates &&
    ((linkedOrder?.paymentMethod as string) === 'RETURN' ||
      (p.notes || '').toUpperCase().includes('RETURN') ||
      (p.notes || '').toUpperCase().includes('REVERSE'));

  const forwardCharge =
    hasCourierRates && baseFreight > 0 ? baseFreight : 0;
  const rtoCharge = isRtoOrder ? 45 : 0;
  const reversePickupCharge = isReturn ? 35 : 0;
  const freightDeduction =
    forwardCharge + rtoCharge + reversePickupCharge;
  const codCommission =
    billingTerms.billingType === 'POSTPAID_CREDIT'
      ? (p.deductions && p.deductions > 0
          ? p.deductions
          : Number(((grossAmount * (billingTerms.codCommissionPct || 1.5)) / 100).toFixed(2)))
      : 0;
  const rawNetPayable = grossAmount - freightDeduction - codCommission;
  const isDeficit = rawNetPayable < 0;
  const deficitAmount = isDeficit ? Math.abs(rawNetPayable) : 0;
  const netPayable = Math.max(0, rawNetPayable);

  const upperStatus = (p.status || '').toUpperCase();
  const isRemitted = Boolean(
    codFallback?.codRemitted ||
      upperStatus === 'COD_REMITTED' ||
      upperStatus === 'SETTLED' ||
      upperStatus === 'PROCESSED' ||
      upperStatus === 'PAID'
  );
  const isCashCollected = Boolean(
    isRemitted || codFallback?.codCollected || upperStatus === 'CASH_COLLECTED'
  );
  const actionTargetId = p.id ? p.id : codFallback?.orderId || p.orderId || id;

  const lifecycleStages = [
    {
      title: 'Order Delivered / COD Queued',
      done: true,
      subtitle: codFallback?.deliveryDate
        ? `Queued ${formatDate(codFallback.deliveryDate)}`
        : p.createdAt
        ? `Created ${formatDate(p.createdAt)}`
        : 'Queued for COD collection',
    },
    {
      title: 'Cash Collected by Courier',
      done: isCashCollected,
      subtitle: codFallback?.codCollectedDate
        ? `Confirmed ${formatDate(codFallback.codCollectedDate)}`
        : isCashCollected
        ? 'Cash collection confirmed'
        : 'Courier remittance confirmation pending',
    },
    {
      title: `Settled via Bank Transfer (T+${billingTerms.creditTimelineDays} Days)`,
      done: isRemitted,
      subtitle: codFallback?.codRemittedDate
        ? `Remitted ${formatDate(codFallback.codRemittedDate)}${p.utrNumber ? ` · UTR ${p.utrNumber}` : ''}`
        : isRemitted
        ? `Settled ${formatDate(p.payoutDate)}${p.utrNumber ? ` · UTR ${p.utrNumber}` : ''}`
        : `Expected by ${formatDate(settlementDate.toISOString())} (${billingTerms.billingType === 'POSTPAID_CREDIT' ? 'Postpaid Credit terms' : 'Prepaid cycle'})`,
    },
  ];

  return (
    <div className="space-y-4 max-w-xl">
      <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
        {p.id ? `Payout #${p.id}` : `COD ${p.orderNumber || p.orderId}`}
      </h1>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#6B7280]">Net Payable</span>
          <span className={`font-mono text-2xl font-bold tabular-nums ${isDeficit ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
            {isDeficit ? `-${formatCurrency(deficitAmount)}` : formatCurrency(netPayable)}
          </span>
        </div>
        <div className="border-t border-[#E5E7EB] pt-3 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[#6B7280]">Remittance Status</span>
            <span
              className={`font-semibold ${
                isRemitted ? 'text-[#16A34A]' : isCashCollected ? 'text-[#3B82F6]' : 'text-[#F59E0B]'
              }`}
            >
              {isRemitted ? 'Settled' : isCashCollected ? 'Cash Collected' : 'Pending with Courier'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6B7280]">Billing Mode</span>
            <span className="font-semibold text-[#111827]">
              {billingTerms.billingType === 'POSTPAID_CREDIT' ? `Postpaid (T+${billingTerms.creditTimelineDays})` : 'Prepaid'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6B7280]">Expected Settlement Date</span>
            <span className="font-semibold text-[#111827]">{formatDate(settlementDate.toISOString())}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6B7280]">Order Reference</span>
            {linkedOrder ? (
              <button
                type="button"
                onClick={() => navigate({ name: 'order-detail', id: linkedOrder.id })}
                className="font-mono font-semibold text-[#3B82F6] hover:underline"
              >
                {p.orderNumber || linkedOrder.orderNumber}
              </button>
            ) : (
              <span className="font-mono text-[#111827]">{p.orderNumber || p.orderId || '—'}</span>
            )}
          </div>
          <div className="flex justify-between">
            <span className="text-[#6B7280]">Created</span>
            <span className="text-[#111827]">{formatDate(p.createdAt)}</span>
          </div>
          {(p.courierPartner || linkedOrder?.courierPartner) ? (
            <div className="flex justify-between">
              <span className="text-[#6B7280]">Courier</span>
              <span className="text-[#111827]">{p.courierPartner || linkedOrder?.courierPartner}</span>
            </div>
          ) : null}
          {p.awbNumber ? (
            <div className="flex justify-between">
              <span className="text-[#6B7280]">AWB</span>
              <span className="font-mono text-[#111827]">{p.awbNumber}</span>
            </div>
          ) : null}
          {p.utrNumber ? (
            <div className="flex justify-between">
              <span className="text-[#6B7280]">UTR Reference</span>
              <span className="font-mono text-[#111827]">{p.utrNumber}</span>
            </div>
          ) : null}
        </div>
      </div>

      {billingTerms.billingType === 'POSTPAID_CREDIT' && (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-2.5 text-xs">
          <p className="font-semibold uppercase tracking-wider text-[#6B7280]">
            Postpaid / Credit Settlement Deductions
          </p>
          <div className="flex justify-between text-[#111827]">
            <span className="text-[#6B7280]">Gross COD Collected</span>
            <span className="font-mono font-medium">{formatCurrency(grossAmount)}</span>
          </div>
          <div className="space-y-1.5 py-1 border-y border-[#E5E7EB]">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider block">
              Courier Charges Breakdown
            </span>
            {forwardCharge > 0 && (
              <div className="flex justify-between text-[#DC2626]">
                <span>Forward Charges</span>
                <span className="font-mono font-medium">-{formatCurrency(forwardCharge)}</span>
              </div>
            )}
            {rtoCharge > 0 && (
              <div className="flex justify-between text-[#DC2626]">
                <span>RTO Charges</span>
                <span className="font-mono font-medium">-{formatCurrency(rtoCharge)}</span>
              </div>
            )}
            {reversePickupCharge > 0 && (
              <div className="flex justify-between text-[#DC2626]">
                <span>Reverse Pickup Charges</span>
                <span className="font-mono font-medium">-{formatCurrency(reversePickupCharge)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#111827] font-semibold pt-1">
              <span>Total Freight / Courier Charges</span>
              <span className="font-mono text-[#DC2626]">-{formatCurrency(freightDeduction)}</span>
            </div>
          </div>
          <div className="flex justify-between text-[#DC2626]">
            <span>Less: COD Commission ({billingTerms.codCommissionPct}%)</span>
            <span className="font-mono font-medium">-{formatCurrency(codCommission)}</span>
          </div>
          {isDeficit && (
            <div className="flex justify-between text-[#DC2626] font-semibold">
              <span>Deficit Carry-Forward Adjustment (Adjusted on Settlement Date)</span>
              <span className="font-mono">-{formatCurrency(deficitAmount)}</span>
            </div>
          )}
          <div className="border-t border-[#E5E7EB] pt-2 flex justify-between font-bold text-[#111827]">
            <span>Net Settlement Payout</span>
            <span className={`font-mono text-sm ${isDeficit ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
              {isDeficit ? `-${formatCurrency(deficitAmount)} (Deficit)` : formatCurrency(netPayable)}
            </span>
          </div>
          {isDeficit && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800 leading-relaxed">
              Order value ({formatCurrency(grossAmount)}) is less than total freight &amp; courier charges ({formatCurrency(freightDeduction + codCommission)}). A negative deficit entry of <span className="font-mono font-semibold">-{formatCurrency(deficitAmount)}</span> has been recorded and will be adjusted against your upcoming settlements on <span className="font-semibold">{formatDate(settlementDate.toISOString())}</span>.
            </div>
          )}
        </div>
      )}


      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
          COD Remittance Lifecycle
        </p>
        <div className="space-y-3">
          {lifecycleStages.map((stage) => (
            <div key={stage.title} className="flex items-start gap-3">
              {stage.done ? (
                <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-4 h-4 text-[#9CA3AF] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className={`text-xs font-semibold ${stage.done ? 'text-[#111827]' : 'text-[#6B7280]'}`}>
                  {stage.title}
                </p>
                <p className="text-xs text-[#6B7280] mt-0.5">{stage.subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#3B82F6]/10 text-[#3B82F6] flex items-center justify-center shrink-0">
          <Landmark className="w-4 h-4" />
        </div>
        <div className="min-w-0 text-xs text-[#6B7280] leading-relaxed">
          <p className="font-semibold text-[#111827]">Bank Transfer Remittance Schedule</p>
          <p className="mt-0.5">
            All COD payouts are settled via bank transfer (NEFT/IMPS) as per your committed seller settlement date. Once finance marks the batch settled in SwiftShip, the status updates automatically here and moves to Processed.
          </p>
        </div>
      </div>

      {(confirmCashMutation.isError || releaseMutation.isError) && (
        <div className="rounded-xl bg-[#DC2626]/10 px-4 py-3 text-xs text-[#DC2626]">
          {getApiErrorMessage(confirmCashMutation.error ?? releaseMutation.error)}
        </div>
      )}

      {(confirmCashMutation.isSuccess || releaseMutation.isSuccess) && (
        <div className="rounded-xl bg-[#16A34A]/10 px-4 py-3 text-xs font-semibold text-[#16A34A]">
          {releaseMutation.isSuccess
            ? 'COD payout marked as settled.'
            : 'Courier cash collection confirmed.'}
        </div>
      )}

      {isAdmin && !isRemitted && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          {!isCashCollected && (
            <button
              type="button"
              disabled={confirmCashMutation.isPending}
              onClick={() => confirmCashMutation.mutate(actionTargetId)}
              className="flex-1 h-12 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] font-semibold text-sm hover:bg-[#F5F6FA] disabled:opacity-60"
            >
              {confirmCashMutation.isPending ? 'Confirming Cash...' : 'Confirm Cash Receipt'}
            </button>
          )}
          <button
            type="button"
            disabled={releaseMutation.isPending}
            onClick={() => releaseMutation.mutate(actionTargetId)}
            className="flex-1 h-12 rounded-xl bg-[#3B82F6] text-white font-semibold text-sm hover:bg-[#2563EB] disabled:opacity-60"
          >
            {releaseMutation.isPending ? 'Marking Settled...' : 'Mark COD Settled'}
          </button>
        </div>
      )}
    </div>
  );
};

export const WeightDiscrepancyScreen: React.FC = () => {
  const { tenantId } = useAuth();
  const query = useWeightDiscrepancies(tenantId);
  const resolveMutation = useResolveDiscrepancyMutation();
  const items = query.data ?? [];

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
        Weight Discrepancies
      </h1>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
        {query.isLoading ? (
          <div className="p-6 text-sm text-[#6B7280]">Loading weight disputes...</div>
        ) : query.isError ? (
          <div className="p-6 text-sm text-[#DC2626]">{getApiErrorMessage(query.error)}</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Scale className="w-7 h-7 text-[#6B7280] mx-auto" />
            <p className="text-sm text-[#6B7280]">No open weight discrepancies.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {items.map((item) => (
              <div key={item.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#111827]">
                      {item.orderNumber || `Order ${item.orderId}`}
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {item.courierName} · Declared {item.declaredWeight}kg vs Charged {item.chargedWeight}kg
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-bold text-[#DC2626] tabular-nums">
                      +{formatCurrency(item.diffAmount)}
                    </p>
                    <p className="text-xs text-[#6B7280]">{item.status}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={resolveMutation.isPending}
                    onClick={() => resolveMutation.mutate({ id: item.id, action: 'ACCEPT' })}
                    className="flex-1 min-h-[44px] rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#111827] hover:bg-[#F5F6FA]"
                  >
                    Accept Charge
                  </button>
                  <button
                    type="button"
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        id: item.id,
                        action: 'DISPUTE',
                        notes: 'Disputed from SwiftshipMobile',
                      })
                    }
                    className="flex-1 min-h-[44px] rounded-xl bg-[#3B82F6] text-xs font-semibold text-white hover:bg-[#2563EB]"
                  >
                    Raise Dispute
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const ClubbedPrintScreen: React.FC = () => {
  const ordersQuery = useOrders();
  const { userId, companyName } = useAuth();
  const profileQuery = useMerchantProfile(userId);
  const pickupQuery = usePickupLocations();
  const { warehouses: localWarehouses } = useWarehouses();
  const [selected, setSelected] = useState<string[]>([]);
  const [printMode, setPrintMode] = useState<DocumentPrintMode>('clubbed');
  const [generatedPdf, setGeneratedPdf] = useState<PdfGenerationResult | null>(null);
  const orders = ordersQuery.data ?? [];

  const warehouses = useMemo(
    () => mergeWarehouses(pickupQuery.data ?? [], localWarehouses),
    [pickupQuery.data, localWarehouses]
  );
  const sellerProfile = profileQuery.data ?? loadLocalProfile(userId);

  const selectedOrders = useMemo(
    () => orders.filter((o) => selected.includes(o.id)),
    [orders, selected]
  );

  useEffect(() => {
    return () => {
      if (generatedPdf?.blobUrl) {
        URL.revokeObjectURL(generatedPdf.blobUrl);
      }
    };
  }, [generatedPdf]);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selected.length === orders.length) {
      setSelected([]);
    } else {
      setSelected(orders.map((o) => o.id));
    }
  };

  const handleDownloadPdf = () => {
    if (selectedOrders.length === 0) return;
    if (generatedPdf?.blobUrl) {
      URL.revokeObjectURL(generatedPdf.blobUrl);
    }
    const result = buildOrdersDocumentPdf(selectedOrders, {
      mode: printMode,
      companyName,
      sellerProfile,
      warehouses,
    });
    setGeneratedPdf(result);
    result.save();
  };

  const handleDirectPrint = () => {
    if (selectedOrders.length === 0) return;
    if (generatedPdf?.blobUrl) {
      URL.revokeObjectURL(generatedPdf.blobUrl);
    }
    const result = buildOrdersDocumentPdf(selectedOrders, {
      mode: printMode,
      companyName,
      sellerProfile,
      warehouses,
    });
    setGeneratedPdf(result);

    // Attempt native print dialog and fall back cleanly to PDF download
    try {
      window.print();
    } catch {
      // Ignore iframe print restrictions
    }
    result.save();
  };

  const modeButtons: { key: DocumentPrintMode; label: string }[] = [
    { key: 'clubbed', label: 'Clubbed (Label + GST)' },
    { key: 'label', label: 'Labels Only' },
    { key: 'invoice', label: 'GST Invoices Only' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            Clubbed Document Print
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Generate &amp; print combined 4×6 Shipping Labels &amp; 18% GST Tax Invoices together
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F5F6FA]"
          >
            {selected.length === orders.length && orders.length > 0 ? 'Clear' : 'Select All'}
          </button>
          <button
            type="button"
            disabled={selectedOrders.length === 0}
            onClick={handleDirectPrint}
            className="h-11 px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50 hover:bg-[#2563EB]"
          >
            <Download className="w-4 h-4" />
            {`Download & Print PDF (${selectedOrders.length})`}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-xl overflow-x-auto max-w-full min-w-0 sm:w-fit print:hidden">
        {modeButtons.map((btn) => (
          <button
            key={btn.key}
            type="button"
            onClick={() => setPrintMode(btn.key)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              printMode === btn.key ? 'bg-[#3B82F6] text-white' : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {generatedPdf && (
        <div className="rounded-xl bg-[#16A34A]/10 border border-[#16A34A]/30 px-4 py-3 text-xs text-[#16A34A] flex flex-wrap items-center justify-between gap-2 print:hidden">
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

      <div className="rounded-2xl bg-white border border-[#E5E7EB] divide-y divide-[#E5E7EB] overflow-hidden print:hidden">
        {orders.map((order) => {
          const checked = selected.includes(order.id);
          return (
            <button
              key={order.id}
              type="button"
              onClick={() => toggle(order.id)}
              className="w-full text-left px-4 py-3.5 min-h-[60px] flex items-center justify-between gap-3 hover:bg-[#F5F6FA]/70"
            >
              <div>
                <p className="font-mono text-sm font-semibold text-[#111827]">{order.orderNumber}</p>
                <p className="text-xs text-[#6B7280]">
                  {order.receiverName} · {order.courierPartner || 'Unassigned'} · {formatCurrency(order.orderAmount)}
                </p>
              </div>
              <div
                className={`w-6 h-6 rounded-lg border flex items-center justify-center ${
                  checked ? 'bg-[#3B82F6] border-[#3B82F6] text-white' : 'border-[#E5E7EB] bg-white'
                }`}
              >
                {checked && <Check className="w-4 h-4" />}
              </div>
            </button>
          );
        })}
      </div>

      {selectedOrders.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-[#E5E7EB] px-4 py-3 print:hidden">
            <p className="text-xs font-semibold text-[#111827]">
              Print Preview ({selectedOrders.length}{' '}
              {printMode === 'clubbed'
                ? 'Clubbed Label + GST Invoice'
                : printMode === 'invoice'
                ? 'GST Invoice'
                : 'Shipping Label'}
              {selectedOrders.length > 1 ? 's' : ''})
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#F5F6FA]"
              >
                <Download className="w-4 h-4 text-[#3B82F6]" />
                Save PDF
              </button>
              <button
                type="button"
                onClick={handleDirectPrint}
                className="min-h-[40px] px-4 rounded-xl bg-[#111827] text-white text-xs font-semibold flex items-center gap-2 hover:bg-[#1F2937]"
              >
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:grid-cols-1">
            {selectedOrders.map((order) => {
              const matchedWh =
                warehouses.find((w) => w.name.toLowerCase() === (order.pickupLocation || '').toLowerCase()) ??
                warehouses.find((w) => w.isDefault) ??
                warehouses[0] ??
                null;
              return (
                <ShippingLabelCard
                  key={order.id}
                  order={order}
                  companyName={companyName}
                  mode={printMode}
                  sellerProfile={sellerProfile}
                  warehouse={matchedWh}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const BulkAssignScreen: React.FC = () => {
  const { tenantId } = useAuth();
  const ordersQuery = useOrders();
  const couriersQuery = useMerchantCouriers(tenantId);
  const bulkAssign = useBulkAssignCourierMutation();
  const [selected, setSelected] = useState<string[]>([]);
  const [courierCode, setCourierCode] = useState('');
  const [customCode, setCustomCode] = useState('');

  const discoveredPartners = useMemo(
    () =>
      (ordersQuery.data ?? [])
        .map((o) => o.courierPartner)
        .filter((name) => Boolean(name && name.toLowerCase() !== 'unassigned')),
    [ordersQuery.data]
  );

  const availableCouriers = useMemo(() => {
    const liveEnabled = (couriersQuery.data ?? []).filter((c) => c.enabled);
    if (liveEnabled.length > 0) return liveEnabled;
    return loadLocalCouriers(tenantId, discoveredPartners).filter((c) => c.enabled);
  }, [couriersQuery.data, tenantId, discoveredPartners]);

  const pendingOrders = useMemo(
    () => (ordersQuery.data ?? []).filter((o) => isActive(o.status) && !o.awbNumber),
    [ordersQuery.data]
  );

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const resolvedCourierCode = courierCode === '__CUSTOM__' ? customCode.trim() : courierCode;

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
        Bulk Courier Assignment
      </h1>

      {couriersQuery.isError && (
        <div className="rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] px-4 py-3 text-xs text-[#6B7280]">
          Live courier catalog unavailable — using your saved courier partners and order history.
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={courierCode}
            onChange={(e) => setCourierCode(e.target.value)}
            className="flex-1 h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
          >
            <option value="">Select courier partner...</option>
            {availableCouriers.map((c) => (
              <option key={c.id} value={c.code || c.id}>
                {c.name} ({c.serviceMode})
              </option>
            ))}
            <option value="__CUSTOM__">Enter custom courier code...</option>
          </select>
          <button
            type="button"
            disabled={selected.length === 0 || !resolvedCourierCode || bulkAssign.isPending}
            onClick={() => bulkAssign.mutate({ orderIds: selected, courierCode: resolvedCourierCode })}
            className="h-11 px-5 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Layers className="w-4 h-4" />
            Assign ({selected.length})
          </button>
        </div>

        {courierCode === '__CUSTOM__' && (
          <input
            type="text"
            value={customCode}
            onChange={(e) => setCustomCode(e.target.value)}
            placeholder="Courier code (e.g. DELHIVERY_SURFACE)"
            className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
          />
        )}
      </div>

      {bulkAssign.isSuccess && (
        <div className="rounded-xl bg-[#16A34A]/10 px-4 py-3 text-xs font-semibold text-[#16A34A]">
          Bulk courier assignment submitted.
        </div>
      )}

      {bulkAssign.isError && (
        <div className="rounded-xl bg-[#DC2626]/10 px-4 py-3 text-xs text-[#DC2626]">
          {getApiErrorMessage(bulkAssign.error)}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#E5E7EB] divide-y divide-[#E5E7EB] overflow-hidden">
        {pendingOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B7280]">No unassigned active orders found.</div>
        ) : (
          pendingOrders.map((order) => {
            const checked = selected.includes(order.id);
            return (
              <button
                key={order.id}
                type="button"
                onClick={() => toggle(order.id)}
                className="w-full text-left px-4 py-3.5 min-h-[60px] flex items-center justify-between gap-3 hover:bg-[#F5F6FA]/70"
              >
                <div>
                  <p className="font-mono text-sm font-semibold text-[#111827]">{order.orderNumber}</p>
                  <p className="text-xs text-[#6B7280]">
                    {order.receiverName} · {order.receiverCity} · {order.weight}kg
                  </p>
                </div>
                <div
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center ${
                    checked ? 'bg-[#3B82F6] border-[#3B82F6] text-white' : 'border-[#E5E7EB] bg-white'
                  }`}
                >
                  {checked && <Check className="w-4 h-4" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export const ManageCouriersScreen: React.FC = () => {
  const { tenantId } = useAuth();
  const query = useMerchantCouriers(tenantId);
  const ordersQuery = useOrders();
  const toggleMutation = useToggleCourierMutation();
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newMode, setNewMode] = useState('Surface');
  const [localVersion, setLocalVersion] = useState(0);

  const discoveredPartners = useMemo(
    () =>
      (ordersQuery.data ?? [])
        .map((o) => o.courierPartner)
        .filter((name) => Boolean(name && name.toLowerCase() !== 'unassigned')),
    [ordersQuery.data]
  );

  const isFallbackMode = query.isError || (!query.isLoading && (query.data?.length ?? 0) === 0);

  const fallbackCouriers = useMemo(
    () => loadLocalCouriers(tenantId, discoveredPartners),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tenantId, discoveredPartners, localVersion]
  );

  const couriers = isFallbackMode ? fallbackCouriers : (query.data ?? []);

  const handleToggle = (c: MerchantCourier) => {
    if (!isFallbackMode) {
      toggleMutation.mutate({
        code: c.code || c.id,
        enabled: !c.enabled,
        couriers,
      });
      return;
    }
    const next = fallbackCouriers.map((item) =>
      item.id === c.id ? { ...item, enabled: !item.enabled } : item
    );
    saveLocalCouriers(tenantId, next);
    setLocalVersion((v) => v + 1);
  };

  const handleAddCourier = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) return;
    const code = (newCode.trim() || trimmedName).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    const created: MerchantCourier = {
      id: `local-${code}-${Date.now()}`,
      name: trimmedName,
      code,
      serviceMode: newMode,
      enabled: true,
    };
    const next = [created, ...fallbackCouriers.filter((c) => c.code !== code)];
    saveLocalCouriers(tenantId, next);
    setLocalVersion((v) => v + 1);
    setNewName('');
    setNewCode('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            Manage Couriers
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Synced with SwiftShip courier allocation preferences
          </p>
        </div>
        {isFallbackMode && (
          <button
            type="button"
            onClick={() => setShowAddForm((p) => !p)}
            className="h-9 px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4 text-[#3B82F6]" />
            {showAddForm ? 'Close' : 'Add Courier'}
          </button>
        )}
      </div>

      {query.isError && (
        <div className="rounded-xl bg-white border border-[#E5E7EB] px-4 py-3 text-xs text-[#6B7280]">
          Could not load live allocation settings ({getApiErrorMessage(query.error)}) — managing your courier preferences locally.
        </div>
      )}

      {toggleMutation.isError && (
        <div className="rounded-xl bg-[#DC2626]/10 px-4 py-3 text-xs text-[#DC2626]">
          {getApiErrorMessage(toggleMutation.error)}
        </div>
      )}

      {showAddForm && isFallbackMode && (
        <form
          onSubmit={handleAddCourier}
          className="rounded-2xl bg-white border border-[#E5E7EB] p-4 space-y-3"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
            Add Courier Partner
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Partner name (e.g. Amazon Shipping)"
              className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
            />
            <input
              type="text"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="Courier code (optional)"
              className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
            />
            <select
              value={newMode}
              onChange={(e) => setNewMode(e.target.value)}
              className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
            >
              <option value="Surface">Surface</option>
              <option value="Air">Air</option>
              <option value="Express">Express</option>
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold"
            >
              Save Courier Partner
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
        {query.isLoading ? (
          <div className="p-6 text-sm text-[#6B7280]">Loading courier partners...</div>
        ) : couriers.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B7280]">No couriers configured for this merchant.</div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {couriers.map((c) => (
              <div key={c.id} className="px-4 py-3.5 min-h-[64px] flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#111827]">{c.name}</p>
                  <p className="text-xs text-[#6B7280]">
                    {c.serviceMode} · Code {c.code || c.id}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isFallbackMode && toggleMutation.isPending}
                  onClick={() => handleToggle(c)}
                  aria-label={`Toggle ${c.name}`}
                  className="min-h-[44px] px-3 rounded-xl flex items-center gap-2 text-xs font-semibold"
                >
                  {c.enabled ? (
                    <>
                      <ToggleRight className="w-7 h-7 text-[#16A34A]" />
                      <span className="text-[#16A34A]">Active</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-7 h-7 text-[#6B7280]" />
                      <span className="text-[#6B7280]">Paused</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

type TrackingTab = 'ALL' | 'PENDING_PICKUP' | 'IN_TRANSIT' | 'DELIVERED' | 'EXCEPTIONS';

export const OrderTrackingScreen: React.FC<{ initialOrderId?: string }> = ({ initialOrderId }) => {
  const { navigate } = useAppRouter();
  const { role } = useAuth();
  const ordersQuery = useOrders();
  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TrackingTab>('ALL');
  const [selectedId, setSelectedId] = useState<string>(initialOrderId || '');
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialOrderId) {
      setSelectedId(initialOrderId);
    }
  }, [initialOrderId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (tab === 'PENDING_PICKUP' && !isPendingPickup(order.status)) return false;
      if (tab === 'IN_TRANSIT' && !isInTransit(order.status)) return false;
      if (tab === 'DELIVERED' && !isDelivered(order.status)) return false;
      if (tab === 'EXCEPTIONS' && !isNDR(order.status) && !isRTO(order.status)) return false;
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.awbNumber.toLowerCase().includes(q) ||
        order.receiverName.toLowerCase().includes(q) ||
        order.receiverPhone.toLowerCase().includes(q) ||
        order.receiverCity.toLowerCase().includes(q) ||
        order.courierPartner.toLowerCase().includes(q)
      );
    });
  }, [orders, tab, search]);

  const selectedOrder = useMemo(() => {
    if (selectedId) {
      return orders.find((o) => o.id === selectedId) ?? filtered[0];
    }
    return filtered[0];
  }, [orders, filtered, selectedId]);

  const historyQuery = useOrderStatusHistory(selectedOrder?.id);
  const syncMutation = useSyncOrderTrackingMutation();
  const canSync = (role ?? '').toUpperCase().includes('ADMIN');

  const tabs: { key: TrackingTab; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING_PICKUP', label: 'Pending Pickup' },
    { key: 'IN_TRANSIT', label: 'In Transit' },
    { key: 'DELIVERED', label: 'Delivered' },
    { key: 'EXCEPTIONS', label: 'NDR / RTO' },
  ];

  return (
    <div className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            Track Orders
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Live status &amp; scan timeline across all {orders.length} shipments
          </p>
        </div>
        <button
          type="button"
          onClick={() => void ordersQuery.refetch()}
          className="h-11 px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] flex items-center gap-1.5 hover:bg-[#F5F6FA]"
        >
          <RefreshCw className={`w-4 h-4 ${ordersQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh All
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order #, AWB, receiver, phone, courier..."
            className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-white pl-10 pr-4 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-xl overflow-x-auto max-w-full min-w-0">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                tab === item.key
                  ? 'bg-[#3B82F6] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {syncMsg && (
        <div className="rounded-xl bg-white border border-[#3B82F6]/30 px-4 py-2.5 text-xs font-medium text-[#111827]">
          {syncMsg}
        </div>
      )}

      {ordersQuery.isLoading ? (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 text-sm text-[#6B7280]">
          Loading shipments...
        </div>
      ) : ordersQuery.isError ? (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 text-sm text-[#DC2626]">
          {getApiErrorMessage(ordersQuery.error)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-8 text-center space-y-2">
          <Package className="w-8 h-8 text-[#6B7280] mx-auto" />
          <p className="text-sm font-medium text-[#111827]">No shipments match your filter</p>
          <p className="text-xs text-[#6B7280]">Try clearing your search or switching status tabs.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E5E7EB] divide-y divide-[#E5E7EB] overflow-hidden max-h-[520px] overflow-y-auto">
            {filtered.map((order) => {
              const selected = selectedOrder?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => {
                    navigate({ name: 'order-detail', id: order.id });
                  }}
                  className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition ${
                    selected ? 'bg-[#3B82F6]/5 border-l-4 border-l-[#3B82F6]' : 'hover:bg-[#F5F6FA]/70'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-[#111827] truncate">
                        {order.orderNumber}
                      </span>
                      <span className="text-xs text-[#6B7280] truncate">· {order.receiverName}</span>
                    </div>
                    <p className="text-xs text-[#6B7280] mt-0.5 truncate">
                      {order.awbNumber ? `AWB ${order.awbNumber}` : 'No AWB yet'}
                      {order.courierPartner ? ` · ${order.courierPartner}` : ''}
                      {order.receiverCity ? ` · ${order.receiverCity}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2">
                    <OrderStatusLabel status={order.status} />
                    <ChevronRight className="w-4 h-4 text-[#6B7280]" />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 space-y-3">
            {selectedOrder && (
              <>
                <div className="rounded-2xl bg-white border border-[#E5E7EB] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-base font-bold text-[#111827] truncate">
                      {selectedOrder.orderNumber} · {selectedOrder.receiverName}
                    </p>
                    <p className="text-xs text-[#6B7280] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {[selectedOrder.receiverCity, selectedOrder.receiverState, selectedOrder.receiverPincode]
                          .filter(Boolean)
                          .join(', ') || 'Destination pending'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'order-detail', id: selectedOrder.id })}
                    className="h-9 px-3 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] text-xs font-semibold text-[#111827] hover:bg-white"
                  >
                    Open Full Order
                  </button>
                </div>

                <OrderTrackingTimeline
                  order={selectedOrder}
                  history={historyQuery.data}
                  loading={historyQuery.isLoading}
                  isFetching={historyQuery.isFetching || ordersQuery.isFetching}
                  canSync={canSync}
                  syncing={syncMutation.isPending}
                  onRefresh={() => {
                    void ordersQuery.refetch();
                    void historyQuery.refetch();
                  }}
                  onSyncTracking={async () => {
                    setSyncMsg(null);
                    try {
                      const res = await syncMutation.mutateAsync(selectedOrder.id);
                      setSyncMsg(String(res.message ?? 'Tracking synchronized with courier.'));
                    } catch (e) {
                      setSyncMsg(getApiErrorMessage(e));
                    }
                  }}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
