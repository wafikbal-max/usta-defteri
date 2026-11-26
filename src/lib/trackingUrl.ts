/**
 * Müşteri takip bağlantısının tam adresi.
 * Şimdilik veriler cihazda olduğu için bağlantı yalnızca aynı cihazda açılır;
 * Supabase'e geçince aynı adres her yerden çalışacak.
 */
export function trackingUrl(token: string): string {
  return `${window.location.origin}/takip/${token}`;
}

/** Şablon önizlemelerinde gerçek bağlantı yerine gösterilen metin */
export const LINK_PLACEHOLDER = '(takip bağlantısı)';
