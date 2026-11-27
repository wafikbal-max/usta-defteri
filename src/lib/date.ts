/**
 * Yerel gün anahtarı: "2026-11-23".
 * Kasa ve gün sonu "dükkanın günü"ne göre çalışır; UTC'ye göre değil,
 * telefonun saat dilimine göre gün değişir (gece 00:30'daki kayıt yeni güne yazılır).
 */
export function dayKey(d: Date | string = new Date()): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Gün anahtarına n gün ekler (n eksi olabilir) */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

/** "23 Kasım Pazartesi" */
export function formatDayKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }).format(new Date(y, m - 1, d));
}

/** "2027-03-01" → "01.03.2027" (bitiş tarihleri için kısa gösterim) */
export function gunAyYil(key: string): string {
  const [y, m, d] = key.split('-');
  return `${d}.${m}.${y}`;
}
