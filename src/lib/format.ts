import type { Kurus } from '../domain/types';

/**
 * Kuruşu "4.500 ₺" biçiminde gösterir. Kuruş kısmı sıfırsa yazılmaz,
 * değilse "4.500,50 ₺" olur.
 *
 * Intl'in tr-TR para biçimi "₺4.500,00" verdiği için sayıyı kendimiz
 * biçimlendirip sembolü sona ekliyoruz.
 */
export function formatMoney(kurus: Kurus): string {
  const negative = kurus < 0;
  const abs = Math.abs(kurus);
  const lira = Math.floor(abs / 100);
  const k = abs % 100;
  const liraStr = lira.toLocaleString('tr-TR');
  const body = k === 0 ? liraStr : `${liraStr},${String(k).padStart(2, '0')}`;
  return `${negative ? '-' : ''}${body} ₺`;
}

/**
 * Kullanıcının yazdığı tutarı kuruşa çevirir. Ondalık sayı (float)
 * aritmetiği yapmamak için metni parçalayarak çalışır.
 *  "4500"     → 450000
 *  "4.500"    → 450000   (binlik ayırıcı)
 *  "4500,5"   → 450050
 *  "4.500,75" → 450075
 * Geçersizse null.
 */
export function parseMoney(input: string): Kurus | null {
  const s = input.replace(/\s|₺/g, '');
  if (s === '') return null;
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const lira = Number(m[1].replace(/\./g, ''));
  const kurus = m[2] ? Number(m[2].padEnd(2, '0')) : 0;
  return lira * 100 + kurus;
}

/** Kuruşu form alanına yazılacak metne çevirir: 450050 → "4500,50" */
export function kurusToInput(kurus: Kurus): string {
  const lira = Math.floor(kurus / 100);
  const k = kurus % 100;
  return k === 0 ? String(lira) : `${lira},${String(k).padStart(2, '0')}`;
}

const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });

export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}
export function formatShortDate(iso: string): string {
  return shortFmt.format(new Date(iso));
}
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${shortFmt.format(d)} ${timeFmt.format(d)}`;
}
