import type { Order } from './types';

export const GST_RATE_OPTIONS = [0, 5, 12, 18, 28] as const;
export type GstRatePercent = (typeof GST_RATE_OPTIONS)[number];
export type GstPricingMode = 'INCLUSIVE' | 'EXCLUSIVE';

const STORAGE_KEY_PREFIX = 'swiftship_order_gst_rates_v1_';

function readMap(userId?: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId || 'default'}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeMap(userId: string | undefined, map: Record<string, number>): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId || 'default'}`, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function saveOrderGstRate(
  userId: string | undefined,
  keys: { orderId?: string; orderNumber?: string },
  gstRatePercent: number
): void {
  const safeRate = Number.isFinite(gstRatePercent) ? Math.max(0, Math.min(100, gstRatePercent)) : 18;
  const map = readMap(userId);
  if (keys.orderId) map[`id:${keys.orderId}`] = safeRate;
  if (keys.orderNumber) map[`num:${keys.orderNumber}`] = safeRate;
  writeMap(userId, map);
}

export function resolveOrderGstRate(
  order: Pick<Order, 'id' | 'orderNumber' | 'gstRate'>,
  userId?: string
): number {
  const map = readMap(userId);
  if (order.id && typeof map[`id:${order.id}`] === 'number') {
    return map[`id:${order.id}`];
  }
  if (order.orderNumber && typeof map[`num:${order.orderNumber}`] === 'number') {
    return map[`num:${order.orderNumber}`];
  }
  if (typeof order.gstRate === 'number' && Number.isFinite(order.gstRate)) {
    return order.gstRate;
  }
  return 18;
}
