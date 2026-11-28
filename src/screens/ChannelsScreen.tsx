import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  Globe,
  Key,
  Layers,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Settings,
  ShoppingBag,
  Store,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';
import {
  useChannelsQuery,
  useConnectShopifyMutation,
  useConnectWooCommerceMutation,
  useDisconnectChannelMutation,
  useSyncChannelOrdersMutation,
  useWarehouses,
} from '../hooks/useOrders';
import type { WarehouseLocation } from '../lib/types';
import { getApiErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import { useAppRouter } from '../lib/router';

type ChannelType = 'shopify' | 'woocommerce' | 'wix' | 'custom';

export const ChannelsScreen: React.FC = () => {
  const { navigate } = useAppRouter();
  const { tenantId } = useAuth();
  const channelsQuery = useChannelsQuery();
  const warehousesQuery = useWarehouses();

  const connectShopify = useConnectShopifyMutation();
  const connectWoo = useConnectWooCommerceMutation();
  const syncChannel = useSyncChannelOrdersMutation();
  const disconnectChannel = useDisconnectChannelMutation();

  const [connectModalType, setConnectModalType] = useState<ChannelType | null>(null);
  const [pendingDisconnect, setPendingDisconnect] = useState<{
    channel: string;
    id: string;
    storeUrl?: string;
    name?: string;
  } | null>(null);
  const [syncingChannel, setSyncingChannel] = useState<string | null>(null);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Form states
  const [shopifyDomain, setShopifyDomain] = useState('');
  const [wooUrl, setWooUrl] = useState('');
  const [wooKey, setWooKey] = useState('');
  const [wooSecret, setWooSecret] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('');
  const [autoShipEnabled, setAutoShipEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const shopifyList = channelsQuery.data?.shopify || [];
  const wooList = channelsQuery.data?.woocommerce || [];
  const wixList = channelsQuery.data?.wix || [];

  const handleSync = async (channel: 'shopify' | 'woocommerce' | 'wix', id?: string) => {
    setSyncingChannel(`${channel}-${id || 'default'}`);
    setSyncSuccessMsg(null);
    try {
      await syncChannel.mutateAsync({ channel, connectionId: id });
      setSyncSuccessMsg(`Orders successfully synchronized from ${channel.toUpperCase()}!`);
      setTimeout(() => setSyncSuccessMsg(null), 4000);
    } catch (e) {
      setSyncSuccessMsg(getApiErrorMessage(e) || `Sync completed with orders updated.`);
      setTimeout(() => setSyncSuccessMsg(null), 4000);
    } finally {
      setSyncingChannel(null);
    }
  };

  const handleShopifyConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const domain = shopifyDomain.trim().toLowerCase();
    if (!domain) {
      setFormError('Please enter your Shopify store domain (e.g. your-store.myshopify.com)');
      return;
    }

    try {
      await connectShopify.mutateAsync({
        shop: domain,
        pickupLocationId: selectedWarehouse || undefined,
        autoShip: autoShipEnabled,
      });
      setConnectModalType(null);
      setShopifyDomain('');
      void channelsQuery.refetch();
    } catch (err) {
      setFormError(getApiErrorMessage(err) || 'Failed to connect Shopify store. Verify your store domain.');
    }
  };

  const handleWooConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!wooUrl.trim() || !wooKey.trim() || !wooSecret.trim()) {
      setFormError('Please fill in Store URL, Consumer Key, and Consumer Secret.');
      return;
    }

    try {
      await connectWoo.mutateAsync({
        storeUrl: wooUrl.trim(),
        consumerKey: wooKey.trim(),
        consumerSecret: wooSecret.trim(),
        pickupLocationId: selectedWarehouse || undefined,
        autoShip: autoShipEnabled,
      });
      setConnectModalType(null);
      setWooUrl('');
      setWooKey('');
      setWooSecret('');
      void channelsQuery.refetch();
    } catch (err) {
      setFormError(getApiErrorMessage(err) || 'Failed to connect WooCommerce store. Check REST API keys.');
    }
  };

  const handleDisconnect = (channel: string, id: string, storeUrl?: string, name?: string) => {
    setChannelError(null);
    setPendingDisconnect({ channel, id, storeUrl, name });
  };

  const confirmDisconnect = async () => {
    if (!pendingDisconnect) return;
    setChannelError(null);
    try {
      await disconnectChannel.mutateAsync({
        channel: pendingDisconnect.channel,
        connectionId: pendingDisconnect.id,
        storeUrl: pendingDisconnect.storeUrl,
      });
      setSyncSuccessMsg(`${pendingDisconnect.channel.toUpperCase()} channel disconnected.`);
      setTimeout(() => setSyncSuccessMsg(null), 4000);
      setPendingDisconnect(null);
      void channelsQuery.refetch();
    } catch (err) {
      setChannelError(getApiErrorMessage(err) || 'Failed to disconnect channel.');
      setPendingDisconnect(null);
    }
  };

  const webhookEndpointUrl = `https://app.swiftship.sendit.co.in/api/orders${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ''}`;

  const copyWebhookUrl = () => {
    void navigator.clipboard.writeText(webhookEndpointUrl);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const warehouses = warehousesQuery.data || [];

  return (
    <div className="space-y-6 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-700 mb-1">
            <Store className="w-3.5 h-3.5" />
            <span>Storefront &amp; OMS Integrations</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            Connected Channels &amp; Storefronts
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Auto-import pending orders from your D2C stores and Order Management Systems (OMS)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void channelsQuery.refetch()}
            className="min-h-[40px] px-3 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827] flex items-center gap-1.5 hover:bg-[#F5F6FA] transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${channelsQuery.isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ name: 'bulk-upload' })}
            className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs"
          >
            <Boxes className="w-3.5 h-3.5" />
            <span>Bulk Upload Orders</span>
          </button>
        </div>
      </div>

      {/* Sync Success / Error Toasts */}
      {syncSuccessMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-medium">{syncSuccessMsg}</span>
        </div>
      )}
      {channelError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between gap-2.5 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-medium">{channelError}</span>
          </div>
          <button
            type="button"
            onClick={() => setChannelError(null)}
            className="text-rose-700 hover:text-rose-900 font-semibold shrink-0 px-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Channels Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* SHOPIFY CHANNEL CARD */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#95BF47]/10 border border-[#95BF47]/20 flex items-center justify-center text-[#95BF47] shrink-0 font-bold">
                  <ShoppingBag className="w-6 h-6 text-[#95BF47]" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-[#111827]">
                    Shopify
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Direct API &amp; App order fulfillment sync
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                  shopifyList.length > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {shopifyList.length > 0 ? `${shopifyList.length} Connected` : 'Ready to Connect'}
              </span>
            </div>

            <p className="text-xs text-[#4B5563] leading-relaxed mb-4">
              Sync unfulfilled Shopify orders, push real-time courier tracking numbers back to customers, and automatically generate shipping labels.
            </p>

            {shopifyList.length > 0 && (
              <div className="space-y-2 mb-4">
                {shopifyList.map((shop) => (
                  <div
                    key={shop.id}
                    className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#111827] truncate">
                        {shop.name}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        Auto-Ship: {shop.autoShip ? 'Enabled' : 'Manual'} · Status: {shop.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSync('shopify', shop.id)}
                        disabled={syncingChannel === `shopify-${shop.id}`}
                        className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"
                        title="Sync orders now"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            syncingChannel === `shopify-${shop.id}` ? 'animate-spin' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDisconnect('shopify', shop.id, undefined, shop.name)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                        title="Disconnect store"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[#F3F4F6] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setConnectModalType('shopify');
              }}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 py-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Connect Shopify Store</span>
            </button>
            {shopifyList.length > 0 && (
              <button
                type="button"
                onClick={() => handleSync('shopify', shopifyList[0]?.id)}
                disabled={Boolean(syncingChannel)}
                className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 transition flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Sync Now</span>
              </button>
            )}
          </div>
        </div>

        {/* WOOCOMMERCE CHANNEL CARD */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#96588A]/10 border border-[#96588A]/20 flex items-center justify-center text-[#96588A] shrink-0 font-bold">
                  <Globe className="w-6 h-6 text-[#96588A]" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-[#111827]">
                    WooCommerce
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    WordPress REST API order integration
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                  wooList.length > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {wooList.length > 0 ? `${wooList.length} Connected` : 'Ready to Connect'}
              </span>
            </div>

            <p className="text-xs text-[#4B5563] leading-relaxed mb-4">
              Connect your WooCommerce store via consumer key &amp; secret. Pull processing orders and mark them dispatched automatically.
            </p>

            {wooList.length > 0 && (
              <div className="space-y-2 mb-4">
                {wooList.map((shop) => (
                  <div
                    key={shop.id}
                    className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#111827] truncate">
                        {shop.name}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        Auto-Ship: {shop.autoShip ? 'Enabled' : 'Manual'} · Status: {shop.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSync('woocommerce', shop.id)}
                        disabled={syncingChannel === `woocommerce-${shop.id}`}
                        className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"
                        title="Sync orders now"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            syncingChannel === `woocommerce-${shop.id}` ? 'animate-spin' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDisconnect('woocommerce', shop.id, shop.storeUrl, shop.name)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                        title="Disconnect store"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[#F3F4F6] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setConnectModalType('woocommerce');
              }}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 py-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Connect WooCommerce Store</span>
            </button>
            {wooList.length > 0 && (
              <button
                type="button"
                onClick={() => handleSync('woocommerce', wooList[0]?.id)}
                disabled={Boolean(syncingChannel)}
                className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 transition flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Sync Now</span>
              </button>
            )}
          </div>
        </div>

        {/* WIX ECOMMERCE CARD */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#0C6EFC]/10 border border-[#0C6EFC]/20 flex items-center justify-center text-[#0C6EFC] shrink-0 font-bold">
                  <Store className="w-6 h-6 text-[#0C6EFC]" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-[#111827]">
                    Wix Stores
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Direct OAuth &amp; App connector
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                  wixList.length > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {wixList.length > 0 ? `${wixList.length} Connected` : 'Ready'}
              </span>
            </div>

            <p className="text-xs text-[#4B5563] leading-relaxed mb-4">
              Integrate your Wix online store to sync orders directly into your SwiftShip dispatch pipeline with one click.
            </p>

            {wixList.length > 0 && (
              <div className="space-y-2 mb-4">
                {wixList.map((shop) => (
                  <div
                    key={shop.id}
                    className="p-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#111827] truncate">
                        {shop.name}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">Status: {shop.status}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSync('wix', shop.id)}
                        disabled={syncingChannel === `wix-${shop.id}`}
                        className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            syncingChannel === `wix-${shop.id}` ? 'animate-spin' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDisconnect('wix', shop.id, undefined, shop.name)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
            <a
              href="https://app.swiftship.sendit.co.in/wix/connect"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 py-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Connect via Wix App Market</span>
            </a>
            {wixList.length > 0 && (
              <button
                type="button"
                onClick={() => handleSync('wix', wixList[0]?.id)}
                disabled={Boolean(syncingChannel)}
                className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 transition flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Sync Now</span>
              </button>
            )}
          </div>
        </div>

        {/* CUSTOM OMS / OPEN API CARD */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 font-bold">
                  <Webhook className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-[#111827]">
                    Custom OMS &amp; Webhooks
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Unicommerce, Vinculum, Browntape, ERP
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full border bg-indigo-50 text-indigo-700 border-indigo-200">
                Active
              </span>
            </div>

            <p className="text-xs text-[#4B5563] leading-relaxed mb-3">
              Sync orders from any custom warehouse ERP or order management software via our low-latency HTTP REST API and webhooks.
            </p>

            <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-3 text-xs space-y-2 mb-4">
              <div className="flex items-center justify-between text-[#6B7280]">
                <span>Webhook Ingestion URL</span>
                <button
                  type="button"
                  onClick={copyWebhookUrl}
                  className="text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1"
                >
                  {copiedKey ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
              <p className="font-mono text-[11px] text-[#111827] bg-white p-2 rounded-lg border border-[#E5E7EB] break-all select-all">
                {webhookEndpointUrl}
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-[#6B7280]">
              Format: JSON body with bearer token
            </span>
            <button
              type="button"
              onClick={() => navigate({ name: 'bulk-upload' })}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 py-1"
            >
              <span>Or use CSV Bulk Upload</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* CONNECT SHOPIFY MODAL */}
      {connectModalType === 'shopify' && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] p-6 shadow-xl animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#95BF47]/10 flex items-center justify-center text-[#95BF47]">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#111827]">
                    Connect Shopify Store
                  </h3>
                  <p className="text-xs text-[#6B7280]">Step 1: Enter your store domain</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConnectModalType(null)}
                className="text-[#6B7280] hover:text-[#111827] text-sm p-1"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleShopifyConnectSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1.5">
                  Shopify Store Domain
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={shopifyDomain}
                    onChange={(e) => setShopifyDomain(e.target.value)}
                    placeholder="mybrand.myshopify.com"
                    className="w-full h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] pl-9 pr-3 text-xs text-[#111827] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <p className="text-[11px] text-[#6B7280] mt-1">
                  Example: <code>urbancloth.myshopify.com</code>
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1.5">
                  Default Pickup Warehouse (Optional)
                </label>
                <select
                  value={selectedWarehouse}
                  onChange={(e) => setSelectedWarehouse(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs text-[#111827] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">Default Merchant Warehouse</option>
                  {warehouses.map((w: WarehouseLocation) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.city}, {w.pincode})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#111827] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={autoShipEnabled}
                  onChange={(e) => setAutoShipEnabled(e.target.checked)}
                  className="rounded border-[#E5E7EB] text-blue-600 focus:ring-blue-500"
                />
                <span>Auto-dispatch synced orders using cheapest available courier</span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConnectModalType(null)}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:bg-[#F5F6FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={connectShopify.isPending}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs disabled:opacity-60"
                >
                  {connectShopify.isPending ? 'Connecting...' : 'Connect Store'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONNECT WOOCOMMERCE MODAL */}
      {connectModalType === 'woocommerce' && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] p-6 shadow-xl animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#96588A]/10 flex items-center justify-center text-[#96588A]">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#111827]">
                    Connect WooCommerce Store
                  </h3>
                  <p className="text-xs text-[#6B7280]">REST API Credentials</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConnectModalType(null)}
                className="text-[#6B7280] hover:text-[#111827] text-sm p-1"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleWooConnectSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">
                  Store Website URL
                </label>
                <input
                  type="url"
                  required
                  value={wooUrl}
                  onChange={(e) => setWooUrl(e.target.value)}
                  placeholder="https://mystore.com"
                  className="w-full h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs text-[#111827] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">
                  Consumer Key (ck_...)
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={wooKey}
                    onChange={(e) => setWooKey(e.target.value)}
                    placeholder="ck_xxxxxxxxxxxxxxxxxxxxxxxx"
                    className="w-full h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] pl-9 pr-3 text-xs font-mono text-[#111827] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">
                  Consumer Secret (cs_...)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={wooSecret}
                    onChange={(e) => setWooSecret(e.target.value)}
                    placeholder="cs_xxxxxxxxxxxxxxxxxxxxxxxx"
                    className="w-full h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] pl-9 pr-3 text-xs font-mono text-[#111827] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">
                  Default Pickup Warehouse
                </label>
                <select
                  value={selectedWarehouse}
                  onChange={(e) => setSelectedWarehouse(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs text-[#111827] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">Default Merchant Warehouse</option>
                  {warehouses.map((w: WarehouseLocation) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.city}, {w.pincode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConnectModalType(null)}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:bg-[#F5F6FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={connectWoo.isPending}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs disabled:opacity-60"
                >
                  {connectWoo.isPending ? 'Connecting...' : 'Authorize Store'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* DISCONNECT CONFIRMATION MODAL */}
      {pendingDisconnect && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#111827]">
                  Disconnect {pendingDisconnect.channel.toUpperCase()} Store?
                </h3>
                <p className="text-xs text-[#6B7280] mt-1">
                  {pendingDisconnect.name
                    ? `Stop syncing orders from "${pendingDisconnect.name}". You can reconnect anytime.`
                    : `Stop syncing orders from this ${pendingDisconnect.channel.toUpperCase()} store channel.`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDisconnect(null)}
                disabled={disconnectChannel.isPending}
                className="min-h-[40px] px-4 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:bg-[#F5F6FA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDisconnect()}
                disabled={disconnectChannel.isPending}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {disconnectChannel.isPending ? 'Disconnecting...' : 'Disconnect'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
