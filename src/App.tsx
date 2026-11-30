import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useOfflineOrderSync } from './hooks/useOfflineOrderSync';
import { useAuth } from './lib/auth-store';
import { RouterProvider, useAppRouter } from './lib/router';
import {
  AccountBankScreen,
  AccountDetailsScreen,
  AccountPasswordScreen,
  DebugHealthScreen,
  WarehousesScreen,
} from './screens/AccountAndDebugScreens';
import { LoginScreen } from './screens/LoginScreen';
import { ChannelsScreen } from './screens/ChannelsScreen';
import { BulkUploadScreen } from './screens/BulkUploadScreen';
import { ServiceabilityScreen } from './screens/ServiceabilityScreen';
import {
  BulkAssignScreen,
  ClubbedPrintScreen,
  LabelPreferencesScreen,
  ManageCouriersScreen,
  OrderTrackingScreen,
  PayoutDetailScreen,
  PendingPayoutsGroupedScreen,
  PendingPayoutsScreen,
  WalletRechargeScreen,
  WeightDiscrepancyScreen,
} from './screens/OperationsScreens';
import {
  CourierAssignmentScreen,
  CreateShipmentScreen,
  InvoiceScreen,
  LabelPickupScreen,
  OrderDetailScreen,
} from './screens/OrderFlowScreens';
import {
  AccountScreen,
  DashboardScreen,
  OperationsScreen,
  OrdersScreen,
  WalletScreen,
} from './screens/TabsScreens';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

const AuthenticatedNavigator: React.FC = () => {
  const { route } = useAppRouter();
  const { role } = useAuth();
  const isAdmin = (role ?? '').toUpperCase().includes('ADMIN');
  useOfflineOrderSync();

  const renderScreen = () => {
    switch (route.name) {
      case 'dashboard':
        return <DashboardScreen />;
      case 'orders':
        return <OrdersScreen initialFilter={route.filter} />;
      case 'operations':
        return <OperationsScreen />;
      case 'wallet':
        return <WalletScreen />;
      case 'account':
        return <AccountScreen />;
      case 'order-detail':
        return <OrderDetailScreen id={route.id} />;
      case 'order-tracking':
        return <OrderTrackingScreen initialOrderId={route.orderId} />;
      case 'create-shipment':
        return <CreateShipmentScreen initialDraftId={route.draftId} />;
      case 'courier-assignment':
        return <CourierAssignmentScreen initialOrderId={route.orderId} />;
      case 'wallet-recharge':
        return <WalletRechargeScreen />;
      case 'pending-payouts':
        return <PendingPayoutsScreen />;
      case 'pending-payouts-grouped':
        return <PendingPayoutsGroupedScreen />;
      case 'payout-detail':
        return <PayoutDetailScreen id={route.id} />;
      case 'label-pickup':
        return <LabelPickupScreen initialOrderId={route.orderId} />;
      case 'weight-discrepancy':
        return <WeightDiscrepancyScreen />;
      case 'invoice':
        return <InvoiceScreen id={route.id} />;
      case 'clubbed-print':
        return <ClubbedPrintScreen />;
      case 'bulk-assign':
        return <BulkAssignScreen />;
      case 'manage-couriers':
        return <ManageCouriersScreen />;
      case 'account-details':
        return <AccountDetailsScreen />;
      case 'account-bank':
        return <AccountBankScreen />;
      case 'account-password':
        return <AccountPasswordScreen />;
      case 'warehouses':
        return <WarehousesScreen />;
      case 'channels':
        return <ChannelsScreen />;
      case 'bulk-upload':
        return <BulkUploadScreen />;
      case 'label-preferences':
        return <LabelPreferencesScreen />;
      case 'serviceability':
        return <ServiceabilityScreen />;
      case 'debug':
        return isAdmin ? <DebugHealthScreen /> : <DashboardScreen />;
      default:
        return <DashboardScreen />;
    }
  };

  return <AppShell>{renderScreen()}</AppShell>;
};

const RootContainer: React.FC = () => {
  const { token, hydrated, hydrate } = useAuth();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center text-sm text-[#6B7280]">
        Loading SwiftshipMobile...
      </div>
    );
  }

  if (!token) {
    return <LoginScreen />;
  }

  return (
    <RouterProvider>
      <AuthenticatedNavigator />
    </RouterProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <RootContainer />
        <OfflineIndicator />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
