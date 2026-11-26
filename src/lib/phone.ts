/**
 * Telefon numarasını 90XXXXXXXXXX (12 hane) biçimine çevirir.
 *  "0532 000 00 01"   → "905320000001"
 *  "+90 532 000 0001" → "905320000001"
 *  "532 000 00 01"    → "905320000001"
 * Geçersizse null döner.
 */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('0090')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = '9' + d; // 0532... → 90532...
  if (d.length === 10 && d.startsWith('5')) d = '90' + d;
  if (/^90\d{10}$/.test(d)) return d;
  return null;
}

/** "905320000001" → "0532 000 00 01" (ekranda gösterim için) */
export function formatPhone(normalized: string): string {
  if (!/^90\d{10}$/.test(normalized)) return normalized;
  const n = '0' + normalized.slice(2);
  return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7, 9)} ${n.slice(9)}`;
}
