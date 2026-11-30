import axios from 'axios';
import { create } from 'zustand';
import type { CreateOrderInput } from '../hooks/useOrders';
import type { GstPricingMode } from './order-gst-store';
import type { OrderItem, PaymentMethod } from './types';

export type DraftOrderStatus = 'DRAFT' | 'QUEUED' | 'SYNCING' | 'FAILED';

export interface OfflineOrderFormSnapshot {
  paymentMethod: PaymentMethod;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverCity: string;
  receiverState: string;
  receiverPincode: string;
  pickupLocation: string;
  items: OrderItem[];
  customOrderAmount: string;
  customWeight: string;
  codAmount: string;
  gstRate?: number;
  gstMode?: GstPricingMode;
}

export interface OfflineOrderDraft {
  id: string;
  userId: string;
  status: DraftOrderStatus;
  form: OfflineOrderFormSnapshot;
  payload: CreateOrderInput;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
  retryCount: number;
}

export interface SyncNotice {
  syncedCount: number;
  failedCount: number;
  timestamp: number;
}

const QUEUE_STORAGE_KEY = 'swiftship_offline_order_queue_v1';

function loadQueue(): OfflineOrderDraft[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineOrderDraft[];
    if (!Array.isArray(parsed)) return [];
    // Recover any items interrupted mid-sync back to QUEUED
    return parsed.map((item) =>
      item.status === 'SYNCING' ? { ...item, status: 'QUEUED' } : item
    );
  } catch {
    return [];
  }
}

function saveQueue(items: OfflineOrderDraft[]) {
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

interface OfflineOrderQueueState {
  items: OfflineOrderDraft[];
  isSyncing: boolean;
  lastSyncNotice: SyncNotice | null;
  saveItem: (params: {
    id?: string;
    userId: string;
    status: DraftOrderStatus;
    form: OfflineOrderFormSnapshot;
    payload: CreateOrderInput;
    lastError?: string;
  }) => OfflineOrderDraft;
  updateStatus: (id: string, status: DraftOrderStatus, lastError?: string, incrementRetry?: boolean) => void;
  removeItem: (id: string) => void;
  setSyncing: (val: boolean) => void;
  setLastSyncNotice: (notice: SyncNotice | null) => void;
  clearSyncNotice: () => void;
}

export const useOfflineOrderQueue = create<OfflineOrderQueueState>((set) => ({
  items: loadQueue(),
  isSyncing: false,
  lastSyncNotice: null,

  saveItem: ({ id, userId, status, form, payload, lastError }) => {
    const now = new Date().toISOString();
    let savedRecord: OfflineOrderDraft | null = null;

    set((state) => {
      const existing = id ? state.items.find((item) => item.id === id) : undefined;
      if (existing) {
        const updated: OfflineOrderDraft = {
          ...existing,
          status,
          form,
          payload,
          updatedAt: now,
          lastError,
        };
        savedRecord = updated;
        const next = state.items.map((item) => (item.id === existing.id ? updated : item));
        saveQueue(next);
        return { items: next };
      }

      const created: OfflineOrderDraft = {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId: userId || 'default',
        status,
        form,
        payload,
        createdAt: now,
        updatedAt: now,
        lastError,
        retryCount: 0,
      };
      savedRecord = created;
      const next = [created, ...state.items];
      saveQueue(next);
      return { items: next };
    });

    return savedRecord!;
  },

  updateStatus: (id, status, lastError, incrementRetry = false) => {
    set((state) => {
      const now = new Date().toISOString();
      const next = state.items.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
              lastError,
              updatedAt: now,
              retryCount: incrementRetry ? item.retryCount + 1 : item.retryCount,
            }
          : item
      );
      saveQueue(next);
      return { items: next };
    });
  },

  removeItem: (id) => {
    set((state) => {
      const next = state.items.filter((item) => item.id !== id);
      saveQueue(next);
      return { items: next };
    });
  },

  setSyncing: (val) => set({ isSyncing: val }),

  setLastSyncNotice: (notice) => set({ lastSyncNotice: notice }),

  clearSyncNotice: () => set({ lastSyncNotice: null }),
}));

export function isNetworkOrUnstableError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return true;
    }
    const status = err.response.status;
    if (status === 408 || status === 502 || status === 503 || status === 504) {
      return true;
    }
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes('network error') ||
      msg.includes('timeout') ||
      msg.includes('failed to fetch') ||
      msg.includes('unable to reach')
    ) {
      return true;
    }
  }
  return false;
}

export function validateOrderPayloadForQueue(payload: CreateOrderInput): string | null {
  if (!payload.receiverName.trim()) return 'Receiver name is required before queuing.';
  if (!payload.receiverPhone.trim()) return 'Receiver phone is required before queuing.';
  if (!payload.receiverAddress.trim()) return 'Delivery address is required before queuing.';
  if (!payload.receiverCity.trim()) return 'City is required before queuing.';
  if (!payload.receiverState.trim()) return 'State is required before queuing.';
  if (!payload.receiverPincode.trim()) return 'Pincode is required before queuing.';
  if (!payload.orderAmount || payload.orderAmount <= 0) return 'Order total must be greater than ₹0.';
  if (!payload.weight || payload.weight <= 0) return 'Shipment weight must be greater than 0 kg.';
  return null;
}

function workingDraftKey(userId?: string) {
  return `swiftship_working_order_draft_${userId || 'default'}`;
}

export function loadWorkingDraft(userId?: string): OfflineOrderFormSnapshot | null {
  try {
    const raw = localStorage.getItem(workingDraftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineOrderFormSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveWorkingDraft(userId: string | undefined, form: OfflineOrderFormSnapshot) {
  try {
    localStorage.setItem(workingDraftKey(userId), JSON.stringify(form));
  } catch {
    // Ignore storage write errors
  }
}

export function clearWorkingDraft(userId?: string) {
  try {
    localStorage.removeItem(workingDraftKey(userId));
  } catch {
    // Ignore storage removal errors
  }
}
