import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { CodReconciliationItem } from '../lib/types';

function mapCodItem(raw: unknown): CodReconciliationItem {
  const r = (raw ?? {}) as Record<string, unknown>;
  const id = String(r.id ?? r.orderId ?? r.order_id ?? '');
  const codRemitted = Boolean(r.codRemitted ?? r.cod_remitted ?? false);
  const codCollected = Boolean(r.codCollected ?? r.cod_collected ?? false);
  return {
    id,
    orderId: String(r.orderId ?? r.order_id ?? id),
    orderNumber: String(r.orderNumber ?? r.order_number ?? (id ? `ORD-${id}` : 'ORD')),
    awbNumber: String(r.awbNumber ?? r.awb_number ?? r.awb ?? ''),
    amount: Number(r.codAmount ?? r.cod_amount ?? r.orderValue ?? r.order_value ?? r.orderAmount ?? r.amount ?? 0),
    status: codRemitted ? 'COD_REMITTED' : codCollected ? 'CASH_COLLECTED' : 'PENDING',
    orderStatus: String(r.status ?? r.orderStatus ?? 'PENDING').toUpperCase(),
    courierPartner: String(r.courierPartner ?? r.courierName ?? ''),
    merchantId: String(r.merchantId ?? r.merchant_id ?? r.tenantId ?? ''),
    deliveryDate: String(r.date ?? r.createdAt ?? r.created_at ?? new Date().toISOString()),
  };
}

type CodTab = 'ALL' | 'PENDING' | 'CASH_COLLECTED' | 'PROCESSED';

export default function PendingPayoutsScreen() {
  const [tab, setTab] = useState<CodTab>('PENDING');
  const [search, setSearch] = useState('');

  const codQuery = useQuery<CodReconciliationItem[]>({
    queryKey: ['cod-reconciliation'],
    queryFn: async () => {
      try {
        const res = await api.get('/api/orders/cod-reconciliation');
        const list = Array.isArray(res.data) ? res.data : res.data?.data ?? res.data?.content ?? [];
        return list.map(mapCodItem);
      } catch (e) {
        const res = await api.get('/api/orders');
        const list = Array.isArray(res.data) ? res.data : res.data?.data ?? res.data?.content ?? [];
        return list
          .filter((r: Record<string, unknown>) => {
            const mode = String(r.paymentMethod ?? r.payment_method ?? '').toUpperCase();
            return mode === 'COD' || mode === 'CASH_ON_DELIVERY';
          })
          .map(mapCodItem);
      }
    },
  });

  const items = codQuery.data ?? [];
  const totalQueue = items.filter((i) => i.status !== 'COD_REMITTED').reduce((s, i) => s + i.amount, 0);
  const cashCollected = items.filter((i) => i.status === 'CASH_COLLECTED').length;
  const settled = items.filter((i) => i.status === 'COD_REMITTED').length;

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (tab === 'PENDING' && item.status !== 'PENDING') return false;
      if (tab === 'CASH_COLLECTED' && item.status !== 'CASH_COLLECTED') return false;
      if (tab === 'PROCESSED' && item.status !== 'COD_REMITTED') return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return item.orderNumber.toLowerCase().includes(q) || item.awbNumber.toLowerCase().includes(q);
    });
  }, [items, tab, search]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>COD Reconciliation</Text>

      <View style={styles.metricsGrid}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>TOTAL COD QUEUE</Text>
          <Text style={styles.metricValue}>₹{totalQueue.toFixed(2)}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>REMITTANCE COUNT</Text>
          <Text style={styles.metricValue}>{items.length}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>CASH COLLECTED</Text>
          <Text style={styles.metricValue}>{cashCollected}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>SETTLED</Text>
          <Text style={[styles.metricValue, { color: '#16A34A' }]}>{settled}</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {(['ALL', 'PENDING', 'CASH_COLLECTED', 'PROCESSED'] as CodTab[]).map((key) => (
          <TouchableOpacity
            key={key}
            style={[styles.tabBtn, tab === key && styles.tabActive]}
            onPress={() => setTab(key)}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>
              {key.replace('_', ' ')}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <TextInput
        style={styles.input}
        placeholder="Search Order ID or AWB..."
        value={search}
        onChangeText={setSearch}
      />

      <View style={styles.listCard}>
        {filtered.map((item) => (
          <TouchableOpacity
            key={item.id || item.orderNumber}
            style={styles.row}
            onPress={() => router.push({ pathname: '/payout/[id]', params: { id: item.id || item.orderId } })}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.orderNo}>{item.orderNumber}</Text>
              <Text style={styles.muted}>
                {item.awbNumber ? `AWB ${item.awbNumber}` : 'No AWB yet'} · {item.status}
              </Text>
            </View>
            <Text style={styles.amount}>₹{item.amount.toFixed(2)}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F6FA' },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricCard: { width: '48%', backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB', padding: 12 },
  metricLabel: { fontSize: 10, fontWeight: '700', color: '#6B7280' },
  metricValue: { fontSize: 18, fontWeight: '700', color: '#111827', marginTop: 4 },
  tabRow: { gap: 8 },
  tabBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB' },
  tabActive: { backgroundColor: '#3B82F6', borderColor: '#3B82F6' },
  tabText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#FFFFFF' },
  input: { height: 42, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#FFFFFF', paddingHorizontal: 12, fontSize: 14 },
  listCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', overflow: 'hidden' },
  row: { padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  orderNo: { fontSize: 14, fontWeight: '700', color: '#111827' },
  muted: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  amount: { fontSize: 14, fontWeight: '700', color: '#16A34A' },
});
