import { MoMoNetwork, PaymentMethod } from '../types';

export function normalizeCameroonPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('237') && digits.length >= 12) {
    return digits.slice(3, 12);
  }
  return digits.slice(0, 9);
}

export function isValidCameroonPhone(raw: string): boolean {
  const local = normalizeCameroonPhoneInput(raw);
  return /^6\d{8}$/.test(local);
}

export function formatCameroonPhoneDisplay(raw: string): string {
  const local = normalizeCameroonPhoneInput(raw);
  if (local.length !== 9) return raw;
  return `+237 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

export function detectMoMoNetwork(raw: string): MoMoNetwork {
  const local = normalizeCameroonPhoneInput(raw);
  if (/^(69\d|65[5-9])/.test(local)) return 'orange';
  return 'mtn';
}

export function formatPaymentMethodLabel(method: PaymentMethod, ref?: string): string {
  if (method === 'mtn') return 'MTN MoMo (Fapshi)';
  if (method === 'orange') return 'Orange Money (Fapshi)';
  return ref && ref.startsWith('+237') ? `Fapshi MoMo · ${ref}` : 'Fapshi Hosted Checkout';
}
