import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { OrderFilter } from './types';

export type AppRoute =
  | { name: 'dashboard' }
  | { name: 'orders'; filter?: OrderFilter }
  | { name: 'operations' }
  | { name: 'wallet' }
  | { name: 'account' }
  | { name: 'order-detail'; id: string }
  | { name: 'order-tracking'; orderId?: string }
  | { name: 'create-shipment'; draftId?: string }
  | { name: 'courier-assignment'; orderId?: string }
  | { name: 'wallet-recharge' }
  | { name: 'pending-payouts' }
  | { name: 'pending-payouts-grouped' }
  | { name: 'payout-detail'; id: string }
  | { name: 'label-pickup'; orderId?: string }
  | { name: 'weight-discrepancy' }
  | { name: 'invoice'; id: string }
  | { name: 'clubbed-print' }
  | { name: 'bulk-assign' }
  | { name: 'manage-couriers' }
  | { name: 'account-details' }
  | { name: 'account-bank' }
  | { name: 'account-password' }
  | { name: 'warehouses' }
  | { name: 'channels' }
  | { name: 'bulk-upload' }
  | { name: 'label-preferences' }
  | { name: 'serviceability' }
  | { name: 'debug' };

interface RouterContextValue {
  route: AppRoute;
  canGoBack: boolean;
  navigate: (next: AppRoute) => void;
  replace: (next: AppRoute) => void;
  goBack: () => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [stack, setStack] = useState<AppRoute[]>([{ name: 'dashboard' }]);

  const navigate = useCallback((next: AppRoute) => {
    setStack((prev) => {
      const current = prev[prev.length - 1];
      if (JSON.stringify(current) === JSON.stringify(next)) {
        return prev;
      }
      return [...prev, next];
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const replace = useCallback((next: AppRoute) => {
    setStack([next]);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const goBack = useCallback(() => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const value = useMemo<RouterContextValue>(
    () => ({
      route: stack[stack.length - 1],
      canGoBack: stack.length > 1,
      navigate,
      replace,
      goBack,
    }),
    [stack, navigate, replace, goBack]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
};

export function useAppRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useAppRouter must be used inside RouterProvider');
  }
  return ctx;
}
