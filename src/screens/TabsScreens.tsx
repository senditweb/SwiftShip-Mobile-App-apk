import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Banknote,
  Bell,
  BellRing,
  Building2,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  KeyRound,
  Layers,
  LogOut,
  MapPin,
  Navigation,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Tag,
  Truck,
  UploadCloud,
  FileSpreadsheet,
  UserCheck,
  Wallet as WalletIcon,
} from 'lucide-react';
import { OfflineDraftsBanner } from '../components/OfflineDraftsBanner';
import { OrderStatusLabel } from '../components/StatusText';
import { OrderListItem } from '../components/OrderListItem';
import {
  useBankDetails,
  useCodReconciliation,
  useMerchantProfile,
  useOrders,
  usePickupLocations,
  useWallet,
} from '../hooks/useOrders';
import { getApiErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import {
  formatCurrency,
  formatDate,
  isActive,
  isCOD,
  isDelivered,
  isInTransit,
  isNDR,
  isPendingPickup,
  isRTO,
} from '../lib/mappers';
import { useAppRouter } from '../lib/router';
import type { OrderFilter } from '../lib/types';
import {
  loadLocalBank,
  loadLocalProfile,
  loadSellerBillingTerms,
  mergeWarehouses,
  saveSellerBillingTerms,
  useWarehouses,
} from '../lib/warehouse-store';

export const DashboardScreen: React.FC = () => {
  const { navigate } = useAppRouter();
  const { name, companyName, userId, walletBalance } = useAuth();
  const ordersQuery = useOrders();
  const walletQuery = useWallet(userId);
  const codQuery = useCodReconciliation();

  const orders = ordersQuery.data ?? [];
  const pendingPickupCount = useMemo(
    () => orders.filter((o) => isPendingPickup(o.status)).length,
    [orders]
  );
  const inTransitCount = useMemo(
    () => orders.filter((o) => isInTransit(o.status)).length,
    [orders]
  );
  const alertCount = useMemo(
    () => orders.filter((o) => isNDR(o.status) || isRTO(o.status)).length,
    [orders]
  );
  const displayBalance = walletQuery.data?.balance ?? walletBalance;
  const pendingPayoutTotal = useMemo(
    () =>
      (codQuery.data ?? [])
        .filter((item) => item.status !== 'COD_REMITTED')
        .reduce((sum, item) => sum + item.amount, 0),
    [codQuery.data]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#6B7280] truncate">
            {companyName || 'SwiftShip Merchant'} · {name || 'Account'}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight mt-0.5">
            Shipment Overview
          </h1>
        </div>
        <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              void ordersQuery.refetch();
              void walletQuery.refetch();
            }}
            aria-label="Refresh dashboard"
            className="h-10 sm:h-11 px-2 sm:px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#F5F6FA] active:scale-[0.98] transition min-w-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6B7280] shrink-0 ${ordersQuery.isFetching ? 'animate-spin' : ''}`} />
            <span className="sm:hidden truncate">Sync</span>
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ name: 'channels' })}
            className="h-10 sm:h-11 px-2 sm:px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#374151] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#F9FAFB] active:scale-[0.98] transition whitespace-nowrap shadow-xs min-w-0"
          >
            <Store className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 shrink-0" />
            <span className="truncate">Channels</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ name: 'create-shipment' })}
            className="h-10 sm:h-11 px-2 sm:px-4 rounded-xl bg-[#3B82F6] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#2563EB] active:scale-[0.98] transition whitespace-nowrap shadow-xs min-w-0"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="sm:hidden truncate">Ship</span>
            <span className="hidden sm:inline">Create Shipment</span>
          </button>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={() => navigate({ name: 'orders', filter: 'ALL' })}
          className="flex flex-col justify-between min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#3B82F6]/40 transition text-left"
        >
          <div>
            <p className="text-xs text-[#6B7280] font-medium truncate">Total Orders</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-[#111827] tabular-nums mt-1 leading-tight">
              {ordersQuery.isLoading ? '—' : orders.length}
            </p>
          </div>
          <p className="text-xs text-[#3B82F6] mt-2 font-medium flex items-center gap-0.5 truncate">
            <span>View all</span>
            <ChevronRight className="w-3 h-3 shrink-0" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate({ name: 'orders', filter: 'PENDING_PICKUP' })}
          className="flex flex-col justify-between min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#F59E0B]/40 transition text-left"
        >
          <div>
            <p className="text-xs text-[#6B7280] font-medium truncate">Pending Pickup</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-[#F59E0B] tabular-nums mt-1 leading-tight">
              {ordersQuery.isLoading ? '—' : pendingPickupCount}
            </p>
          </div>
          <p className="text-xs text-[#6B7280] mt-2 truncate">Awaiting pickup</p>
        </button>

        <button
          type="button"
          onClick={() => navigate({ name: 'orders', filter: 'IN_TRANSIT' })}
          className="flex flex-col justify-between min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#3B82F6]/40 transition text-left"
        >
          <div>
            <p className="text-xs text-[#6B7280] font-medium truncate">In Transit</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-[#3B82F6] tabular-nums mt-1 leading-tight">
              {ordersQuery.isLoading ? '—' : inTransitCount}
            </p>
          </div>
          <p className="text-xs text-[#6B7280] mt-2 truncate">Currently moving</p>
        </button>

        <button
          type="button"
          onClick={() => navigate({ name: 'orders', filter: 'NDR' })}
          className="flex flex-col justify-between min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#DC2626]/40 transition text-left"
        >
          <div>
            <p className="text-xs text-[#6B7280] font-medium truncate">NDR &amp; Alerts</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-[#DC2626] tabular-nums mt-1 leading-tight">
              {ordersQuery.isLoading ? '—' : alertCount}
            </p>
          </div>
          <p className="text-xs text-[#DC2626] mt-2 font-medium truncate">
            {alertCount > 0 ? 'Needs attention' : 'No alerts'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate({ name: 'wallet' })}
          className="col-span-2 lg:col-span-1 flex flex-col justify-between p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#3B82F6]/40 transition text-left"
        >
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#6B7280] font-medium truncate">Wallet Balance</p>
              <span className="text-[11px] font-semibold text-[#2563EB] bg-blue-50 px-2 py-0.5 rounded-md shrink-0">
                Top Up
              </span>
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-[#111827] tabular-nums mt-1 truncate leading-tight">
              {formatCurrency(displayBalance)}
            </p>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[#16A34A] font-medium truncate">
            <span className="truncate">COD Due: {formatCurrency(pendingPayoutTotal)}</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#9CA3AF]" />
          </div>
        </button>
      </section>

      <OfflineDraftsBanner compact />

      <section className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#E5E7EB]">
          <h2 className="font-display text-base font-bold text-[#111827]">Recent Orders</h2>
          <button
            type="button"
            onClick={() => navigate({ name: 'orders' })}
            className="min-h-[44px] px-2 text-xs font-semibold text-[#3B82F6] hover:underline flex items-center gap-1"
          >
            See all
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {ordersQuery.isLoading ? (
          <div className="p-6 text-sm text-[#6B7280]">Loading orders...</div>
        ) : ordersQuery.isError ? (
          <div className="p-6 space-y-3">
            <p className="text-sm text-[#DC2626] font-medium">
              {getApiErrorMessage(ordersQuery.error)}
            </p>
            <button
              type="button"
              onClick={() => void ordersQuery.refetch()}
              className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#111827]"
            >
              Retry
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Package className="w-8 h-8 text-[#6B7280] mx-auto" />
            <p className="text-sm font-medium text-[#111827]">No orders yet</p>
            <p className="text-xs text-[#6B7280]">Create your first shipment to assign a courier and generate a label.</p>
            <button
              type="button"
              onClick={() => navigate({ name: 'create-shipment' })}
              className="h-11 px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold"
            >
              Create Shipment
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {orders.slice(0, 6).map((order) => (
              <OrderListItem
                key={order.id || order.orderNumber}
                order={order}
                onSelect={(id) => navigate({ name: 'order-detail', id })}
                onTrack={(orderId) => navigate({ name: 'order-tracking', orderId })}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const OrdersScreen: React.FC<{ initialFilter?: OrderFilter }> = ({ initialFilter }) => {
  const { navigate } = useAppRouter();
  const ordersQuery = useOrders();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<OrderFilter>(initialFilter ?? 'ALL');

  useEffect(() => {
    if (initialFilter) {
      setFilter(initialFilter);
    }
  }, [initialFilter]);

  const filtered = useMemo(() => {
    const list = ordersQuery.data ?? [];
    return list.filter((order) => {
      if (filter === 'PENDING_PICKUP' && !isPendingPickup(order.status)) return false;
      if (filter === 'IN_TRANSIT' && !isInTransit(order.status)) return false;
      if (filter === 'ACTIVE' && !isActive(order.status)) return false;
      if (filter === 'DELIVERED' && !isDelivered(order.status)) return false;
      if (filter === 'NDR' && !isNDR(order.status)) return false;
      if (filter === 'RTO' && !isRTO(order.status)) return false;
      if (filter === 'COD' && !isCOD(order.paymentMethod)) return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.receiverName.toLowerCase().includes(q) ||
        order.awbNumber.toLowerCase().includes(q) ||
        order.receiverCity.toLowerCase().includes(q)
      );
    });
  }, [ordersQuery.data, filter, search]);

  const filterButtons: { key: OrderFilter; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING_PICKUP', label: 'Pending Pickup' },
    { key: 'IN_TRANSIT', label: 'In Transit' },
    { key: 'DELIVERED', label: 'Delivered' },
    { key: 'NDR', label: 'NDR' },
    { key: 'RTO', label: 'RTO' },
    { key: 'COD', label: 'COD' },
  ];

  return (
    <div className="space-y-4 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">Orders</h1>
        <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => navigate({ name: 'order-tracking' })}
            className="h-10 sm:h-11 px-2 sm:px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#F5F6FA] active:scale-[0.98] transition whitespace-nowrap min-w-0"
          >
            <Navigation className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#3B82F6] shrink-0" />
            <span className="sm:hidden truncate">Track</span>
            <span className="hidden sm:inline">Track All</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ name: 'bulk-upload' })}
            className="h-10 sm:h-11 px-2 sm:px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-[#374151] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#F9FAFB] active:scale-[0.98] transition whitespace-nowrap shadow-xs min-w-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 shrink-0" />
            <span className="sm:hidden truncate">Bulk</span>
            <span className="hidden sm:inline">Bulk Upload</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ name: 'create-shipment' })}
            className="h-10 sm:h-11 px-2 sm:px-4 rounded-xl bg-[#3B82F6] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#2563EB] active:scale-[0.98] transition whitespace-nowrap shadow-xs min-w-0"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="sm:hidden truncate">New</span>
            <span className="hidden sm:inline">New Order</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, AWB, receiver, city..."
            className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-white pl-10 pr-4 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
          />
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-white border border-[#E5E7EB] rounded-xl overflow-x-auto max-w-full min-w-0 scrollbar-none touch-pan-x">
          {filterButtons.map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setFilter(btn.key)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                filter === btn.key
                  ? 'bg-[#3B82F6] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827] hover:bg-[#F9FAFB]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <OfflineDraftsBanner compact />

      <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
        {ordersQuery.isLoading ? (
          <div className="p-6 text-sm text-[#6B7280]">Fetching orders...</div>
        ) : ordersQuery.isError ? (
          <div className="p-6 space-y-3">
            <p className="text-sm text-[#DC2626] font-medium">{getApiErrorMessage(ordersQuery.error)}</p>
            <button
              type="button"
              onClick={() => void ordersQuery.refetch()}
              className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B7280]">
            No orders match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {filtered.map((order) => (
              <OrderListItem
                key={order.id || order.orderNumber}
                order={order}
                onSelect={(id) => navigate({ name: 'order-detail', id })}
                onTrack={(orderId) => navigate({ name: 'order-tracking', orderId })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const OperationsScreen: React.FC = () => {
  const { navigate } = useAppRouter();
  const { role } = useAuth();
  const isAdmin = (role ?? '').toUpperCase().includes('ADMIN');

  const tools = [
    {
      title: 'Store Channels & OMS',
      subtitle: 'Connect Shopify, WooCommerce, Wix & OMS sync',
      icon: Store,
      action: () => navigate({ name: 'channels' }),
    },
    {
      title: 'Bulk Order Upload',
      subtitle: 'Import orders in bulk via Excel (.xlsx) or CSV',
      icon: FileSpreadsheet,
      action: () => navigate({ name: 'bulk-upload' }),
    },
    {
      title: 'Create Shipment',
      subtitle: 'Book a new COD or PREPAID shipment',
      icon: Plus,
      action: () => navigate({ name: 'create-shipment' }),
    },
    {
      title: 'Track Shipments',
      subtitle: 'Live tracking & scan history for all orders',
      icon: Navigation,
      action: () => navigate({ name: 'order-tracking' }),
    },
    {
      title: 'Pincode Serviceability & EDD',
      subtitle: 'Check courier rates, zones & estimated delivery dates',
      icon: Search,
      action: () => navigate({ name: 'serviceability' }),
    },
    {
      title: 'Courier Assignment',
      subtitle: 'Compare courier rates & ship pending orders',
      icon: Truck,
      action: () => navigate({ name: 'courier-assignment' }),
    },
    {
      title: 'Bulk Courier Assign',
      subtitle: 'Assign one courier across multiple orders',
      icon: Layers,
      action: () => navigate({ name: 'bulk-assign' }),
    },
    {
      title: 'Label & Schedule Pickup',
      subtitle: 'Download shipping label and request pickup',
      icon: Tag,
      action: () => navigate({ name: 'label-pickup' }),
    },
    {
      title: 'Label Preferences',
      subtitle: 'Customize thermal formats, barcodes & printed fields',
      icon: Printer,
      action: () => navigate({ name: 'label-preferences' }),
    },
    {
      title: 'Clubbed Bulk Print',
      subtitle: 'Print combined labels and invoices in batch',
      icon: Printer,
      action: () => navigate({ name: 'clubbed-print' }),
    },
    {
      title: 'Pending Payouts',
      subtitle: 'View and release COD remittance payouts',
      icon: Banknote,
      action: () => navigate({ name: 'pending-payouts' }),
    },
    {
      title: '7-Day Settlement Cycles',
      subtitle: 'Grouped weekly COD payout breakdown',
      icon: CreditCard,
      action: () => navigate({ name: 'pending-payouts-grouped' }),
    },
    {
      title: 'Weight Discrepancies',
      subtitle: 'Accept or dispute courier weight charges',
      icon: Scale,
      action: () => navigate({ name: 'weight-discrepancy' }),
    },
    {
      title: 'Manage Couriers',
      subtitle: 'Enable or pause active courier partners',
      icon: Settings,
      action: () => navigate({ name: 'manage-couriers' }),
    },
    {
      title: 'Warehouse Locations',
      subtitle: 'Add and manage pickup warehouse addresses',
      icon: MapPin,
      action: () => navigate({ name: 'warehouses' }),
    },
    ...(isAdmin
      ? [
          {
            title: 'API Health Check',
            subtitle: 'Verify all backend endpoints live',
            icon: Activity,
            action: () => navigate({ name: 'debug' }),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
          Operations
        </h1>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Dispatch, labels, settlements, and courier controls
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {tools.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              onClick={item.action}
              className="w-full text-left rounded-2xl bg-white border border-[#E5E7EB] p-4 min-h-[68px] flex items-center justify-between gap-3 hover:border-[#3B82F6]/40 active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#F5F6FA] border border-[#E5E7EB] flex items-center justify-center text-[#3B82F6] shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111827] truncate">{item.title}</p>
                  <p className="text-xs text-[#6B7280] truncate mt-0.5">{item.subtitle}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const WalletScreen: React.FC = () => {
  const { navigate } = useAppRouter();
  const { userId, walletBalance } = useAuth();
  const walletQuery = useWallet(userId);
  const codQuery = useCodReconciliation();
  const wallet = walletQuery.data;
  const balance = wallet?.balance ?? walletBalance;
  const codPendingTotal = useMemo(
    () =>
      (codQuery.data ?? [])
        .filter((item) => item.status !== 'COD_REMITTED')
        .reduce((sum, item) => sum + item.amount, 0),
    [codQuery.data]
  );
  const codPendingCount = useMemo(
    () => (codQuery.data ?? []).filter((item) => item.status !== 'COD_REMITTED').length,
    [codQuery.data]
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">Wallet</h1>
        <button
          type="button"
          onClick={() => navigate({ name: 'wallet-recharge' })}
          className="h-11 px-4 rounded-xl bg-[#3B82F6] text-white text-sm font-semibold flex items-center gap-2 hover:bg-[#2563EB]"
        >
          <Plus className="w-4 h-4" />
          Recharge
        </button>
      </div>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs text-[#6B7280]">Available Shipping Balance</p>
          <p className="font-mono text-3xl font-bold text-[#111827] tabular-nums mt-1">
            {formatCurrency(balance)}
          </p>
          <p className="text-xs text-[#6B7280] mt-1">
            Pending COD Queue: <span className="font-mono font-semibold text-[#16A34A]">{formatCurrency(codPendingTotal)}</span> ({codPendingCount})
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ name: 'pending-payouts' })}
          className="h-11 px-4 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] text-[#111827] text-xs font-semibold hover:bg-white transition whitespace-nowrap"
        >
          COD Reconciliation ({codPendingCount})
        </button>
      </div>

      <section className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#E5E7EB]">
          <h2 className="font-display text-base font-bold text-[#111827]">Transaction Ledger</h2>
          <button
            type="button"
            onClick={() => void walletQuery.refetch()}
            className="min-h-[44px] px-2 text-xs font-medium text-[#3B82F6]"
          >
            Refresh
          </button>
        </div>

        {walletQuery.isLoading ? (
          <div className="p-6 text-sm text-[#6B7280]">Loading wallet ledger...</div>
        ) : walletQuery.isError ? (
          <div className="p-6 text-sm text-[#DC2626]">{getApiErrorMessage(walletQuery.error)}</div>
        ) : !wallet || wallet.transactions.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <WalletIcon className="w-7 h-7 text-[#6B7280] mx-auto" />
            <p className="text-sm text-[#6B7280]">No wallet transactions recorded yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {wallet.transactions.map((txn) => (
              <div
                key={txn.id}
                className="px-4 py-3.5 min-h-[60px] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111827] truncate">{txn.description}</p>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {formatDate(txn.createdAt)}
                    {txn.referenceId ? ` · Ref ${txn.referenceId}` : ''}
                  </p>
                </div>
                <p
                  className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                    txn.type === 'CREDIT' ? 'text-[#16A34A]' : 'text-[#111827]'
                  }`}
                >
                  {txn.type === 'CREDIT' ? '+' : '-'}
                  {formatCurrency(txn.amount)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

interface PushNotificationPrefs {
  enabled: boolean;
  pickupBooked: boolean;
  inTransitUpdates: boolean;
  deliveredAlerts: boolean;
  ndrRtoAlerts: boolean;
}

const DEFAULT_PUSH_PREFS: PushNotificationPrefs = {
  enabled: true,
  pickupBooked: true,
  inTransitUpdates: true,
  deliveredAlerts: true,
  ndrRtoAlerts: true,
};

function loadPushPrefs(userId?: string): PushNotificationPrefs {
  try {
    const raw = localStorage.getItem(`swiftship_push_prefs_${userId || 'default'}`);
    if (raw) {
      return { ...DEFAULT_PUSH_PREFS, ...(JSON.parse(raw) as Partial<PushNotificationPrefs>) };
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_PUSH_PREFS;
}

function savePushPrefs(userId: string | undefined, prefs: PushNotificationPrefs) {
  try {
    localStorage.setItem(`swiftship_push_prefs_${userId || 'default'}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage write errors
  }
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}> = ({ checked, disabled, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 ${
      disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
    } ${checked ? 'bg-[#3B82F6]' : 'bg-[#D1D5DB]'}`}
  >
    <span
      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0.5'
      }`}
    />
  </button>
);

export const AccountScreen: React.FC = () => {
  const { navigate } = useAppRouter();
  const { name, companyName, role, userId, tenantId, walletBalance, logout } = useAuth();
  const isAdmin = (role ?? '').toUpperCase().includes('ADMIN');

  const profileQuery = useMerchantProfile(userId);
  const bankQuery = useBankDetails(userId);
  const pickupQuery = usePickupLocations();
  const walletQuery = useWallet(userId);
  const { warehouses: localWarehouses } = useWarehouses();

  const [pushPrefs, setPushPrefs] = useState<PushNotificationPrefs>(() => loadPushPrefs(userId));
  const [previewAlert, setPreviewAlert] = useState<string | null>(null);
  const [alertsExpanded, setAlertsExpanded] = useState(false);

  const [billingTerms, setBillingTerms] = useState(() => loadSellerBillingTerms(userId));
  const [billingSavedMsg, setBillingSavedMsg] = useState(false);

  useEffect(() => {
    setPushPrefs(loadPushPrefs(userId));
    setBillingTerms(loadSellerBillingTerms(userId));
  }, [userId]);

  const localProfile = loadLocalProfile(userId);
  const localBank = loadLocalBank(userId);
  const warehouses = useMemo(
    () => mergeWarehouses(pickupQuery.data ?? [], localWarehouses),
    [pickupQuery.data, localWarehouses]
  );

  const displayCompany =
    profileQuery.data?.companyName || localProfile?.companyName || companyName || 'SwiftShip Merchant';
  const displayName = profileQuery.data?.name || localProfile?.name || name || 'Merchant';
  const gstin = profileQuery.data?.gstNumber || localProfile?.gstNumber || '';
  const city = profileQuery.data?.city || localProfile?.city || '';
  const liveWalletBalance = walletQuery.data?.balance ?? walletBalance;

  const bankAccNum = bankQuery.data?.accountNumber || localBank?.accountNumber || '';
  const bankIfsc = bankQuery.data?.ifscCode || localBank?.ifscCode || '';
  const bankName = bankQuery.data?.bankName || localBank?.bankName || '';
  const bankLinked = Boolean(bankAccNum && bankIfsc);
  const maskedAcc = bankAccNum ? `••••${bankAccNum.slice(-4)}` : '';

  const defaultWh = warehouses.find((w) => w.isDefault) ?? warehouses[0];
  const initials = displayCompany
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'SS';

  const updateBillingTerm = <K extends keyof ReturnType<typeof loadSellerBillingTerms>>(
    key: K,
    val: ReturnType<typeof loadSellerBillingTerms>[K]
  ) => {
    setBillingTerms((prev) => {
      let comm = prev.codCommissionPct;
      if (key === 'creditTimelineDays') {
        const days = Number(val);
        if (days === 1) comm = 2.0;
        else if (days === 2) comm = 1.75;
        else if (days === 7) comm = 1.5;
        else if (days === 15) comm = 1.25;
        else if (days === 30) comm = 1.0;
      }
      const next = {
        ...prev,
        [key]: val,
        ...(key === 'creditTimelineDays' ? { codCommissionPct: comm } : {}),
      };
      saveSellerBillingTerms(userId, next);
      return next;
    });
    setBillingSavedMsg(true);
    setTimeout(() => setBillingSavedMsg(false), 3000);
  };

  const updatePushPref = (key: keyof PushNotificationPrefs, value: boolean) => {
    setPushPrefs((prev) => {
      const next = { ...prev, [key]: value };
      savePushPrefs(userId, next);
      return next;
    });
    setPreviewAlert(null);
  };

  const triggerTestNotification = () => {
    const enabledChannels = [
      pushPrefs.pickupBooked && 'Pickup & Manifested',
      pushPrefs.inTransitUpdates && 'In Transit & Out for Delivery',
      pushPrefs.deliveredAlerts && 'Delivered',
      pushPrefs.ndrRtoAlerts && 'NDR & RTO Exceptions',
    ].filter(Boolean) as string[];

    if (!pushPrefs.enabled || enabledChannels.length === 0) {
      setPreviewAlert('Enable Push Notifications and at least one order alert type to preview.');
      return;
    }

    const message = `Sample order alert active for: ${enabledChannels.join(', ')}.`;
    setPreviewAlert(message);

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('SwiftShip Order Update', {
          body: 'Order #SWF-10428 is now Out for Delivery.',
        });
      } catch {
        // Ignore browser notification errors in restricted contexts
      }
    }
  };

  const alertChannels: {
    key: Exclude<keyof PushNotificationPrefs, 'enabled'>;
    title: string;
    description: string;
  }[] = [
    {
      key: 'pickupBooked',
      title: 'Pickup & Manifested',
      description: 'When an AWB is generated, manifested, or picked up',
    },
    {
      key: 'inTransitUpdates',
      title: 'In Transit & Out for Delivery',
      description: 'Hub scan milestones and out-for-delivery alerts',
    },
    {
      key: 'deliveredAlerts',
      title: 'Delivered Confirmations',
      description: 'Confirmation when the buyer receives the shipment',
    },
    {
      key: 'ndrRtoAlerts',
      title: 'NDR & RTO Exceptions',
      description: 'Immediate alerts on failed delivery attempts or returns',
    },
  ];

  const activeAlertCount = alertChannels.filter((c) => pushPrefs[c.key]).length;

  const businessRows = [
    {
      label: 'Merchant Profile & KYC',
      sub: [gstin ? `GSTIN ${gstin}` : 'GSTIN not added', city || 'Business address & PAN']
        .filter(Boolean)
        .join(' · '),
      icon: UserCheck,
      onClick: () => navigate({ name: 'account-details' }),
    },
    {
      label: 'Bank Account & Remittance',
      sub: bankLinked
        ? [bankName || 'Linked Account', maskedAcc, bankIfsc].filter(Boolean).join(' · ')
        : 'Add bank account & IFSC for COD settlements',
      icon: Building2,
      onClick: () => navigate({ name: 'account-bank' }),
    },
    {
      label: 'Warehouse Locations',
      sub:
        warehouses.length > 0
          ? `${warehouses.length} pickup hub${warehouses.length > 1 ? 's' : ''}${defaultWh ? ` · Primary: ${defaultWh.name}` : ''}`
          : 'Add pickup warehouse addresses',
      icon: MapPin,
      onClick: () => navigate({ name: 'warehouses' }),
    },
    {
      label: 'Shipping Label Preferences',
      sub: 'Thermal 4×6 / A4 format, barcodes & privacy masking',
      icon: Tag,
      onClick: () => navigate({ name: 'label-preferences' }),
    },
    {
      label: 'Sales Channels & Webhooks',
      sub: 'Shopify, WooCommerce & store order sync',
      icon: Store,
      onClick: () => navigate({ name: 'channels' }),
    },
  ];

  const securityRows = [
    {
      label: 'Change Password',
      sub: 'Update merchant portal login credentials',
      icon: KeyRound,
      onClick: () => navigate({ name: 'account-password' }),
    },
    ...(isAdmin
      ? [
          {
            label: 'API Health Check',
            sub: 'Run live diagnostics against SwiftShip endpoints',
            icon: AlertTriangle,
            onClick: () => navigate({ name: 'debug' }),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">Account</h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Merchant profile, settlements, security &amp; alert preferences
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ name: 'account-details' })}
          className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] hover:bg-[#F5F6FA] transition"
        >
          Edit Profile
        </button>
      </div>

      {/* Merchant Identity Hero + Quick Readiness Summary */}
      <section className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
        <div className="p-5 flex items-center gap-4">
          <div
            aria-hidden="true"
            className="w-14 h-14 rounded-2xl bg-[#111827] text-white font-display text-lg font-bold flex items-center justify-center shrink-0 tracking-tight"
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold text-[#111827] truncate">
              {displayCompany}
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5 truncate">
              {displayName} · {role || 'MERCHANT'}
            </p>
            <p className="text-[11px] font-mono text-[#6B7280] mt-1 tabular-nums truncate">
              User {userId || '—'} · Tenant {tenantId || '—'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 border-t border-[#E5E7EB] divide-x divide-[#E5E7EB] bg-[#F5F6FA]/50">
          <button
            type="button"
            onClick={() => navigate({ name: 'wallet' })}
            className="px-3.5 py-3 text-left hover:bg-[#F5F6FA] transition min-h-[56px]"
          >
            <p className="text-[11px] text-[#6B7280]">Wallet</p>
            <p className="font-mono text-sm font-bold text-[#111827] tabular-nums truncate mt-0.5">
              {formatCurrency(liveWalletBalance)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate({ name: 'warehouses' })}
            className="px-3.5 py-3 text-left hover:bg-[#F5F6FA] transition min-h-[56px]"
          >
            <p className="text-[11px] text-[#6B7280]">Warehouses</p>
            <p className="font-mono text-sm font-bold text-[#111827] tabular-nums truncate mt-0.5">
              {warehouses.length} {warehouses.length === 1 ? 'Hub' : 'Hubs'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate({ name: 'account-bank' })}
            className="px-3.5 py-3 text-left hover:bg-[#F5F6FA] transition min-h-[56px]"
          >
            <p className="text-[11px] text-[#6B7280]">COD Bank</p>
            <p
              className={`text-sm font-semibold truncate mt-0.5 ${
                bankLinked ? 'text-[#16A34A]' : 'text-[#D97706]'
              }`}
            >
              {bankLinked ? maskedAcc || 'Verified' : 'Setup Needed'}
            </p>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Business, Logistics & Security */}
        <div className="lg:col-span-7 space-y-5">
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[#6B7280] px-1">
              Business &amp; Dispatch Settings
            </h3>
            <div className="rounded-2xl bg-white border border-[#E5E7EB] divide-y divide-[#E5E7EB] overflow-hidden">
              {businessRows.map((row) => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={row.onClick}
                    className="w-full text-left px-4 py-3.5 min-h-[64px] flex items-center justify-between gap-3 hover:bg-[#F5F6FA]/70 transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#F5F6FA] flex items-center justify-center text-[#3B82F6] shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111827]">{row.label}</p>
                        <p className="text-xs text-[#6B7280] truncate mt-0.5">{row.sub}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[#6B7280] px-1">Security &amp; Access</h3>
            <div className="rounded-2xl bg-white border border-[#E5E7EB] divide-y divide-[#E5E7EB] overflow-hidden">
              {securityRows.map((row) => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={row.onClick}
                    className="w-full text-left px-4 py-3.5 min-h-[64px] flex items-center justify-between gap-3 hover:bg-[#F5F6FA]/70 transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#F5F6FA] flex items-center justify-center text-[#3B82F6] shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111827]">{row.label}</p>
                        <p className="text-xs text-[#6B7280] truncate mt-0.5">{row.sub}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>

          {isAdmin && (
            <section className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#16A34A]/10 flex items-center justify-center text-[#16A34A] shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827]">
                      Seller Billing &amp; COD Settlement Terms (Admin)
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      Credit cycle &amp; postpaid commission deduction rules
                    </p>
                  </div>
                </div>
                {billingSavedMsg && (
                  <span className="text-xs font-semibold text-[#16A34A] flex items-center gap-1 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Saved
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1">
                    Billing System
                  </label>
                  <select
                    value={billingTerms.billingType}
                    onChange={(e) =>
                      updateBillingTerm(
                        'billingType',
                        e.target.value as 'PREPAID' | 'POSTPAID_CREDIT'
                      )
                    }
                    className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-xs font-semibold text-[#111827]"
                  >
                    <option value="POSTPAID_CREDIT">Postpaid Credit System</option>
                    <option value="PREPAID">Prepaid Wallet</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1">
                    Credit Timeline
                  </label>
                  <select
                    value={billingTerms.creditTimelineDays}
                    onChange={(e) =>
                      updateBillingTerm('creditTimelineDays', Number(e.target.value))
                    }
                    className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-xs font-semibold text-[#111827]"
                  >
                    <option value="1">T+1 Day (Express)</option>
                    <option value="2">T+2 Days</option>
                    <option value="7">T+7 Days (Standard)</option>
                    <option value="15">T+15 Days</option>
                    <option value="30">T+30 Days</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1">
                    COD Commission (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={billingTerms.codCommissionPct}
                    onChange={(e) =>
                      updateBillingTerm('codCommissionPct', Number(e.target.value) || 0)
                    }
                    className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-xs font-mono font-semibold text-[#111827] tabular-nums"
                  />
                </div>
              </div>

              <p className="text-xs text-[#6B7280] leading-relaxed">
                {billingTerms.billingType === 'POSTPAID_CREDIT'
                  ? `Postpaid active · T+${billingTerms.creditTimelineDays} settlement cycle · ${billingTerms.codCommissionPct}% COD commission deducted before payout.`
                  : 'Prepaid wallet mode active · Standard remittance without credit deductions.'}
              </p>

              <p className="pt-2 border-t border-[#E5E7EB] text-[11px] font-mono text-[#6B7280] tabular-nums">
                Tiers: T+1 2.0% · T+2 1.75% · T+7 1.5% · T+15 1.25% · T+30 1.0%
              </p>
            </section>
          )}
        </div>

        {/* Right Column: Notifications & Session */}
        <div className="lg:col-span-5 space-y-5">
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-[#6B7280] px-1">Alerts &amp; Session</h3>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
              <div className="px-4 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#3B82F6]/10 flex items-center justify-center text-[#3B82F6] shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827]">Order Status Alerts</p>
                    <p className="text-xs text-[#6B7280] mt-0.5 tabular-nums">
                      {pushPrefs.enabled
                        ? `${activeAlertCount} of ${alertChannels.length} alerts active`
                        : 'Alerts paused on this device'}
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={pushPrefs.enabled}
                  label="Enable order status alerts"
                  onChange={(next) => updatePushPref('enabled', next)}
                />
              </div>

              <div className="px-4 py-2.5 bg-[#F5F6FA]/70 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setAlertsExpanded((prev) => !prev)}
                  className="min-h-[36px] text-xs font-semibold text-[#111827] hover:text-[#3B82F6] transition"
                >
                  {alertsExpanded ? 'Hide alert channels' : 'Customize alert channels'}
                </button>
                <button
                  type="button"
                  onClick={triggerTestNotification}
                  className="min-h-[36px] px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#3B82F6] flex items-center gap-1.5 hover:bg-[#3B82F6]/5 transition"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  Test Alert
                </button>
              </div>

              {alertsExpanded && (
                <div className="divide-y divide-[#E5E7EB] border-t border-[#E5E7EB]">
                  {alertChannels.map((channel) => (
                    <div
                      key={channel.key}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold ${
                            pushPrefs.enabled ? 'text-[#111827]' : 'text-[#6B7280]'
                          }`}
                        >
                          {channel.title}
                        </p>
                        <p className="text-[11px] text-[#6B7280] mt-0.5">{channel.description}</p>
                      </div>
                      <ToggleSwitch
                        checked={pushPrefs.enabled && pushPrefs[channel.key]}
                        disabled={!pushPrefs.enabled}
                        label={channel.title}
                        onChange={(next) => updatePushPref(channel.key, next)}
                      />
                    </div>
                  ))}
                </div>
              )}

              {previewAlert && (
                <div className="px-4 py-3 bg-[#16A34A]/10 border-t border-[#16A34A]/20 flex items-center gap-2 text-xs font-medium text-[#16A34A]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{previewAlert}</span>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 space-y-3">
              <div className="flex items-center gap-3 text-xs text-[#6B7280]">
                <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span className="truncate">
                  Signed in as <strong className="text-[#111827]">{displayName}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={logout}
                className="w-full h-12 rounded-xl border border-[#DC2626]/30 bg-white text-[#DC2626] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#DC2626]/5 active:scale-[0.99] transition"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
