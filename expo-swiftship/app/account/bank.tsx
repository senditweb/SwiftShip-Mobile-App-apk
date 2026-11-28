import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth-store';
import { mapBankDetails } from '../../lib/mappers';
import { loadLocalBank, saveLocalBank } from '../../lib/warehouse-store';

export default function AccountBankScreen() {
  const { userId, name } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const bankQuery = useQuery({
    queryKey: ['bank-details', userId],
    queryFn: async () => {
      const res = await api.get('/api/profile/me');
      const data = res.data?.data ?? res.data ?? {};
      return mapBankDetails(data.bankDetails ?? data.merchant ?? data);
    },
  });

  const [form, setForm] = useState({
    accountHolderName: name || '',
    accountNumber: '',
    ifscCode: '',
    bankName: '',
    branchName: '',
    accountType: 'Current',
  });

  useEffect(() => {
    void loadLocalBank(userId).then((local) => {
      if (local) {
        setForm((prev) => ({ ...prev, ...local }));
      }
    });
  }, [userId]);

  const data = bankQuery.data ?? {
    ...form,
    verified: Boolean(form.accountNumber && form.ifscCode),
  };

  const handleSave = async () => {
    await saveLocalBank(userId, form);
    setEditing(false);
    setSaved(true);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>Bank Details</Text>
        {!bankQuery.data ? (
          <TouchableOpacity onPress={() => setEditing((p) => !p)}>
            <Text style={styles.link}>{editing ? 'Cancel' : form.accountNumber ? 'Edit' : 'Add'}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {bankQuery.isError ? (
        <Text style={styles.notice}>
          Server bank details endpoint unavailable — save your COD settlement account locally below.
        </Text>
      ) : null}

      {saved ? <Text style={styles.success}>Bank details saved on device.</Text> : null}

      <View style={styles.card}>
        {editing ? (
          <>
            <TextInput style={styles.input} placeholder="Account Holder Name" value={form.accountHolderName} onChangeText={(v) => setForm({ ...form, accountHolderName: v })} />
            <TextInput style={styles.input} placeholder="Account Number" keyboardType="numeric" value={form.accountNumber} onChangeText={(v) => setForm({ ...form, accountNumber: v })} />
            <TextInput style={styles.input} placeholder="IFSC Code" autoCapitalize="characters" value={form.ifscCode} onChangeText={(v) => setForm({ ...form, ifscCode: v.toUpperCase() })} />
            <TextInput style={styles.input} placeholder="Bank Name" value={form.bankName} onChangeText={(v) => setForm({ ...form, bankName: v })} />
            <TextInput style={styles.input} placeholder="Branch" value={form.branchName} onChangeText={(v) => setForm({ ...form, branchName: v })} />
            <TouchableOpacity style={styles.primaryBtn} onPress={() => void handleSave()}>
              <Text style={styles.primaryBtnText}>Save Bank Details</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Row label="Account Holder" value={data.accountHolderName || '—'} />
            <Row label="Account Number" value={data.accountNumber || 'Not Configured'} />
            <Row label="IFSC" value={data.ifscCode || '—'} />
            <Row label="Bank" value={data.bankName || '—'} />
            <Row label="Branch" value={data.branchName || '—'} />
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
