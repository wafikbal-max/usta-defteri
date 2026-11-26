/**
 * Türk plakası yardımcıları.
 *
 * Plaka biçimi: 2 haneli il kodu + 1-3 harf + 2-4 rakam.
 * Örnek: "34 ABC 123", "06 A 1234", "35 AB 12".
 */

/**
 * Kullanıcının yazdığı plakayı veritabanında saklanacak biçime çevirir.
 * "34 abc 123" → "34ABC123"
 *
 * toLocaleUpperCase('tr-TR') kullanıyoruz: düz toUpperCase() "i" harfini
 * "I" yapar, Türkçede doğrusu "İ". Plakada Türkçe karakter olmasa da usta
 * klavyeden "i" yazabilir. Sonra İ→I, Ö→O gibi plakada geçmeyen harfleri
 * Latin karşılıklarına çeviriyoruz ki "34 abi 12" ile "34ABI12" aynı araç olsun.
 */
export function normalizePlate(input: string): string {
  const upper = input.toLocaleUpperCase('tr-TR');
  const latin = upper
    .replace(/İ/g, 'I')
    .replace(/Ö/g, 'O')
    .replace(/Ü/g, 'U')
    .replace(/Ş/g, 'S')
    .replace(/Ç/g, 'C')
    .replace(/Ğ/g, 'G');
  return latin.replace(/[^A-Z0-9]/g, '');
}

const PLATE_RE = /^(\d{2})([A-Z]{1,3})(\d{2,5})$/;

/** Normalize plakanın geçerli bir Türk plakası olup olmadığı */
export function isValidPlate(normalized: string): boolean {
  const m = PLATE_RE.exec(normalized);
  if (!m) return false;
  const il = Number(m[1]);
  return il >= 1 && il <= 81;
}

/**
 * Normalize plakayı ekranda gösterilecek biçime çevirir.
 * "34ABC123" → "34 ABC 123"
 * Kalıba uymuyorsa olduğu gibi döner (yarım yazılmış arama metni gibi).
 */
export function formatPlate(normalized: string): string {
  const m = PLATE_RE.exec(normalized);
  if (!m) return normalized;
  return `${m[1]} ${m[2]} ${m[3]}`;
}
