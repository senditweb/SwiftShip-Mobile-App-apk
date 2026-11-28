import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth-store';
import { mapMerchantProfile } from '../../lib/mappers';
import { loadLocalProfile, saveLocalProfile } from '../../lib/warehouse-store';

export default function AccountDetailsScreen() {
  const { userId, tenantId, name, companyName } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['merchant-profile', userId],
    queryFn: async () => {
      const res = await api.get('/api/profile/me');
      const data = res.data?.data ?? res.data ?? {};
      const merged = { ...data, ...(data.merchant ?? {}) };
      return mapMerchantProfile(merged);
    },
  });

  const [form, setForm] = useState({
    companyName: companyName || '',
    name: name || '',
    email: '',
    phone: '',
    gstNumber: '',
    panNumber: '',
    address: '',
  });

  useEffect(() => {
    void loadLocalProfile(userId).then((local) => {
      if (local) {
        setForm((prev) => ({ ...prev, ...local }));
      }
    });
  }, [userId]);

  const data = profileQuery.data ?? {
    userId,
    tenantId,
    ...form,
    city: '',
    state: '',
    pincode: '',
  };

  const handleSave = async () => {
    await saveLocalProfile(userId, form);
    setEditing(false);
    setSaved(true);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>Merchant Profile</Text>
        {!profileQuery.data ? (
          <TouchableOpacity onPress={() => setEditing((p) => !p)}>
            <Text style={styles.link}>{editing ? 'Cancel' : 'Edit'}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {profileQuery.isError ? (
        <Text style={styles.notice}>
          Server profile endpoint unavailable — showing your active session and device-saved details.
        </Text>
      ) : null}

      {saved ? <Text style={styles.success}>Profile saved on device.</Text> : null}

      <View style={styles.card}>
        {editing ? (
          <>
            <TextInput style={styles.input} placeholder="Company Name" value={form.companyName} onChangeText={(v) => setForm({ ...form, companyName: v })} />
            <TextInput style={styles.input} placeholder="Contact Name" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
            <TextInput style={styles.input} placeholder="Email" value={form.email} onChangeText={(v) => setForm({ ...form, email: v })} />
            <TextInput style={styles.input} placeholder="Phone" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} />
            <TextInput style={styles.input} placeholder="GSTIN" value={form.gstNumber} onChangeText={(v) => setForm({ ...form, gstNumber: v })} />
            <TextInput style={styles.input} placeholder="PAN" value={form.panNumber} onChangeText={(v) => setForm({ ...form, panNumber: v })} />
            <TextInput style={styles.input} placeholder="Address" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} />
            <TouchableOpacity style={styles.primaryBtn} onPress={() => void handleSave()}>
              <Text style={styles.primaryBtnText}>Save Profile</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Row label="Company" value={data.companyName || 'SwiftShip Merchant'} />
            <Row label="Name" value={data.name || '—'} />
            <Row label="Email" value={data.email || 'Not Provided'} />
            <Row label="Phone" value={data.phone || 'Not Provided'} />
            <Row label="GSTIN" value={data.gstNumber || 'Not Provided'} />
            <Row label="PAN" value={data.panNumber || 'Not Provided'} />
            <Row label="Address" value={data.address || 'Not Provided'} />
          </>
        )}
      </View>
    </ScrollView>
  );
}

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.rowBetween}>
    <Text style={styles.muted}>{label}</Text>
    <Text style={styles.value}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F6FA' },
  content: { padding: 16, gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  link: { fontSize: 13, fontWeight: '600', color: '#3B82F6' },
  notice: { fontSize: 12, color: '#6B7280', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  success: { fontSize: 12, fontWeight: '600', color: '#16A34A' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', padding: 16, gap: 8 },
  input: { height: 44, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#F5F6FA', paddingHorizontal: 12, fontSize: 14 },
  muted: { fontSize: 13, color: '#6B7280' },
  value: { fontSize: 13, fontWeight: '600', color: '#111827' },
  primaryBtn: { height: 46, borderRadius: 12, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
