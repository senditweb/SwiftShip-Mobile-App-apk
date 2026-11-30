export interface LabelPrefsState {
  format: string;
  displayOrderValue: boolean;
  displayShipperPhone: boolean;
  hideProductName: boolean;
  hideShipperPhone: boolean;
  hideCustomerPhone: boolean;
  displaySupportInfo: boolean;
}

export const DEFAULT_LABEL_PREFS: LabelPrefsState = {
  format: 'thermal_full',
  displayOrderValue: true,
  displayShipperPhone: true,
  hideProductName: false,
  hideShipperPhone: false,
  hideCustomerPhone: false,
  displaySupportInfo: true,
};

export function loadLabelPrefs(userId?: string): LabelPrefsState {
  try {
    const raw = localStorage.getItem(`swiftship_label_prefs_${userId || 'default'}`);
    if (raw) {
      return { ...DEFAULT_LABEL_PREFS, ...(JSON.parse(raw) as Partial<LabelPrefsState>) };
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_LABEL_PREFS;
}

export function saveLabelPrefs(userId: string | undefined, prefs: LabelPrefsState): void {
  try {
    localStorage.setItem(`swiftship_label_prefs_${userId || 'default'}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function maskPhoneNumber(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return 'Hidden';
  if (digits.length <= 4) return '****';
  return `${'X'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}
