import { create } from 'zustand';
import type { BankDetails, MerchantCourier, MerchantProfile, WarehouseLocation } from './types';

const WAREHOUSE_STORAGE_KEY = 'swiftship_warehouses_v1';

const DEFAULT_WAREHOUSES: WarehouseLocation[] = [
  {
    id: 'wh-primary',
    name: 'Primary Warehouse',
    contactName: 'Dispatch Desk',
    phone: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    isDefault: true,
  },
];

function loadWarehouses(): WarehouseLocation[] {
  try {
    const raw = localStorage.getItem(WAREHOUSE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WarehouseLocation[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    // Ignore storage read errors
  }
  return DEFAULT_WAREHOUSES;
}

function saveWarehouses(items: WarehouseLocation[]) {
  try {
    localStorage.setItem(WAREHOUSE_STORAGE_KEY, JSON.stringify(items));
  } catch (e) {
    // Ignore storage write errors
  }
}

interface WarehouseStoreState {
  warehouses: WarehouseLocation[];
  addWarehouse: (input: Omit<WarehouseLocation, 'id'>) => WarehouseLocation;
  removeWarehouse: (id: string) => void;
  setDefaultWarehouse: (id: string) => void;
}

export const useWarehouses = create<WarehouseStoreState>((set) => ({
  warehouses: loadWarehouses(),

  addWarehouse: (input) => {
    const created: WarehouseLocation = {
      ...input,
      id: `wh-${Date.now()}`,
    };
    set((state) => {
      const base = input.isDefault
        ? state.warehouses.map((w) => ({ ...w, isDefault: false }))
        : state.warehouses;
      const next = [...base, created];
      saveWarehouses(next);
      return { warehouses: next };
    });
    return created;
  },

  removeWarehouse: (id) => {
    set((state) => {
      const filtered = state.warehouses.filter((w) => w.id !== id);
      const next = filtered.length > 0 ? filtered : DEFAULT_WAREHOUSES;
      if (!next.some((w) => w.isDefault)) {
        next[0] = { ...next[0], isDefault: true };
      }
      saveWarehouses(next);
      return { warehouses: next };
    });
  },

  setDefaultWarehouse: (id) => {
    set((state) => {
      const next = state.warehouses.map((w) => ({
        ...w,
        isDefault: w.id === id,
      }));
      saveWarehouses(next);
      return { warehouses: next };
    });
  },
}));

export function loadLocalProfile(userId: string): Partial<MerchantProfile> | null {
  try {
    const raw = localStorage.getItem(`swiftship_profile_${userId || 'default'}`);
    return raw ? (JSON.parse(raw) as Partial<MerchantProfile>) : null;
  } catch (e) {
    return null;
  }
}

export function saveLocalProfile(userId: string, profile: Partial<MerchantProfile>) {
  try {
    localStorage.setItem(`swiftship_profile_${userId || 'default'}`, JSON.stringify(profile));
  } catch (e) {
    // Ignore storage errors
  }
}

export function loadLocalBank(userId: string): Partial<BankDetails> | null {
  try {
    const raw = localStorage.getItem(`swiftship_bank_${userId || 'default'}`);
    return raw ? (JSON.parse(raw) as Partial<BankDetails>) : null;
  } catch (e) {
    return null;
  }
}

export function saveLocalBank(userId: string, bank: Partial<BankDetails>) {
  try {
    localStorage.setItem(`swiftship_bank_${userId || 'default'}`, JSON.stringify(bank));
  } catch (e) {
    // Ignore storage errors
  }
}

export interface SellerBillingTerms {
  billingType: 'PREPAID' | 'POSTPAID_CREDIT';
  creditTimelineDays: number;
  codCommissionPct: number;
}

const DEFAULT_BILLING_TERMS: SellerBillingTerms = {
  billingType: 'POSTPAID_CREDIT',
  creditTimelineDays: 7,
  codCommissionPct: 1.5,
};

export function loadSellerBillingTerms(userId?: string): SellerBillingTerms {
  try {
    const raw = localStorage.getItem(`swiftship_billing_${userId || 'default'}`);
    if (raw) {
      return { ...DEFAULT_BILLING_TERMS, ...(JSON.parse(raw) as Partial<SellerBillingTerms>) };
    }
  } catch (e) {
    // Ignore storage errors
  }
  return DEFAULT_BILLING_TERMS;
}

export function saveSellerBillingTerms(userId: string | undefined, terms: SellerBillingTerms) {
  try {
    localStorage.setItem(`swiftship_billing_${userId || 'default'}`, JSON.stringify(terms));
  } catch (e) {
    // Ignore storage errors
  }
}

const DEFAULT_SWIFTSHIP_COURIERS: MerchantCourier[] = [
  { id: 'delhivery-surface', name: 'Delhivery Surface', code: 'DELHIVERY_SURFACE', serviceMode: 'Surface', enabled: true },
  { id: 'delhivery-air', name: 'Delhivery Air', code: 'DELHIVERY_AIR', serviceMode: 'Air', enabled: true },
  { id: 'bluedart-air', name: 'BlueDart Express', code: 'BLUEDART_AIR', serviceMode: 'Air', enabled: true },
  { id: 'xpressbees-surface', name: 'Xpressbees Surface', code: 'XPRESSBEES_SURFACE', serviceMode: 'Surface', enabled: true },
  { id: 'dtdc-surface', name: 'DTDC Surface', code: 'DTDC_SURFACE', serviceMode: 'Surface', enabled: true },
  { id: 'ekart-surface', name: 'Ekart Logistics', code: 'EKART_SURFACE', serviceMode: 'Surface', enabled: true },
  { id: 'shadowfax-surface', name: 'Shadowfax', code: 'SHADOWFAX_SURFACE', serviceMode: 'Surface', enabled: true },
];

export function loadLocalCouriers(tenantId: string, discoveredNames: string[] = []): MerchantCourier[] {
  let base: MerchantCourier[] = DEFAULT_SWIFTSHIP_COURIERS;
  try {
    const raw = localStorage.getItem(`swiftship_couriers_${tenantId || 'default'}`);
    if (raw) {
      const parsed = JSON.parse(raw) as MerchantCourier[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        base = parsed;
      }
    }
  } catch (e) {
    // Ignore storage read errors
  }

  const seen = new Set(base.map((c) => `${c.name.toLowerCase()}|${c.code.toLowerCase()}`));
  const merged = [...base];
  for (const name of discoveredNames) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const code = trimmed.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    const key = `${trimmed.toLowerCase()}|${code.toLowerCase()}`;
    if (!seen.has(key) && !base.some((c) => c.name.toLowerCase().includes(trimmed.toLowerCase()))) {
      seen.add(key);
      merged.unshift({
        id: `discovered-${code}`,
        name: trimmed,
        code,
        serviceMode: 'Standard',
        enabled: true,
      });
    }
  }
  return merged;
}

export function saveLocalCouriers(tenantId: string, couriers: MerchantCourier[]) {
  try {
    localStorage.setItem(`swiftship_couriers_${tenantId || 'default'}`, JSON.stringify(couriers));
  } catch (e) {
    // Ignore storage errors
  }
}

export function mergeWarehouses(
  serverWarehouses: WarehouseLocation[],
  localWarehouses: WarehouseLocation[]
): WarehouseLocation[] {
  const realLocal = localWarehouses.filter(
    (w) => w.id !== 'wh-primary' || Boolean(w.address || w.city || w.pincode || w.phone)
  );
  if (serverWarehouses.length === 0 && realLocal.length === 0) {
    return localWarehouses;
  }
  const seenNames = new Set(serverWarehouses.map((w) => w.name.trim().toLowerCase()));
  const extraLocal = realLocal
    .filter((w) => !seenNames.has(w.name.trim().toLowerCase()))
    .map((w) => ({ ...w, source: 'local' as const }));
  const combined = [...serverWarehouses, ...extraLocal];
  if (!combined.some((w) => w.isDefault) && combined.length > 0) {
    combined[0] = { ...combined[0], isDefault: true };
  }
  return combined;
}
