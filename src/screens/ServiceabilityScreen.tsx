import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  Package,
  Search,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { useAllocationSettings, useOrders, usePickupLocations } from '../hooks/useOrders';
import { useAuth } from '../lib/auth-store';
import { formatCurrency } from '../lib/mappers';
import { useAppRouter } from '../lib/router';
import type { MerchantCourier, PaymentMethod } from '../lib/types';
import { loadLocalCouriers, mergeWarehouses, useWarehouses } from '../lib/warehouse-store';

type ServiceZoneCode = 'A' | 'B' | 'C' | 'D' | 'E';
type SortMode = 'CHEAPEST' | 'FASTEST';
type ModeFilter = 'ALL' | 'AIR' | 'SURFACE';

interface ZoneAssessment {
  zone: ServiceZoneCode;
  zoneLabel: string;
  originRegion: string;
  destRegion: string;
  isSpecialDest: boolean;
}

interface CourierQuote {
  id: string;
  name: string;
  code: string;
  serviceMode: 'Air' | 'Surface';
  minDays: number;
  maxDays: number;
  eddWindow: string;
  freight: number;
  codFee: number;
  totalRate: number;
  codSupported: boolean;
  withinMaxRateCap: boolean;
}

const REGION_BY_DIGIT: Record<string, string> = {
  '1': 'Delhi NCR / HR / PB / HP / JK',
  '2': 'Uttar Pradesh / Uttarakhand',
  '3': 'Rajasthan / Gujarat',
  '4': 'Maharashtra / MP / Goa / CG',
  '5': 'Telangana / AP / Karnataka',
  '6': 'Tamil Nadu / Kerala',
  '7': 'West Bengal / Odisha / North-East',
  '8': 'Bihar / Jharkhand',
  '9': 'Army Postal Service',
};

const METRO_PREFIXES = new Set([
  '110', // Delhi
  '122', // Gurugram
  '201', // Noida / Ghaziabad
  '380', // Ahmedabad
  '400', // Mumbai
  '411', // Pune
  '500', // Hyderabad
  '560', // Bengaluru
  '600', // Chennai
  '700', // Kolkata
  '302', // Jaipur
]);

const SPECIAL_PREFIXES_2 = new Set(['17', '18', '19', '78', '79']);

function isValidIndianPincode(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

function isSpecialZonePincode(pin: string): boolean {
  return SPECIAL_PREFIXES_2.has(pin.slice(0, 2)) || pin.startsWith('744');
}

function classifyZone(originPin: string, destPin: string): ZoneAssessment {
  const originRegion = REGION_BY_DIGIT[originPin[0]] || 'India';
  const destRegion = REGION_BY_DIGIT[destPin[0]] || 'India';
  const special = isSpecialZonePincode(originPin) || isSpecialZonePincode(destPin);

  if (originPin.slice(0, 3) === destPin.slice(0, 3)) {
    return {
      zone: 'A',
      zoneLabel: 'Zone A · Intra-City / Local',
      originRegion,
      destRegion,
      isSpecialDest: special,
    };
  }

  if (special) {
    return {
      zone: 'E',
      zoneLabel: 'Zone E · North-East / J&K / Special',
      originRegion,
      destRegion,
      isSpecialDest: true,
    };
  }

  if (originPin[0] === destPin[0]) {
    return {
      zone: 'B',
      zoneLabel: 'Zone B · Within Region',
      originRegion,
      destRegion,
      isSpecialDest: false,
    };
  }

  if (METRO_PREFIXES.has(originPin.slice(0, 3)) && METRO_PREFIXES.has(destPin.slice(0, 3))) {
    return {
      zone: 'C',
      zoneLabel: 'Zone C · Metro-to-Metro',
      originRegion,
      destRegion,
      isSpecialDest: false,
    };
  }

  return {
    zone: 'D',
    zoneLabel: 'Zone D · Rest of India',
    originRegion,
    destRegion,
    isSpecialDest: false,
  };
}

function formatEddWindow(minDays: number, maxDays: number): string {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() + minDays);
  const end = new Date(now);
  end.setDate(now.getDate() + maxDays);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${fmt(start)} – ${fmt(end)}`;
}

function buildCourierQuote(
  courier: MerchantCourier,
  zone: ZoneAssessment,
  chargeableKg: number,
  paymentMethod: PaymentMethod,
  orderValue: number,
  maxRatePerOrder: number | null,
  includeCodSetting: boolean
): CourierQuote {
  const upperName = `${courier.name} ${courier.code} ${courier.serviceMode}`.toUpperCase();
  const isAir = upperName.includes('AIR') || upperName.includes('EXPRESS') || upperName.includes('BLUEDART');
  const serviceMode: 'Air' | 'Surface' = isAir ? 'Air' : 'Surface';

  // Weight slabs in 0.5 kg increments
  const slabs = Math.max(1, Math.ceil(chargeableKg / 0.5));
  const extraSlabs = slabs - 1;

  // Base rate table by zone & mode (aligned with Indian aggregator slabs)
  const baseByZone: Record<ServiceZoneCode, { surface: [number, number]; air: [number, number] }> = {
    A: { surface: [34, 16], air: [46, 22] },
    B: { surface: [42, 20], air: [56, 26] },
    C: { surface: [50, 24], air: [64, 30] },
    D: { surface: [56, 27], air: [72, 34] },
    E: { surface: [72, 34], air: [92, 42] },
  };

  const [baseRate, addSlabRate] = isAir
    ? baseByZone[zone.zone].air
    : baseByZone[zone.zone].surface;

  // Slight deterministic variance per carrier partner for realistic comparison
  let carrierOffset = 0;
  if (upperName.includes('BLUEDART')) carrierOffset = 8;
  else if (upperName.includes('DELHIVERY')) carrierOffset = 2;
  else if (upperName.includes('XPRESSBEES')) carrierOffset = -2;
  else if (upperName.includes('EKART')) carrierOffset = -3;
  else if (upperName.includes('SHADOWFAX')) carrierOffset = -4;
  else if (upperName.includes('INDIAPOST')) carrierOffset = -6;

  const freight = Math.max(28, Math.round(baseRate + extraSlabs * addSlabRate + carrierOffset));

  // COD handling fee: max(30, 1.5% of order value)
  const codFee =
    paymentMethod === 'COD'
      ? Math.round(Math.max(30, (Math.max(0, orderValue) * 1.5) / 100))
      : 0;

  // Transit days by zone & mode
  const transitByZone: Record<ServiceZoneCode, { surface: [number, number]; air: [number, number] }> = {
    A: { surface: [1, 2], air: [1, 1] },
    B: { surface: [2, 3], air: [1, 2] },
    C: { surface: [3, 4], air: [2, 3] },
    D: { surface: [4, 6], air: [2, 3] },
    E: { surface: [6, 8], air: [3, 5] },
  };

  const [minDays, maxDays] = isAir
    ? transitByZone[zone.zone].air
    : transitByZone[zone.zone].surface;

  const totalRate = freight + codFee;
  const codSupported =
    paymentMethod === 'PREPAID' || (includeCodSetting && !upperName.includes('INDIAPOST'));
  const withinMaxRateCap = !maxRatePerOrder || totalRate <= maxRatePerOrder;

  return {
    id: courier.id || courier.code,
    name: courier.name,
    code: courier.code,
    serviceMode,
    minDays,
    maxDays,
    eddWindow: formatEddWindow(minDays, maxDays),
    freight,
    codFee,
    totalRate,
    codSupported,
    withinMaxRateCap,
  };
}

export const ServiceabilityScreen: React.FC = () => {
  const { navigate } = useAppRouter();
  const { tenantId } = useAuth();
  const pickupQuery = usePickupLocations();
  const { warehouses: localWarehouses } = useWarehouses();
  const settingsQuery = useAllocationSettings();
  const ordersQuery = useOrders();

  const warehouses = useMemo(
    () => mergeWarehouses(pickupQuery.data ?? [], localWarehouses),
    [pickupQuery.data, localWarehouses]
  );

  const defaultWarehousePin = useMemo(() => {
    const def = warehouses.find((w) => w.isDefault) || warehouses[0];
    return def?.pincode && isValidIndianPincode(def.pincode) ? def.pincode : '400001';
  }, [warehouses]);

  const [originPin, setOriginPin] = useState(defaultWarehousePin);
  const [destPin, setDestPin] = useState('');
  const [weightInput, setWeightInput] = useState('0.5');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PREPAID');
  const [orderValueInput, setOrderValueInput] = useState('999');
  const [showDimensions, setShowDimensions] = useState(false);
  const [lengthInput, setLengthInput] = useState('');
  const [widthInput, setWidthInput] = useState('');
  const [heightInput, setHeightInput] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('CHEAPEST');
  const [modeFilter, setModeFilter] = useState<ModeFilter>('ALL');
  const [submittedQuery, setSubmittedQuery] = useState<{
    originPin: string;
    destPin: string;
    weight: number;
    volumetricWeight: number;
    chargeableWeight: number;
    paymentMethod: PaymentMethod;
    orderValue: number;
  } | null>(null);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!originPin && defaultWarehousePin) {
      setOriginPin(defaultWarehousePin);
    }
  }, [defaultWarehousePin, originPin]);

  const activeCouriers = useMemo(() => {
    const serverCouriers = settingsQuery.data?.couriers ?? [];
    const base =
      serverCouriers.length > 0
        ? serverCouriers
        : loadLocalCouriers(tenantId);
    const enabled = base.filter((c) => c.enabled);
    return enabled.length > 0 ? enabled : base;
  }, [settingsQuery.data, tenantId]);

  const actualWeight = Math.max(0.1, Number(weightInput) || 0.5);
  const volumetricWeight = useMemo(() => {
    const l = Number(lengthInput) || 0;
    const w = Number(widthInput) || 0;
    const h = Number(heightInput) || 0;
    if (l > 0 && w > 0 && h > 0) {
      return Number(((l * w * h) / 5000).toFixed(2));
    }
    return 0;
  }, [lengthInput, widthInput, heightInput]);
  const liveChargeableWeight = Number(Math.max(actualWeight, volumetricWeight).toFixed(2));

  const handleCheckServiceability = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOrigin = originPin.replace(/\D/g, '').slice(0, 6);
    const cleanDest = destPin.replace(/\D/g, '').slice(0, 6);

    if (!isValidIndianPincode(cleanOrigin)) {
      setFormError('Enter a valid 6-digit Indian pickup pincode.');
      return;
    }
    if (!isValidIndianPincode(cleanDest)) {
      setFormError('Enter a valid 6-digit Indian delivery pincode.');
      return;
    }
    const parsedWeight = Number(weightInput);
    if (Number.isNaN(parsedWeight) || parsedWeight <= 0) {
      setFormError('Shipment weight must be greater than 0 kg.');
      return;
    }

    setFormError('');
    setSubmittedQuery({
      originPin: cleanOrigin,
      destPin: cleanDest,
      weight: parsedWeight,
      volumetricWeight,
      chargeableWeight: Number(Math.max(parsedWeight, volumetricWeight).toFixed(2)),
      paymentMethod,
      orderValue: Math.max(0, Number(orderValueInput) || 0),
    });
  };

  const zoneAssessment = useMemo(() => {
    if (!submittedQuery) return null;
    return classifyZone(submittedQuery.originPin, submittedQuery.destPin);
  }, [submittedQuery]);

  const quotes = useMemo(() => {
    if (!submittedQuery || !zoneAssessment) return [];
    const maxCap = settingsQuery.data?.maxRatePerOrder ?? null;
    const includeCod = settingsQuery.data?.includeCod ?? true;

    const allQuotes = activeCouriers.map((c) =>
      buildCourierQuote(
        c,
        zoneAssessment,
        submittedQuery.chargeableWeight,
        submittedQuery.paymentMethod,
        submittedQuery.orderValue,
        maxCap,
        includeCod
      )
    );

    const filtered = allQuotes.filter((q) => {
      if (modeFilter === 'AIR') return q.serviceMode === 'Air';
      if (modeFilter === 'SURFACE') return q.serviceMode === 'Surface';
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortMode === 'FASTEST') {
        if (a.minDays !== b.minDays) return a.minDays - b.minDays;
        if (a.maxDays !== b.maxDays) return a.maxDays - b.maxDays;
        return a.totalRate - b.totalRate;
      }
      return a.totalRate - b.totalRate;
    });
  }, [submittedQuery, zoneAssessment, activeCouriers, settingsQuery.data, modeFilter, sortMode]);

  const historicalMatches = useMemo(() => {
    if (!submittedQuery) return [];
    const prefix3 = submittedQuery.destPin.slice(0, 3);
    return (ordersQuery.data ?? [])
      .filter(
        (o) =>
          o.receiverPincode === submittedQuery.destPin ||
          (o.receiverPincode && o.receiverPincode.startsWith(prefix3))
      )
      .slice(0, 4);
  }, [ordersQuery.data, submittedQuery]);

  const cheapestId = useMemo(() => {
    if (quotes.length === 0) return null;
    return quotes.reduce((min, q) => (q.totalRate < min.totalRate ? q : min), quotes[0]).id;
  }, [quotes]);

  const fastestId = useMemo(() => {
    if (quotes.length === 0) return null;
    return quotes.reduce(
      (fast, q) =>
        q.minDays < fast.minDays || (q.minDays === fast.minDays && q.maxDays < fast.maxDays)
          ? q
          : fast,
      quotes[0]
    ).id;
  }, [quotes]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            Pincode Serviceability &amp; EDD
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Read-only rate estimator &amp; transit time check across your enabled couriers
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ name: 'create-shipment' })}
          className="min-h-[44px] px-4 rounded-xl bg-[#3B82F6] text-white text-xs font-semibold hover:bg-[#2563EB] active:scale-[0.98] transition flex items-center gap-1.5 whitespace-nowrap"
        >
          <Package className="w-4 h-4 shrink-0" />
          <span>Create Shipment</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleCheckServiceability}
          className="lg:col-span-5 rounded-2xl bg-white border border-[#E5E7EB] p-4 sm:p-5 space-y-4"
        >
          {warehouses.some((w) => isValidIndianPincode(w.pincode)) && (
            <div>
              <span className="block text-xs font-medium text-[#6B7280] mb-1.5">
                Quick-Fill Pickup Warehouse
              </span>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none touch-pan-x">
                {warehouses
                  .filter((w) => isValidIndianPincode(w.pincode))
                  .map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setOriginPin(w.pincode)}
                      className={`min-h-[36px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition ${
                        originPin === w.pincode
                          ? 'bg-[#3B82F6]/10 border-[#3B82F6] text-[#2563EB] font-semibold'
                          : 'bg-[#F5F6FA] border-[#E5E7EB] text-[#374151] hover:bg-white'
                      }`}
                    >
                      {w.name} ({w.pincode})
                    </button>
                  ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pin-origin" className="block text-xs font-medium text-[#111827] mb-1">
                Pickup Pincode
              </label>
              <input
                id="pin-origin"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={originPin}
                onChange={(e) => setOriginPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="400001"
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono tabular-nums text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
              />
            </div>
            <div>
              <label htmlFor="pin-dest" className="block text-xs font-medium text-[#111827] mb-1">
                Delivery Pincode
              </label>
              <input
                id="pin-dest"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={destPin}
                onChange={(e) => setDestPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="110001"
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono tabular-nums text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="calc-weight" className="text-xs font-medium text-[#111827]">
                Dead Weight (kg)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-[#6B7280]">
                Chargeable: {liveChargeableWeight} kg
              </span>
            </div>
            <input
              id="calc-weight"
              type="number"
              step="0.1"
              min="0.1"
              required
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono tabular-nums text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
            />
            <div className="grid grid-cols-4 gap-1.5 mt-2">
              {['0.5', '1', '2', '5'].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWeightInput(w)}
                  className={`min-h-[36px] rounded-lg border text-xs font-mono font-semibold transition ${
                    weightInput === w
                      ? 'bg-[#3B82F6] border-[#3B82F6] text-white'
                      : 'bg-white border-[#E5E7EB] text-[#374151] hover:bg-[#F5F6FA]'
                  }`}
                >
                  {w} kg
                </button>
              ))}
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowDimensions((prev) => !prev)}
              className="text-xs font-semibold text-[#3B82F6] hover:underline min-h-[36px] flex items-center"
            >
              {showDimensions ? 'Hide package dimensions (L × W × H)' : '+ Add package dimensions (volumetric check)'}
            </button>
            {showDimensions && (
              <div className="grid grid-cols-3 gap-2 mt-1.5">
                <input
                  type="number"
                  min="1"
                  placeholder="L (cm)"
                  aria-label="Length in cm"
                  value={lengthInput}
                  onChange={(e) => setLengthInput(e.target.value)}
                  className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-2.5 text-xs font-mono tabular-nums"
                />
                <input
                  type="number"
                  min="1"
                  placeholder="W (cm)"
                  aria-label="Width in cm"
                  value={widthInput}
                  onChange={(e) => setWidthInput(e.target.value)}
                  className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-2.5 text-xs font-mono tabular-nums"
                />
                <input
                  type="number"
                  min="1"
                  placeholder="H (cm)"
                  aria-label="Height in cm"
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  className="h-10 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-2.5 text-xs font-mono tabular-nums"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-medium text-[#111827] mb-1">Payment Mode</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5F6FA] border border-[#E5E7EB] rounded-xl">
                {(['PREPAID', 'COD'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMethod(mode)}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition ${
                      paymentMethod === mode
                        ? 'bg-[#3B82F6] text-white'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="calc-value" className="block text-xs font-medium text-[#111827] mb-1">
                Order Value (₹)
              </label>
              <input
                id="calc-value"
                type="number"
                min="0"
                value={orderValueInput}
                onChange={(e) => setOrderValueInput(e.target.value)}
                className="w-full h-11 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 text-sm font-mono tabular-nums text-[#111827]"
              />
            </div>
          </div>

          {formError && (
            <div className="rounded-xl bg-[#DC2626]/10 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
              {formError}
            </div>
          )}

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-[#3B82F6] text-white text-sm font-semibold hover:bg-[#2563EB] active:scale-[0.98] transition flex items-center justify-center gap-2"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>Check Serviceability &amp; Rates</span>
          </button>
        </form>

        {/* Right: Results */}
        <div className="lg:col-span-7 space-y-4">
          {!submittedQuery || !zoneAssessment ? (
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-8 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-[#F5F6FA] border border-[#E5E7EB] flex items-center justify-center text-[#3B82F6] mx-auto">
                <MapPin className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#111827]">
                Enter pickup and delivery pincodes
              </p>
              <p className="text-xs text-[#6B7280] max-w-md mx-auto leading-relaxed">
                Compare estimated freight rates, COD handling charges, and delivery windows across your enabled SwiftShip courier partners without creating a shipment.
              </p>
            </div>
          ) : (
            <>
              {/* Route & Zone Summary */}
              <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-base font-bold text-[#111827] tabular-nums">
                    <span>{submittedQuery.originPin}</span>
                    <ArrowRight className="w-4 h-4 text-[#6B7280]" />
                    <span>{submittedQuery.destPin}</span>
                  </div>
                  <span className="text-xs font-semibold text-[#16A34A] flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Serviceable
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6B7280]">
                  <span className="font-medium text-[#111827]">{zoneAssessment.zoneLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{zoneAssessment.originRegion} to {zoneAssessment.destRegion}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {submittedQuery.chargeableWeight} kg ({submittedQuery.paymentMethod})
                  </span>
                </div>

                {settingsQuery.data?.maxRatePerOrder && (
                  <p className="text-[11px] text-[#6B7280] pt-2 border-t border-[#E5E7EB]">
                    Active allocation rate cap: <span className="font-mono font-semibold text-[#111827]">{formatCurrency(settingsQuery.data.maxRatePerOrder)}</span> max per order
                  </p>
                )}
              </div>

              {/* Filter & Sort Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-xl">
                  {(['ALL', 'AIR', 'SURFACE'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setModeFilter(m)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                        modeFilter === m
                          ? 'bg-[#3B82F6] text-white'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {m === 'ALL' ? 'All Modes' : m === 'AIR' ? 'Air' : 'Surface'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-xl">
                  {(['CHEAPEST', 'FASTEST'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSortMode(s)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                        sortMode === s
                          ? 'bg-[#111827] text-white'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {s === 'CHEAPEST' ? 'Lowest Rate' : 'Fastest EDD'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Courier Estimates List */}
              <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#111827]">
                    Estimated Courier Options ({quotes.length})
                  </h2>
                  <span className="text-[11px] text-[#6B7280]">Read-only estimate</span>
                </div>

                {quotes.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#6B7280]">
                    No couriers match the selected transport mode filter.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E7EB]">
                    {quotes.map((q) => {
                      const isCheapest = q.id === cheapestId;
                      const isFastest = q.id === fastestId;
                      const highlightText = isCheapest && isFastest
                        ? 'Best Value & Fastest'
                        : isCheapest
                        ? 'Lowest Rate'
                        : isFastest
                        ? 'Fastest EDD'
                        : '';

                      return (
                        <div
                          key={q.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Truck className="w-4 h-4 text-[#3B82F6] shrink-0" />
                              <span className="text-sm font-bold text-[#111827]">{q.name}</span>
                              <span className="text-xs text-[#6B7280]">· {q.serviceMode}</span>
                              {highlightText && (
                                <span className="text-xs font-semibold text-[#2563EB]">
                                  · {highlightText}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6B7280]">
                              <span className="flex items-center gap-1 text-[#111827] font-medium">
                                <Calendar className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                                EDD {q.eddWindow} ({q.minDays === q.maxDays ? `${q.minDays}d` : `${q.minDays}–${q.maxDays}d`})
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                Freight {formatCurrency(q.freight)}
                                {q.codFee > 0 ? ` + COD ${formatCurrency(q.codFee)}` : ''}
                              </span>
                            </div>

                            {(!q.codSupported || !q.withinMaxRateCap) && (
                              <p className="text-[11px] text-[#DC2626] flex items-center gap-1 pt-0.5">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                {!q.codSupported
                                  ? 'COD disabled for this carrier in Manage Couriers'
                                  : 'Exceeds your Manage Couriers max rate cap'}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            <div className="sm:text-right">
                              <p className="font-mono text-base font-bold text-[#111827] tabular-nums leading-none">
                                {formatCurrency(q.totalRate)}
                              </p>
                              <p className="text-[10px] text-[#6B7280] mt-1">Est. total</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => navigate({ name: 'create-shipment' })}
                              className="min-h-[40px] px-3.5 rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] text-xs font-semibold text-[#111827] hover:bg-white transition whitespace-nowrap"
                            >
                              Book Order
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Historical Shipments to Same Area (Read-only from existing orders) */}
              {historicalMatches.length > 0 && (
                <div className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E5E7EB]">
                    <h3 className="font-display text-sm font-bold text-[#111827]">
                      Your Recent Shipments to {submittedQuery.destPin.slice(0, 3)}xxx
                    </h3>
                    <p className="text-[11px] text-[#6B7280]">
                      Actual historical courier partners &amp; freight from your SwiftShip orders
                    </p>
                  </div>
                  <div className="divide-y divide-[#E5E7EB]">
                    {historicalMatches.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => navigate({ name: 'order-detail', id: o.id })}
                        className="w-full text-left px-4 py-3 min-h-[52px] flex items-center justify-between gap-3 hover:bg-[#F9FAFB] transition"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-semibold text-[#111827] truncate">
                            {o.orderNumber} · {o.receiverCity || o.receiverPincode}
                          </p>
                          <p className="text-[11px] text-[#6B7280] truncate mt-0.5">
                            {o.courierPartner || 'Unassigned'} · {o.weight} kg · {o.status}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#111827] tabular-nums shrink-0">
                          {o.freightCharge > 0 ? formatCurrency(o.freightCharge) : '—'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
