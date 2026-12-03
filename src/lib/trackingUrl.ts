import { genelAdres } from './genelAdres';

/** Müşteri takip bağlantısının tam adresi (kök: genelAdres — canlıda alan adı) */
export function trackingUrl(token: string): string {
  return `${genelAdres()}/takip/${token}`;
}

/** Şablon önizlemelerinde gerçek bağlantı yerine gösterilen metin */
export const LINK_PLACEHOLDER = '(takip bağlantısı)';
