import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import { mapOrder } from '../lib/mappers';
import type { MerchantCourier, Order } from '../lib/types';
import { loadLocalCouriers, saveLocalCouriers } from '../lib/warehouse-store';

function mapAllocationResponse(raw: unknown): {
  couriers: MerchantCourier[];
  autoEnabled: boolean;
  includeCod: boolean;
  maxRatePerOrder: number;
} {
  const r = (raw ?? {}) as Record<string, unknown>;
  const data = ((r.data ?? r) || {}) as Record<string, unknown>;
  const supported = Array.isArray(data.supportedProviders) ? data.supportedProviders : [];
  const allowed = Array.isArray(data.allowedProviders)
    ? data.allowedProviders.map((x) => String(x).toUpperCase())
    : [];
  const allowedSet = new Set(allowed.filter(Boolean));
  const couriers: MerchantCourier[] = supported
    .map((item, idx) => {
      const code = typeof item === 'string' ? item : String((item as Record<string, unknown>)?.code ?? '');
      if (!code) return null;
      return {
        id: code,
        name: code
          .toLowerCase()
          .split('_')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' '),
        code,
        serviceMode: 'Surface / Air',
        enabled: allowedSet.size === 0 ? true : allowedSet.has(code.toUpperCase()),
        priority: idx + 1,
      };
    })
    .filter((x): x is MerchantCourier => Boolean(x));

  return {
    couriers,
    autoEnabled: Boolean(data.autoEnabled),
    includeCod: Boolean(data.includeCod),
    maxRatePerOrder: Number(data.maxRatePerOrder ?? 0),
  };
}

export default function ManageCouriersScreen() {
  const { tenantId } = useAuth();
  const queryClient = useQueryClient();
  const [fallbackCouriers, setFallbackCouriers] = useState<MerchantCourier[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newMode, setNewMode] = useState('Surface');

  const couriersQuery = useQuery<MerchantCourier[]>({
    queryKey: ['merchant-couriers', tenantId],
    queryFn: async () => {
      const res = await api.get('/api/orders/allocation/settings');
      return mapAllocationResponse(res.data).couriers;
    },
  });

  const ordersQuery = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: async () => {
      const res = await api.get('/api/orders');
      const list = Array.isArray(res.data) ? res.data : res.data?.data ?? res.data?.content ?? [];
      return list.map(mapOrder);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ code, enabled }: { code: string; enabled: boolean }) => {
      const currentRes = await api.get('/api/orders/allocation/settings');
      const current = mapAllocationResponse(currentRes.data);
      const nextAllowed = current.couriers
        .map((c) => ((c.code === code ? enabled : c.enabled) ? c.code : null))
        .filter((x): x is string => Boolean(x));
      const res = await api.put('/api/orders/allocation/settings', {
        autoEnabled: current.autoEnabled,
        includeCod: current.includeCod,
        maxRatePerOrder: current.maxRatePerOrder,
        allowedProviders: nextAllowed,
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['merchant-couriers'] });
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

  const isFallbackMode =
    couriersQuery.isError || (!couriersQuery.isLoading && (couriersQuery.data?.length ?? 0) === 0);

  const couriers = isFallbackMode ? fallbackCouriers : (couriersQuery.data ?? []);

  const handleToggle = async (courier: MerchantCourier) => {
    if (!isFallbackMode) {
      toggleMutation.mutate({ code: courier.code || courier.id, enabled: !courier.enabled });
      return;
    }
    const next = fallbackCouriers.map((item) =>
      item.id === courier.id ? { ...item, enabled: !item.enabled } : item
    );
    setFallbackCouriers(next);
    await saveLocalCouriers(tenantId || 'default', next);
  };

  const handleAddCourier = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const code = (newCode.trim() || trimmed).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    const created: MerchantCourier = {
      id: `local-${code}-${Date.now()}`,
      name: trimmed,
      code,
      serviceMode: newMode.trim() || 'Surface',
      enabled: true,
    };
    const next = [created, ...fallbackCouriers.filter((c) => c.code !== code)];
    setFallbackCouriers(next);
    await saveLocalCouriers(tenantId || 'default', next);
    setNewName('');
    setNewCode('');
    setShowAddForm(false);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>Manage Couriers</Text>
        {isFallbackMode ? (
          <TouchableOpacity onPress={() => setShowAddForm((p) => !p)}>
            <Text style={styles.link}>{showAddForm ? 'Close' : '+ Add Courier'}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {couriersQuery.isError ? (
        <Text style={styles.notice}>
          Live courier settings endpoint unavailable — managing your courier preferences locally for bulk dispatch and assignment.
        </Text>
      ) : null}

      {showAddForm && isFallbackMode ? (
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>ADD COURIER PARTNER</Text>
          <TextInput
            style={styles.input}
            placeholder="Partner name (e.g. Amazon Shipping)"
            value={newName}
            onChangeText={setNewName}
          />
          <TextInput
            style={styles.input}
            placeholder="Courier code (optional)"
            value={newCode}
            onChangeText={setNewCode}
            autoCapitalize="characters"
          />
          <TextInput
            style={styles.input}
            placeholder="Service mode (Surface / Air / Express)"
            value={newMode}
            onChangeText={setNewMode}
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={() => void handleAddCourier()}>
            <Text style={styles.primaryBtnText}>Save Courier Partner</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.listCard}>
        {couriers.map((courier) => (
          <View key={courier.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{courier.name}</Text>
              <Text style={styles.muted}>
                {courier.serviceMode} · Code {courier.code || courier.id}
              </Text>
            </View>
            <Switch
              value={courier.enabled}
              onValueChange={() => void handleToggle(courier)}
              trackColor={{ false: '#D1D5DB', true: '#16A34A' }}
            />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F6FA' },
  content: { padding: 16, gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  link: { fontSize: 13, fontWeight: '600', color: '#3B82F6' },
  notice: { fontSize: 12, color: '#6B7280', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', padding: 14, gap: 8 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#6B7280', letterSpacing: 0.6 },
  input: { height: 42, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#F5F6FA', paddingHorizontal: 12, fontSize: 14 },
  primaryBtn: { height: 44, borderRadius: 10, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  listCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', overflow: 'hidden' },
  row: { padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  name: { fontSize: 14, fontWeight: '700', color: '#111827' },
  muted: { fontSize: 12, color: '#6B7280', marginTop: 2 },
});
