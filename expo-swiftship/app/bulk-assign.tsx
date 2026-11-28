import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import { mapOrder } from '../lib/mappers';
import type { MerchantCourier, Order } from '../lib/types';
import { loadLocalCouriers } from '../lib/warehouse-store';

function normalizeCourier(raw: unknown): MerchantCourier {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    id: String(r.id ?? r.courierId ?? r.code ?? ''),
    name: String(r.name ?? r.courierName ?? r.partnerName ?? 'Courier'),
    code: String(r.code ?? r.courierCode ?? r.id ?? ''),
    serviceMode: String(r.serviceMode ?? r.mode ?? r.serviceType ?? 'Surface'),
    enabled: Boolean(r.enabled ?? r.active ?? true),
    priority: Number(r.priority ?? 0),
  };
}

export default function BulkAssignScreen() {
  const { tenantId } = useAuth();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [courierCode, setCourierCode] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [fallbackCouriers, setFallbackCouriers] = useState<MerchantCourier[]>([]);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const ordersQuery = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: async () => {
      const res = await api.get('/api/orders');
      const list = Array.isArray(res.data) ? res.data : res.data?.data ?? res.data?.content ?? [];
      return list.map(mapOrder);
    },
  });

  const couriersQuery = useQuery<MerchantCourier[]>({
    queryKey: ['merchant-couriers', tenantId],
    queryFn: async () => {
      const res = await api.get('/api/orders/allocation/settings');
      const data = ((res.data?.data ?? res.data) || {}) as Record<string, unknown>;
      const supported = Array.isArray(data.supportedProviders) ? data.supportedProviders : [];
      const allowed = Array.isArray(data.allowedProviders)
        ? data.allowedProviders.map((x) => String(x).toUpperCase())
        : [];
      const allowedSet = new Set(allowed.filter(Boolean));
      return supported
        .map((item, idx) => {
          const code = typeof item === 'string' ? item : String((item as Record<string, unknown>)?.code ?? '');
          if (!code) return null;
          return {
            id: code,
            name: code.toLowerCase().split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
            code,
            serviceMode: 'Surface / Air',
            enabled: allowedSet.size === 0 ? true : allowedSet.has(code.toUpperCase()),
            priority: idx + 1,
          };
        })
        .filter((x): x is MerchantCourier => Boolean(x));
    },
  });

  const discoveredPartners = useMemo(
    () =>
      (ordersQuery.data ?? [])
        .map((o) => o.courierPartner)
        .filter((name) => Boolean(name && name.toLowerCase() !== 'unassigned')),
    [ordersQuery.data]
  );

  useEffect(() => {
    void loadLocalCouriers(tenantId || 'default', discoveredPartners).then(setFallbackCouriers);
  }, [tenantId, discoveredPartners]);

  const availableCouriers = useMemo(() => {
    const liveEnabled = (couriersQuery.data ?? []).filter((c) => c.enabled);
    if (liveEnabled.length > 0) return liveEnabled;
    return fallbackCouriers.filter((c) => c.enabled);
  }, [couriersQuery.data, fallbackCouriers]);

  const pendingOrders = useMemo(
    () =>
      (ordersQuery.data ?? []).filter(
        (o) => !['DELIVERED', 'CANCELLED', 'RTO_DELIVERED'].includes(o.status) && !o.awbNumber
      ),
    [ordersQuery.data]
  );

  const bulkAssign = useMutation({
    mutationFn: async (payload: { orderIds: string[]; courierCode: string }) => {
      const res = await api.post('/api/orders/bulk-assign-courier', payload);
      return res.data;
    },
    onSuccess: () => {
      setFeedback({ ok: true, msg: 'Bulk courier assignment submitted.' });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: () => {
      setFeedback({ ok: false, msg: 'Bulk assignment request could not be completed.' });
    },
  });

  const resolvedCode = customCode.trim() || courierCode;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>Bulk Courier Assignment</Text>
        <TouchableOpacity
          style={[styles.primaryBtn, (selected.length === 0 || !resolvedCode) && styles.disabledBtn]}
          disabled={selected.length === 0 || !resolvedCode || bulkAssign.isPending}
          onPress={() => {
            setFeedback(null);
            bulkAssign.mutate({ orderIds: selected, courierCode: resolvedCode });
          }}
        >
          <Text style={styles.primaryBtnText}>Assign ({selected.length})</Text>
        </TouchableOpacity>
      </View>

      {couriersQuery.isError ? (
        <Text style={styles.notice}>
          Live courier catalog unavailable — using your saved courier partners and order history.
        </Text>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionLabel}>SELECT COURIER PARTNER</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {availableCouriers.map((c) => {
            const code = c.code || c.id;
            const active = courierCode === code && !customCode;
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => {
                  setCustomCode('');
                  setCourierCode(code);
                }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {c.name} ({c.serviceMode})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <TextInput
          style={styles.input}
          placeholder="Or enter custom courier code..."
          value={customCode}
          onChangeText={setCustomCode}
          autoCapitalize="characters"
        />
      </View>

      {feedback ? (
        <Text style={feedback.ok ? styles.success : styles.error}>{feedback.msg}</Text>
      ) : null}

      <View style={styles.listCard}>
        {pendingOrders.length === 0 ? (
          <Text style={styles.empty}>No unassigned active orders found.</Text>
        ) : (
          pendingOrders.map((order) => {
            const checked = selected.includes(order.id);
            return (
              <TouchableOpacity
                key={order.id}
                style={styles.row}
                onPress={() =>
                  setSelected((prev) =>
                    prev.includes(order.id) ? prev.filter((x) => x !== order.id) : [...prev, order.id]
                  )
                }
              >
                <View>
                  <Text style={styles.orderNo}>{order.orderNumber}</Text>
                  <Text style={styles.muted}>
                    {order.receiverName} · {order.receiverCity} · {order.weight}kg
                  </Text>
                </View>
                <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                  {checked ? <Text style={styles.checkmark}>✓</Text> : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F6FA' },
  content: { padding: 16, gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: '#111827' },
  primaryBtn: { backgroundColor: '#3B82F6', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  disabledBtn: { opacity: 0.5 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  notice: { fontSize: 12, color: '#6B7280', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', padding: 14, gap: 10 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#6B7280', letterSpacing: 0.6 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#F5F6FA' },
  chipActive: { backgroundColor: '#3B82F6', borderColor: '#3B82F6' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#111827' },
  chipTextActive: { color: '#FFFFFF' },
  input: { height: 42, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#F5F6FA', paddingHorizontal: 12, fontSize: 14 },
  success: { fontSize: 12, fontWeight: '600', color: '#16A34A' },
  error: { fontSize: 12, fontWeight: '600', color: '#DC2626' },
  listCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', overflow: 'hidden' },
  empty: { padding: 24, textAlign: 'center', fontSize: 13, color: '#6B7280' },
  row: { padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  orderNo: { fontSize: 14, fontWeight: '700', color: '#111827' },
  muted: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: '#3B82F6', borderColor: '#3B82F6' },
  checkmark: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
