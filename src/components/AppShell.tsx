import React from 'react';
import {
  ArrowLeft,
  Boxes,
  Home,
  Package,
  User,
  Wallet,
} from 'lucide-react';
import { useAppRouter, type AppRoute } from '../lib/router';

interface AppShellProps {
  children: React.ReactNode;
}

const TAB_ITEMS: { route: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { route: { name: 'dashboard' }, label: 'Dashboard', icon: Home },
  { route: { name: 'orders' }, label: 'Orders', icon: Package },
  { route: { name: 'operations' }, label: 'Operations', icon: Boxes },
  { route: { name: 'wallet' }, label: 'Wallet', icon: Wallet },
  { route: { name: 'account' }, label: 'Account', icon: User },
];

const ROUTE_TITLES: Record<AppRoute['name'], string> = {
  dashboard: 'SwiftShip',
  orders: 'Orders',
  operations: 'Operations',
  wallet: 'Wallet',
  account: 'Account',
  'order-detail': 'Order Detail',
  'order-tracking': 'Track Orders',
  'create-shipment': 'New Shipment',
  'courier-assignment': 'Assign Courier',
  'wallet-recharge': 'Recharge Wallet',
  'pending-payouts': 'Pending Payouts',
  'pending-payouts-grouped': '7-Day Payouts',
  'payout-detail': 'Payout Detail',
  'label-pickup': 'Label & Pickup',
  'weight-discrepancy': 'Weight Disputes',
  invoice: 'GST Invoice',
  'clubbed-print': 'Clubbed Print',
  'bulk-assign': 'Bulk Assign',
  'manage-couriers': 'Manage Couriers',
  'account-details': 'Profile Details',
  'account-bank': 'Bank Details',
  'account-password': 'Change Password',
  warehouses: 'Warehouses',
  channels: 'Channels & Storefronts',
  'bulk-upload': 'Bulk Order Upload',
  'label-preferences': 'Label Preferences',
  serviceability: 'Serviceability & EDD',
  debug: 'API Health',
};

const ROOT_TABS = new Set<AppRoute['name']>(['dashboard', 'orders', 'operations', 'wallet', 'account']);

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { route, canGoBack, goBack, replace } = useAppRouter();
  const isRootTab = ROOT_TABS.has(route.name);

  return (
    <div className="min-h-screen bg-[#F5F6FA] flex flex-col lg:flex-row overflow-x-hidden">
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#E5E7EB] print:hidden">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-[#E5E7EB]">
          <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center overflow-hidden shadow-sm border border-slate-100">
            <img src="/assets/aistudio/image_0c242d43.png" alt="SwiftShip" className="w-full h-full object-cover" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-[#111827]">
            SwiftShip
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {TAB_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route.name === item.route.name;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => replace(item.route)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition ${
                  active
                    ? 'bg-[#3B82F6]/10 text-[#3B82F6]'
                    : 'text-[#6B7280] hover:bg-[#F5F6FA] hover:text-[#111827]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="flex-1 min-w-0 lg:pl-64 print:pl-0 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 h-[52px] pt-safe bg-white/95 backdrop-blur-md border-b border-[#E5E7EB] px-4 flex items-center justify-between gap-2 lg:hidden print:hidden">
          <div className="w-11 shrink-0 flex items-center">
            {!isRootTab && canGoBack ? (
              <button
                type="button"
                onClick={goBack}
                aria-label="Go back"
                className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center text-[#111827]"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center overflow-hidden shadow-sm border border-slate-100">
                <img src="/assets/aistudio/image_0c242d43.png" alt="SwiftShip" className="w-full h-full object-cover" />
              </div>
            )}
          </div>

          <span className="font-display text-base font-bold text-[#111827] truncate text-center flex-1 min-w-0">
            {ROUTE_TITLES[route.name]}
          </span>

          <div className="w-11 shrink-0 flex items-center justify-end" />
        </header>

        <main className="flex-1 w-full min-w-0 max-w-6xl mx-auto px-4 py-5 sm:px-6 lg:px-8 pb-24 lg:pb-10 print:p-0">
          {!isRootTab && canGoBack && (
            <button
              type="button"
              onClick={goBack}
              className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#111827] mb-4 print:hidden"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          )}
          {children}
        </main>

        <nav
          aria-label="Mobile bottom navigation"
          className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] pb-safe print:hidden"
        >
          <div className="grid grid-cols-5 h-16">
            {TAB_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = route.name === item.route.name;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => replace(item.route)}
                  className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition ${
                    active ? 'text-[#3B82F6]' : 'text-[#6B7280]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
