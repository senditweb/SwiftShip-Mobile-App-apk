import React, { useMemo, useState } from 'react';
import axios from 'axios';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Globe,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  useBankDetails,
  useCreatePickupLocationMutation,
  useMerchantProfile,
  usePickupLocations,
  useResetPasswordMutation,
  useSendPickupOtpMutation,
  useSetDefaultPickupLocationMutation,
  useUpdateMerchantProfileMutation,
} from '../hooks/useOrders';
import { API_BASE_URL, api, getApiErrorMessage, isCapacitorNative } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import {
  loadLocalBank,
  loadLocalProfile,
  mergeWarehouses,
  saveLocalBank,
  saveLocalProfile,
  useWarehouses,
} from '../lib/warehouse-store';

export const AccountDetailsScreen: React.FC = () => {
  const { userId, tenantId, name, companyName } = useAuth();
  const query = useMerchantProfile(userId);
  const updateProfileMutation = useUpdateMerchantProfileMutation();
  const localSaved = loadLocalProfile(userId);

  const [editing, setEditing] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const display = {
    userId: query.data?.userId || userId,
    tenantId: query.data?.tenantId || tenantId,
    name: query.data?.name || localSaved?.name || name || '',
    email: query.data?.email || localSaved?.email || '',
    phone: query.data?.phone || localSaved?.phone || '',
    companyName: query.data?.companyName || localSaved?.companyName || companyName || '',
    gstNumber: query.data?.gstNumber || localSaved?.gstNumber || '',
    panNumber: query.data?.panNumber || localSaved?.panNumber || '',
    address: query.data?.address || localSaved?.address || '',
    city: query.data?.city || localSaved?.city || '',
    state: query.data?.state || localSaved?.state || '',
    pincode: query.data?.pincode || localSaved?.pincode || '',
  };

  const [form, setForm] = useState(display);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    saveLocalProfile(userId, form);
    setSavedMsg(null);
    try {
      await updateProfileMutation.mutateAsync(form);
      setSavedMsg('Merchant profile updated on SwiftShip.');
    } catch {
      setSavedMsg('Merchant profile saved on this device.');
    }
    setEditing(false);
  };

  return (
    <div className="space-y-4 max-w-xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
          Merchant Profile
        </h1>
        {!query.isLoading && (
          <button
            type="button"
            onClick={() => {
              setForm(display);
              setEditing((prev) => !prev);
              setSavedMsg(null);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#3B82F6]"
          >
            {editing ? 'Cancel' : 'Edit Details'}
          </button>
        )}
      </div>

      {query.isError && (
        <div className="rounded-xl bg-white border border-[#E5E7EB] px-4 py-3 text-xs text-[#6B7280]">
          Could not refresh server profile ({getApiErrorMessage(query.error)}) — showing your active session details.
        </div>
      )}

      {savedMsg && (
        <div className="rounded-xl bg-[#16A34A]/10 px-4 py-3 text-xs font-semibold text-[#16A34A] flex items-center gap-2">
          <Check className="w-4 h-4" />
          {savedMsg}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5">
        {query.isLoading ? (
          <p className="text-sm text-[#6B7280]">Loading profile...</p>
        ) : editing ? (
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Company Name</label>
                <input
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Contact Name</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Phone</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">GSTIN</label>
                <input
                  value={form.gstNumber}
                  onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">PAN</label>
                <input
                  value={form.panNumber}
                  onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1">Registered Address</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="City"
                className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
              />
              <input
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                placeholder="State"
                className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
              />
              <input
                value={form.pincode}
                onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                placeholder="Pincode"
                className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-[#3B82F6] text-white text-sm font-semibold hover:bg-[#2563EB]"
            >
              Save Profile
            </button>
          </form>
        ) : (
          <dl className="divide-y divide-[#E5E7EB] text-sm">
            {[
              ['Company Name', display.companyName || 'SwiftShip Merchant'],
              ['Contact Name', display.name || '—'],
              ['User / Tenant ID', `${userId || '—'} / ${tenantId || '—'}`],
              ['Email', display.email || 'Not Provided'],
              ['Phone', display.phone || 'Not Provided'],
              ['GST Number', display.gstNumber || 'Not Provided'],
              ['PAN Number', display.panNumber || 'Not Provided'],
              [
                'Address',
                [display.address, display.city, display.state, display.pincode].filter(Boolean).join(', ') || 'Not Provided',
              ],
            ].map(([label, value]) => (
              <div key={label} className="py-3 flex justify-between gap-4">
                <dt className="text-[#6B7280] text-xs shrink-0">{label}</dt>
                <dd className="text-[#111827] font-medium text-right break-words min-w-0">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
};

export const AccountBankScreen: React.FC = () => {
  const { userId, name } = useAuth();
  const query = useBankDetails(userId);
  const localSaved = loadLocalBank(userId);

  const [editing, setEditing] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const serverHasBank = Boolean(query.data?.accountNumber && query.data?.ifscCode);

  const bank = {
    accountHolderName:
      (serverHasBank ? query.data?.accountHolderName : '') ||
      localSaved?.accountHolderName ||
      query.data?.accountHolderName ||
      name ||
      '',
    accountNumber: (serverHasBank ? query.data?.accountNumber : '') || localSaved?.accountNumber || '',
    ifscCode: (serverHasBank ? query.data?.ifscCode : '') || localSaved?.ifscCode || '',
    bankName: (serverHasBank ? query.data?.bankName : '') || localSaved?.bankName || '',
    branchName: (serverHasBank ? query.data?.branchName : '') || localSaved?.branchName || '',
    accountType: (serverHasBank ? query.data?.accountType : '') || localSaved?.accountType || 'Current',
    verified: Boolean(
      (serverHasBank && query.data?.verified) ||
      (localSaved?.accountNumber && localSaved?.ifscCode)
    ),
  };

  const [form, setForm] = useState(bank);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveLocalBank(userId, { ...form, verified: Boolean(form.accountNumber && form.ifscCode) });
    setEditing(false);
    setSavedNotice(true);
  };

  return (
    <div className="space-y-4 max-w-xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
          Bank Details
        </h1>
        {!query.isLoading && !serverHasBank && (
          <button
            type="button"
            onClick={() => {
              setForm(bank);
              setEditing((prev) => !prev);
              setSavedNotice(false);
            }}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#3B82F6]"
          >
            {editing ? 'Cancel' : bank.accountNumber ? 'Edit Bank' : 'Add Bank Details'}
          </button>
        )}
      </div>

      {!serverHasBank && !query.isLoading && (
        <div className="rounded-xl bg-white border border-[#E5E7EB] px-4 py-3 text-xs text-[#6B7280]">
          COD remittances are credited via bank transfer as per your seller settlement schedule. Save your settlement bank reference below for quick records.
        </div>
      )}

      {savedNotice && (
        <div className="rounded-xl bg-[#16A34A]/10 px-4 py-3 text-xs font-semibold text-[#16A34A] flex items-center gap-2">
          <Check className="w-4 h-4" />
          Bank account details saved on this device.
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5">
        {query.isLoading ? (
          <p className="text-sm text-[#6B7280]">Loading bank details...</p>
        ) : editing ? (
          <form onSubmit={handleSave} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1">Account Holder Name</label>
              <input
                required
                value={form.accountHolderName}
                onChange={(e) => setForm({ ...form, accountHolderName: e.target.value })}
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Account Number</label>
                <input
                  required
                  value={form.accountNumber}
                  onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">IFSC Code</label>
                <input
                  required
                  value={form.ifscCode}
                  onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Bank Name</label>
                <input
                  required
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1">Branch</label>
                <input
                  value={form.branchName}
                  onChange={(e) => setForm({ ...form, branchName: e.target.value })}
                  className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1">Account Type</label>
              <select
                value={form.accountType}
                onChange={(e) => setForm({ ...form, accountType: e.target.value })}
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
              >
                <option value="Current">Current</option>
                <option value="Savings">Savings</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-[#3B82F6] text-white text-sm font-semibold hover:bg-[#2563EB]"
            >
              Save Bank Details
            </button>
          </form>
        ) : (
          <dl className="divide-y divide-[#E5E7EB] text-sm">
            {[
              ['Account Holder', bank.accountHolderName || '—'],
              ['Account Number', bank.accountNumber || 'Not Configured'],
              ['IFSC Code', bank.ifscCode || '—'],
              ['Bank Name', bank.bankName || '—'],
              ['Branch', bank.branchName || '—'],
              ['Account Type', bank.accountType || 'Current'],
              ['Status', bank.accountNumber ? (bank.verified ? 'Saved on Device' : 'Pending Verification') : 'Not Added'],
            ].map(([label, value]) => (
              <div key={label} className="py-3 flex justify-between gap-4">
                <dt className="text-[#6B7280] text-xs shrink-0">{label}</dt>
                <dd className="text-[#111827] font-medium font-mono text-right break-words min-w-0">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
};

export const WarehousesScreen: React.FC = () => {
  const { tenantId } = useAuth();
  const pickupQuery = usePickupLocations();
  const sendOtpMutation = useSendPickupOtpMutation();
  const createLocationMutation = useCreatePickupLocationMutation();
  const setDefaultServerMutation = useSetDefaultPickupLocationMutation();
  const { warehouses: localWarehouses, addWarehouse, removeWarehouse, setDefaultWarehouse } = useWarehouses();

  const mergedWarehouses = useMemo(
    () => mergeWarehouses(pickupQuery.data ?? [], localWarehouses),
    [pickupQuery.data, localWarehouses]
  );

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [isDefault, setIsDefault] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleSendOtp = async () => {
    setFeedback(null);
    try {
      const res = await sendOtpMutation.mutateAsync();
      setOtpSentTo(String(res.mobile ?? 'registered mobile'));
    } catch (e) {
      setFeedback({ ok: false, msg: getApiErrorMessage(e) });
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setFeedback(null);

    try {
      const created = await createLocationMutation.mutateAsync({
        tenantId,
        addressName: name.trim(),
        contactName: contactName.trim() || 'Dispatch Desk',
        contactNumber: phone.trim(),
        email: email.trim(),
        addressLine: address.trim(),
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        otp: otp.trim() || undefined,
      });
      if (isDefault && created.id) {
        await setDefaultServerMutation.mutateAsync(created.id).catch(() => {});
      }
      setFeedback({ ok: true, msg: 'Warehouse synced with SwiftShip server.' });
    } catch (err) {
      addWarehouse({
        name: name.trim(),
        contactName: contactName.trim() || 'Dispatch Desk',
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        isDefault,
        source: 'local',
      });
      setFeedback({
        ok: true,
        msg: `Saved locally on this device (Server note: ${getApiErrorMessage(err)}).`,
      });
    }

    setName('');
    setContactName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setCity('');
    setState('');
    setPincode('');
    setOtp('');
    setOtpSentTo(null);
    setIsDefault(false);
    setShowForm(false);
  };

  const handleMakeDefault = async (wh: (typeof mergedWarehouses)[number]) => {
    setFeedback(null);
    if (wh.source === 'server') {
      try {
        await setDefaultServerMutation.mutateAsync(wh.id);
        setFeedback({ ok: true, msg: `${wh.name} set as default pickup address.` });
        return;
      } catch (err) {
        setFeedback({ ok: false, msg: getApiErrorMessage(err) });
        return;
      }
    }
    setDefaultWarehouse(wh.id);
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            Warehouse Locations
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Synced with SwiftShip Pickup Addresses · Available in Create Shipment
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void pickupQuery.refetch()}
            aria-label="Sync warehouses"
            className="h-11 w-11 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] flex items-center justify-center"
          >
            <RefreshCw className={`w-4 h-4 ${pickupQuery.isFetching ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="h-11 px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#2563EB] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Cancel' : 'Add Warehouse'}
          </button>
        </div>
      </div>

      {pickupQuery.isError && (
        <div className="rounded-xl bg-white border border-[#E5E7EB] px-4 py-3 text-xs text-[#6B7280]">
          Could not fetch server pickup addresses ({getApiErrorMessage(pickupQuery.error)}) — showing device warehouses.
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold ${
            feedback.ok ? 'bg-[#16A34A]/10 text-[#16A34A]' : 'bg-[#DC2626]/10 text-[#DC2626]'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {showForm && (
        <form onSubmit={(e) => void handleAdd(e)} className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-3.5">
          <h2 className="font-display text-sm font-bold text-[#111827]">New Pickup Location</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1">Warehouse Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Bengaluru Fulfillment Hub"
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1">Contact Name</label>
              <input
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Warehouse Manager"
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1">Phone</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dispatch@company.com"
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1">Pincode</label>
              <input
                required
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="560038"
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111827] mb-1">Street Address</label>
            <input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Plot 12, Peenya Industrial Area"
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
            />
            <input
              required
              value={state}
              onChange={(e) => setState(e.target.value)}
              placeholder="State"
              className="h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
            />
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder={otpSentTo ? `OTP sent to ${otpSentTo}` : 'Verification OTP (for server sync)'}
              className="flex-1 h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-mono"
            />
            <button
              type="button"
              disabled={sendOtpMutation.isPending}
              onClick={() => void handleSendOtp()}
              className="h-10 px-3.5 rounded-lg border border-[#3B82F6] text-xs font-semibold text-[#3B82F6] bg-white whitespace-nowrap"
            >
              {sendOtpMutation.isPending ? 'Sending...' : 'Send OTP'}
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#111827]">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            Set as default pickup warehouse
          </label>

          <button
            type="submit"
            disabled={createLocationMutation.isPending}
            className="w-full h-12 rounded-xl bg-[#3B82F6] text-white text-sm font-semibold hover:bg-[#2563EB] disabled:opacity-60"
          >
            {createLocationMutation.isPending ? 'Saving...' : 'Save Warehouse'}
          </button>
        </form>
      )}

      <div className="rounded-2xl bg-white border border-[#E5E7EB] divide-y divide-[#E5E7EB] overflow-hidden">
        {pickupQuery.isLoading ? (
          <div className="p-6 text-sm text-[#6B7280]">Loading synced pickup addresses...</div>
        ) : (
          mergedWarehouses.map((wh) => (
            <div key={wh.id} className="p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F5F6FA] flex items-center justify-center text-[#3B82F6] shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#111827]">
                    {wh.name}
                    {wh.isDefault ? (
                      <span className="ml-2 text-xs font-semibold text-[#16A34A]">· Default</span>
                    ) : null}
                    {wh.verificationStatus ? (
                      <span
                        className={`ml-2 text-[11px] font-semibold ${
                          wh.verificationStatus === 'ACTIVE' || wh.verificationStatus === 'VERIFIED'
                            ? 'text-[#16A34A]'
                            : 'text-[#F59E0B]'
                        }`}
                      >
                        · {wh.verificationStatus === 'ACTIVE' ? 'VERIFIED' : wh.verificationStatus}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {[wh.address, wh.city, wh.state, wh.pincode].filter(Boolean).join(', ') || 'Pickup hub ready'}
                  </p>
                  {wh.phone ? (
                    <p className="font-mono text-xs text-[#6B7280] mt-0.5">
                      {wh.contactName} · {wh.phone}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!wh.isDefault && (
                  <button
                    type="button"
                    disabled={setDefaultServerMutation.isPending}
                    onClick={() => void handleMakeDefault(wh)}
                    className="min-h-[40px] px-2.5 rounded-lg text-xs font-semibold text-[#3B82F6] hover:bg-[#F5F6FA]"
                  >
                    Make Default
                  </button>
                )}
                {wh.source !== 'server' && mergedWarehouses.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeWarehouse(wh.id)}
                    aria-label={`Delete ${wh.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const AccountPasswordScreen: React.FC = () => {
  const { userId } = useAuth();
  const resetMutation = useResetPasswordMutation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    if (newPassword.length < 6) {
      setValidationError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setValidationError('New password and confirmation do not match.');
      return;
    }
    if (!userId) return;
    await resetMutation.mutateAsync({ userId, currentPassword, newPassword });
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 max-w-md">
      <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
        Change Password
      </h1>

      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4">
        {validationError && (
          <div className="rounded-xl bg-[#DC2626]/10 px-3.5 py-2.5 text-xs text-[#DC2626]">
            {validationError}
          </div>
        )}
        {resetMutation.isError && (
          <div className="rounded-xl bg-[#DC2626]/10 px-3.5 py-2.5 text-xs text-[#DC2626]">
            {getApiErrorMessage(resetMutation.error)}
          </div>
        )}
        {resetMutation.isSuccess && (
          <div className="rounded-xl bg-[#16A34A]/10 px-3.5 py-2.5 text-xs font-semibold text-[#16A34A] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            Password updated successfully.
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#111827] mb-1">Current Password</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827] mb-1">New Password</label>
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827] mb-1">Confirm New Password</label>
          <input
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={resetMutation.isPending}
          className="w-full h-12 rounded-xl bg-[#3B82F6] text-white text-sm font-semibold hover:bg-[#2563EB] disabled:opacity-60"
        >
          {resetMutation.isPending ? 'Updating...' : 'Update Password'}
        </button>
      </div>
    </form>
  );
};

interface ProbeResult {
  endpoint: string;
  status: string;
  latencyMs: number;
  ok: boolean;
}

type HandshakeCategory = 'idle' | 'ok' | 'cors' | 'dns_network' | 'timeout' | 'server' | 'unknown';

interface HandshakeDiagnostic {
  category: HandshakeCategory;
  title: string;
  summary: string;
  httpStatus?: number;
  latencyMs: number;
  transport: string;
  rawError?: string;
  responsePreview?: string;
  checkedAt: string;
  reachabilityStep: string;
  corsStep: string;
}

function formatDiagnosticCategory(category: HandshakeCategory): {
  label: string;
  badgeClass: string;
  borderClass: string;
} {
  switch (category) {
    case 'ok':
      return {
        label: 'Handshake OK',
        badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
        borderClass: 'border-[#BBF7D0]',
      };
    case 'cors':
      return {
        label: 'CORS Blocked',
        badgeClass: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
        borderClass: 'border-[#FDE68A]',
      };
    case 'dns_network':
      return {
        label: 'DNS / Network / TLS',
        badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
        borderClass: 'border-[#FECACA]',
      };
    case 'timeout':
      return {
        label: 'Timeout',
        badgeClass: 'bg-[#FFEDD5] text-[#C2410C] border-[#FED7AA]',
        borderClass: 'border-[#FED7AA]',
      };
    case 'server':
      return {
        label: 'Server Error',
        badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
        borderClass: 'border-[#FECACA]',
      };
    case 'unknown':
      return {
        label: 'Failed',
        badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
        borderClass: 'border-[#FECACA]',
      };
    default:
      return {
        label: 'Not Tested',
        badgeClass: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
        borderClass: 'border-[#E5E7EB]',
      };
  }
}

export const DebugHealthScreen: React.FC<{ onBackFromGuest?: () => void }> = ({ onBackFromGuest }) => {
  const { userId, tenantId } = useAuth();
  const [results, setResults] = useState<ProbeResult[]>([]);
  const [running, setRunning] = useState(false);
  const [handshake, setHandshake] = useState<HandshakeDiagnostic | null>(null);
  const [testingHandshake, setTestingHandshake] = useState(false);

  const nativeRuntime = isCapacitorNative();
  const activeBaseUrl = (api.defaults.baseURL || '').trim() || '(relative /api proxy)';
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'unknown';
  const onlineFlag = typeof navigator !== 'undefined' ? navigator.onLine : true;

  const runBaseHandshakeDiagnostic = async (): Promise<HandshakeDiagnostic> => {
    setTestingHandshake(true);
    const start = performance.now();
    const transport = nativeRuntime ? 'CapacitorHttp Native' : api.defaults.baseURL ? 'Direct Browser Fetch/XHR' : 'Express /api Proxy';
    const checkedAt = new Date().toLocaleTimeString();

    let reachabilityStep = 'Skipped';
    let corsStep = 'Not evaluated';

    // Step 1: Test raw TCP/DNS/TLS reachability to API_BASE_URL using no-cors fetch (ignores CORS)
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const diag: HandshakeDiagnostic = {
        category: 'dns_network',
        title: 'Device reports offline',
        summary: 'navigator.onLine is false. Enable Wi-Fi or mobile data and retry.',
        latencyMs: Math.round(performance.now() - start),
        transport,
        rawError: 'Offline (navigator.onLine === false)',
        checkedAt,
        reachabilityStep: 'Failed — device offline',
        corsStep: 'Skipped',
      };
      setHandshake(diag);
      setTestingHandshake(false);
      return diag;
    }

    let rawHostReachable = false;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      await fetch(`${API_BASE_URL}/`, {
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      rawHostReachable = true;
      reachabilityStep = 'Passed — DNS, TCP, and TLS handshake succeeded';
    } catch (reachErr) {
      const msg = reachErr instanceof Error ? reachErr.message : String(reachErr);
      const isAbort = reachErr instanceof Error && reachErr.name === 'AbortError';
      reachabilityStep = isAbort ? `Timed out after 8000ms (${msg})` : `Failed — ${msg}`;
      if (!nativeRuntime) {
        const diag: HandshakeDiagnostic = {
          category: isAbort ? 'timeout' : 'dns_network',
          title: isAbort ? 'Connection timed out reaching SwiftShip' : 'DNS, network, or TLS handshake failed',
          summary: isAbort
            ? `No TCP/TLS response from ${API_BASE_URL} within 8 seconds.`
            : `Unable to establish a network/TLS connection to ${API_BASE_URL}. Check DNS, mobile internet, VPN, or firewall.`,
          latencyMs: Math.round(performance.now() - start),
          transport,
          rawError: msg,
          checkedAt,
          reachabilityStep,
          corsStep: 'Not reached (connection failed before CORS)',
        };
        setHandshake(diag);
        setTestingHandshake(false);
        return diag;
      }
    }

    // Step 2: Test CORS / API response using the app's configured Axios client
    try {
      const res = await api.get('/api/profile/me', {
        timeout: 10000,
        validateStatus: () => true,
      });
      const latencyMs = Math.round(performance.now() - start);
      const preview =
        typeof res.data === 'string'
          ? res.data.slice(0, 180)
          : JSON.stringify(res.data)?.slice(0, 180);
      const lowerPreview = (preview || '').toLowerCase();

      if (res.status === 403 && lowerPreview.includes('cors')) {
        corsStep = `Blocked by backend CORS policy (HTTP 403)`;
        const diag: HandshakeDiagnostic = {
          category: 'cors',
          title: 'Backend rejected Origin via CORS',
          summary: `Server is reachable, but Spring/Nginx rejected Origin "${currentOrigin}" with HTTP 403 (Invalid CORS request).`,
          httpStatus: res.status,
          latencyMs,
          transport,
          rawError: 'HTTP 403 Invalid CORS request',
          responsePreview: preview,
          checkedAt,
          reachabilityStep,
          corsStep,
        };
        setHandshake(diag);
        setTestingHandshake(false);
        return diag;
      }

      if (res.status >= 500) {
        corsStep = `Passed — reached backend (HTTP ${res.status})`;
        const diag: HandshakeDiagnostic = {
          category: 'server',
          title: `Upstream server error (HTTP ${res.status})`,
          summary: `DNS, TLS, and CORS succeeded, but ${API_BASE_URL} returned a ${res.status} server-side error.`,
          httpStatus: res.status,
          latencyMs,
          transport,
          rawError: `HTTP ${res.status}`,
          responsePreview: preview,
          checkedAt,
          reachabilityStep,
          corsStep,
        };
        setHandshake(diag);
        setTestingHandshake(false);
        return diag;
      }

      corsStep = `Passed — HTTP ${res.status} received`;
      const diag: HandshakeDiagnostic = {
        category: 'ok',
        title: `Connected to ${API_BASE_URL}`,
        summary:
          res.status === 401
            ? 'Network, TLS, and CORS handshake succeeded (HTTP 401 expected without an active login token).'
            : `Network, TLS, and API handshake succeeded with HTTP ${res.status}.`,
        httpStatus: res.status,
        latencyMs,
        transport,
        responsePreview: preview,
        checkedAt,
        reachabilityStep,
        corsStep,
      };
      setHandshake(diag);
      setTestingHandshake(false);
      return diag;
    } catch (err) {
      const latencyMs = Math.round(performance.now() - start);
      const rawMessage = err instanceof Error ? err.message : String(err);
      const axiosCode = axios.isAxiosError(err) ? err.code : undefined;
      const isTimeout =
        axiosCode === 'ECONNABORTED' ||
        rawMessage.toLowerCase().includes('timeout');

      if (isTimeout) {
        const diag: HandshakeDiagnostic = {
          category: 'timeout',
          title: 'API request timed out',
          summary: `The request to ${API_BASE_URL} exceeded 10 seconds without completing.`,
          latencyMs,
          transport,
          rawError: `${axiosCode ? `[${axiosCode}] ` : ''}${rawMessage}`,
          checkedAt,
          reachabilityStep,
          corsStep: 'Timed out before HTTP status',
        };
        setHandshake(diag);
        setTestingHandshake(false);
        return diag;
      }

      if (rawHostReachable && !nativeRuntime) {
        corsStep = `Blocked in browser/WebView (${rawMessage})`;
        const diag: HandshakeDiagnostic = {
          category: 'cors',
          title: 'Blocked by CORS policy',
          summary: `Raw reachability to ${API_BASE_URL} succeeded (DNS & TLS work), but the CORS-mode API call was blocked by the browser/WebView for origin "${currentOrigin}".`,
          latencyMs,
          transport,
          rawError: `${axiosCode ? `[${axiosCode}] ` : ''}${rawMessage}`,
          checkedAt,
          reachabilityStep,
          corsStep,
        };
        setHandshake(diag);
        setTestingHandshake(false);
        return diag;
      }

      const diag: HandshakeDiagnostic = {
        category: 'dns_network',
        title: 'Handshake failed at network/transport layer',
        summary: `Could not complete handshake to ${API_BASE_URL}. Check internet connectivity, DNS resolution, SSL certificates, or server availability.`,
        latencyMs,
        transport,
        rawError: `${axiosCode ? `[${axiosCode}] ` : ''}${rawMessage}`,
        checkedAt,
        reachabilityStep,
        corsStep: 'Failed before receiving HTTP status',
      };
      setHandshake(diag);
      setTestingHandshake(false);
      return diag;
    }
  };

  const runHealthChecks = async () => {
    setRunning(true);
    await runBaseHandshakeDiagnostic();

    const endpoints = [
      '/api/orders',
      '/api/orders/cod-reconciliation',
      '/api/payouts/pending',
      tenantId ? `/api/pickups/locations/merchant/${tenantId}` : '/api/pickups/locations',
      userId ? `/api/wallet/${userId}` : '/api/wallet/1',
      tenantId ? `/api/weight-discrepancies/merchant/${tenantId}` : '/api/weight-discrepancies/merchant/1',
      '/api/orders/allocation/settings',
      '/api/profile/me',
      '/api/reports/stats',
    ];

    const nextResults: ProbeResult[] = [];
    for (const ep of endpoints) {
      const start = performance.now();
      try {
        const res = await api.get(ep);
        nextResults.push({
          endpoint: ep,
          status: `HTTP ${res.status}`,
          latencyMs: Math.round(performance.now() - start),
          ok: true,
        });
      } catch (e) {
        nextResults.push({
          endpoint: ep,
          status: getApiErrorMessage(e),
          latencyMs: Math.round(performance.now() - start),
          ok: false,
        });
      }
    }
    setResults(nextResults);
    setRunning(false);
  };

  const categoryStyle = formatDiagnosticCategory(handshake?.category ?? 'idle');

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            API Health Check
          </h1>
          <p className="text-xs font-mono text-[#6B7280] mt-0.5 break-all">
            Target: {API_BASE_URL}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onBackFromGuest && (
            <button
              type="button"
              onClick={onBackFromGuest}
              className="h-10 px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-xs font-semibold text-[#111827]"
            >
              Back to Login
            </button>
          )}
          <button
            type="button"
            disabled={testingHandshake || running}
            onClick={() => void runBaseHandshakeDiagnostic()}
            className="h-10 px-3.5 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#F9FAFB] disabled:opacity-60"
          >
            <Activity className="w-3.5 h-3.5 text-[#3B82F6]" />
            {testingHandshake ? 'Testing...' : 'Test Handshake'}
          </button>
          <button
            type="button"
            disabled={running || testingHandshake}
            onClick={() => void runHealthChecks()}
            className="h-10 px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#2563EB] disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running...' : 'Run All Checks'}
          </button>
        </div>
      </div>

      {/* Base API Handshake Diagnostic Card */}
      <div className={`rounded-2xl bg-white border ${categoryStyle.borderClass} p-4 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#3B82F6]" />
            <h2 className="text-sm font-bold text-[#111827]">Base API Connection Diagnostic</h2>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${categoryStyle.badgeClass}`}
          >
            {handshake?.category === 'ok' && <CheckCircle2 className="w-3 h-3" />}
            {handshake?.category === 'cors' && <ShieldAlert className="w-3 h-3" />}
            {handshake?.category === 'dns_network' && <WifiOff className="w-3 h-3" />}
            {handshake?.category === 'timeout' && <AlertTriangle className="w-3 h-3" />}
            {handshake?.category === 'server' && <ServerCrash className="w-3 h-3" />}
            {categoryStyle.label}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-3">
          <div className="min-w-0">
            <span className="text-[#6B7280] block text-[11px]">Runtime</span>
            <span className="font-mono font-medium text-[#111827] break-all">
              {nativeRuntime ? 'Capacitor Native App' : 'Web Browser / PWA'} ({onlineFlag ? 'Online' : 'Offline'})
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[#6B7280] block text-[11px]">Client Origin</span>
            <span className="font-mono font-medium text-[#111827] break-all">{currentOrigin}</span>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <span className="text-[#6B7280] block text-[11px]">Configured Axios baseURL</span>
            <span className="font-mono font-medium text-[#111827] break-all">{activeBaseUrl}</span>
          </div>
        </div>

        {!handshake ? (
          <p className="text-xs text-[#6B7280]">
            Tap <span className="font-semibold text-[#111827]">Test Handshake</span> to isolate whether failures are caused by DNS/network, TLS, CORS, or the backend server.
          </p>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#111827]">{handshake.title}</p>
              <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                {handshake.latencyMs}ms · {handshake.checkedAt}
              </span>
            </div>
            <p className="text-xs text-[#4B5563] leading-relaxed">{handshake.summary}</p>

            <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] p-3 space-y-1.5 text-[11px]">
              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5">
                <span className="text-[#6B7280]">1. DNS / TCP / TLS Reachability:</span>
                <span className="font-mono text-[#111827] break-all">{handshake.reachabilityStep}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5">
                <span className="text-[#6B7280]">2. CORS &amp; API Handshake:</span>
                <span className="font-mono text-[#111827] break-all">{handshake.corsStep}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5">
                <span className="text-[#6B7280]">Transport Layer:</span>
                <span className="font-mono text-[#111827]">{handshake.transport}</span>
              </div>
              {handshake.httpStatus !== undefined && (
                <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5">
                  <span className="text-[#6B7280]">HTTP Status:</span>
                  <span className="font-mono font-semibold text-[#111827]">HTTP {handshake.httpStatus}</span>
                </div>
              )}
            </div>

            {(handshake.rawError || handshake.responsePreview) && (
              <div className="rounded-xl bg-[#111827] text-[#F9FAFB] p-3 text-[11px] font-mono space-y-1 overflow-x-auto">
                {handshake.rawError && (
                  <p className="text-[#FCA5A5] break-all">Error: {handshake.rawError}</p>
                )}
                {handshake.responsePreview && (
                  <p className="text-[#D1D5DB] break-all">Response: {handshake.responsePreview}</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Endpoint Probes */}
      <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
        {results.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B7280]">
            Tap Run All Checks to test GET endpoints against the SwiftShip backend.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {results.map((r) => (
              <div key={r.endpoint} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-[#111827] truncate">{r.endpoint}</p>
                  <p className="text-xs text-[#6B7280] mt-0.5 truncate">{r.status}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs text-[#6B7280] tabular-nums">{r.latencyMs}ms</span>
                  {r.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#DC2626]" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
