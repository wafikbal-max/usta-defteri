import type { PaymentMethod } from '../../domain/types';

/** Ödeme yöntemi düğmeleri (Segmented) */
export const METHOD_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: 'nakit', label: 'Nakit' },
  { value: 'kart', label: 'Kart' },
  { value: 'havale', label: 'Havale' },
];

export const METHOD_LABELS: Record<PaymentMethod, string> = { nakit: 'Nakit', kart: 'Kart', havale: 'Havale' };
