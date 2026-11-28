import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth-store';
import { mapPayout, mapPayoutDetail } from '../../lib/mappers';
import type { Payout, PayoutDetail } from '../../lib/types';

export default function PayoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { role } = useAuth();
  const isAdmin = (role ?? '').toUpperCase().includes('ADMIN');
  const queryClient = useQueryClient();

  const detailQuery = useQuery<PayoutDetail>({
    queryKey: ['payout', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const res = await api.get(`/api/payouts/${id}`);
      return mapPayoutDetail(res.data?.data ?? res.data);
    },
  });

  const pendingQuery = useQuery<Payout[]>({
    queryKey: ['pending-payouts'],
    queryFn: async () => {
      const res = await api.get('/api/payouts/pending');
      const list = Array.isArray(res.data) ? res.data : res.data?.data ?? [];
      return list.map(mapPayout);
    },
  });

  const codQuery = useQuery<Payout[]>({
    queryKey: ['cod-reconciliation-payouts'],
    queryFn: async () => {
      const res = await api.get('/api/orders/cod-reconciliation');
      const list = Array.isArray(res.data) ? res.data : res.data?.data ?? res.data?.content ?? [];
      return list.map((raw: Record<string, unknown>) => ({
        id: Number(raw.id ?? raw.orderId ?? 0) || 0,
        amount: Number(raw.codAmount ?? raw.cod_amount ?? raw.orderValue ?? raw.orderAmount ?? raw.amount ?? 0),
        orderId: String(raw.orderId ?? raw.id ?? ''),
        orderNumber: String(raw.orderNumber ?? raw.order_number ?? ''),
        status: raw.codRemitted ? 'COD_REMITTED' : raw.codCollected ? 'CASH_COLLECTED' : 'PENDING',
        createdAt: String(raw.createdAt ?? raw.date ?? ''),
        payoutDate: String(raw.codRemittedDate ?? raw.createdAt ?? raw.date ?? ''),
      }));
    },
  });

  const confirmCashMutation = useMutation({
    mutationFn: async (targetId: string | number) => {
      const res = await api.post(`/api/payouts/confirm-cash/${targetId}`);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pending-payouts'] });
      void queryClient.invalidateQueries({ queryKey: ['cod-reconciliation'] });
      void queryClient.invalidateQueries({ queryKey: ['cod-reconciliation-payouts'] });
      void queryClient.invalidateQueries({ queryKey: ['payout', id] });
    },
  });

  const releaseMutation = useMutation({
    mutationFn: async (targetId: string | number) => {
      const res = await api.post(`/api/payouts/release/${targetId}`);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pending-payouts'] });
      void queryClient.invalidateQueries({ queryKey: ['cod-reconciliation'] });
      void queryClient.invalidateQueries({ queryKey: ['cod-reconciliation-payouts'] });
      void queryClient.invalidateQueries({ queryKey: ['payout', id] });
    },
  });

  const fallback =
    (pendingQuery.data ?? []).find((item) => String(item.id) === String(id)) ??
    (codQuery.data ?? []).find((item) => String(item.id) === String(id) || String(item.orderId) === String(id));
  const p = detailQuery.data ?? fallback;

  if (detailQuery.isLoading && !fallback) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#3B82F6" />
      </View>
    );
  }

  if (!p) {
    return (
      <View style={styles.container}>
        <Text style={styles.error}>Payout details unavailable.</Text>
      </View>
    );
  }

  const upperStatus = (p.status || '').toUpperCase();
  const isRemitted = ['COD_REMITTED', 'SETTLED', 'PROCESSED', 'PAID'].includes(upperStatus);
  const isCashCollected = isRemitted || upperStatus === 'CASH_COLLECTED';
  const actionTargetId = p.id || p.orderId || id;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{p.id ? `Payout #${p.id}` : `COD ${p.orderNumber || p.orderId}`}</Text>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.muted}>Net Payable</Text>
          <Text style={styles.amount}>₹{p.amount.toFixed(2)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.muted}>Remittance Status</Text>
          <Text style={styles.value}>
            {isRemitted ? 'Settled' : isCashCollected ? 'Cash Collected' : 'Pending with Courier'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.muted}>Order Reference</Text>
          <Text style={styles.value}>{p.orderNumber || p.orderId || '—'}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.muted}>{isRemitted ? 'Remitted Date' : 'Queued Date'}</Text>
          <Text style={styles.value}>{p.payoutDate || '—'}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.muted}>COD REMITTANCE LIFECYCLE</Text>
        <Text style={styles.value}>1. Order Delivered / COD Queued — Done</Text>
        <Text style={styles.value}>
          2. Cash Collected by Courier — {isCashCollected ? 'Confirmed' : 'Pending'}
        </Text>
        <Text style={styles.value}>
          3. Settled via Bank Transfer — {isRemitted ? 'Settled' : 'Scheduled per COD cycle'}
        </Text>
      </View>

      <Text style={styles.notice}>
        All COD payouts are settled via bank transfer (NEFT/IMPS) as per your committed seller settlement date and automatically reflect here once settled.
      </Text>

      {confirmCashMutation.isSuccess || releaseMutation.isSuccess ? (
        <Text style={styles.success}>
          {releaseMutation.isSuccess ? 'COD payout marked as settled.' : 'Courier cash receipt confirmed.'}
        </Text>
      ) : null}

      {isAdmin && !isRemitted ? (
        <>
          {!isCashCollected ? (
            <TouchableOpacity
              style={styles.primaryBtn}
              disabled={confirmCashMutation.isPending}
              onPress={() => confirmCashMutation.mutate(actionTargetId)}
            >
              <Text style={styles.primaryBtnText}>
                {confirmCashMutation.isPending ? 'Confirming Cash...' : 'Confirm Cash Receipt'}
              </Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={styles.primaryBtn}
            disabled={releaseMutation.isPending}
            onPress={() => releaseMutation.mutate(actionTargetId)}
          >
            <Text style={styles.primaryBtnText}>
              {releaseMutation.isPending ? 'Marking Settled...' : 'Mark COD Settled'}
            </Text>
          </TouchableOpacity>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F6FA', padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F5F6FA' },
  content: { gap: 14 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  notice: { fontSize: 12, color: '#6B7280', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', padding: 16, gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { fontSize: 13, color: '#6B7280' },
  value: { fontSize: 13, fontWeight: '600', color: '#111827' },
  amount: { fontSize: 20, fontWeight: '700', color: '#16A34A' },
  error: { fontSize: 14, color: '#DC2626' },
  success: { fontSize: 13, fontWeight: '600', color: '#16A34A' },
  primaryBtn: { height: 48, borderRadius: 12, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
