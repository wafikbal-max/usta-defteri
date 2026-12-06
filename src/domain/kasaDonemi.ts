/**
 * Kasa dönem özeti: gün, hafta (pazartesi–pazar), ay ve tüm zamanlar.
 * Saf fonksiyonlar; gün anahtarı "2026-12-06" biçimindedir.
 */
import { addDays, dayKey } from '../lib/date';
import { summarizeEntries, type DaySummary } from './cash';
import type { CashCategory, CashEntry, Kurus, PaymentMethod } from './types';

export type Donem = 'gun' | 'hafta' | 'ay' | 'tumu';

export interface DonemAraligi {
  /** null: en baştan (tüm zamanlar) */
  baslangic: string | null;
  bitis: string;
}

/** Sunucunun (ya da cihazın) yön + yöntem + kategoriye göre topladığı tutar */
export interface KasaToplami {
  direction: CashEntry['direction'];
  method: PaymentMethod;
  category: CashCategory;
  amount: Kurus;
  count: number;
}

export interface DonemOzeti {
  summary: DaySummary;
  /** Gider kategorileri, büyükten küçüğe */
  giderler: { category: CashCategory; amount: Kurus }[];
  hareketSayisi: number;
}

const parcala = (gun: string) => gun.split('-').map(Number) as [number, number, number];

/** Seçilen günü içeren dönemin ilk ve son günü. Tüm zamanlar: başlangıç yok, bitiş bugün. */
export function donemAraligi(donem: Donem, gun: string, bugun: string = dayKey()): DonemAraligi {
  if (donem === 'gun') return { baslangic: gun, bitis: gun };
  if (donem === 'tumu') return { baslangic: null, bitis: bugun };
  const [y, m, d] = parcala(gun);
  if (donem === 'hafta') {
    const haftaninGunu = (new Date(y, m - 1, d).getDay() + 6) % 7; // pazartesi = 0
    const baslangic = addDays(gun, -haftaninGunu);
    return { baslangic, bitis: addDays(baslangic, 6) };
  }
  return { baslangic: dayKey(new Date(y, m - 1, 1)), bitis: dayKey(new Date(y, m, 0)) };
}

/** Önceki / sonraki döneme geçiş: gün ±1, hafta ±7, ay ±1 ay (ayın 1'i). Tüm zamanlarda değişmez. */
export function donemKaydir(donem: Donem, gun: string, yon: 1 | -1): string {
  if (donem === 'gun') return addDays(gun, yon);
  if (donem === 'hafta') return addDays(gun, 7 * yon);
  if (donem === 'ay') {
    const [y, m] = parcala(gun);
    return dayKey(new Date(y, m - 1 + yon, 1));
  }
  return gun;
}

/** Dönem bugünü ya da sonrasını kapsıyorsa ileri gidilmez */
export function sonrakiDonemVarMi(donem: Donem, gun: string, bugun: string = dayKey()): boolean {
  if (donem === 'tumu') return false;
  return donemAraligi(donem, gun, bugun).bitis < bugun;
}

/** Toplamlardan dönem özeti: tahsilat, gider, net, yönteme göre ve gider kategorileri */
export function donemOzeti(toplamlar: KasaToplami[]): DonemOzeti {
  const summary = summarizeEntries(
    toplamlar.map((t) => ({ direction: t.direction, method: t.method, amount: t.amount })),
  );
  const kategori = new Map<CashCategory, Kurus>();
  let hareketSayisi = 0;
  for (const t of toplamlar) {
    hareketSayisi += t.count;
    if (t.direction === 'cikis') kategori.set(t.category, (kategori.get(t.category) ?? 0) + t.amount);
  }
  const giderler = [...kategori].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
  return { summary, giderler, hareketSayisi };
}

/** Hareketleri yön + yöntem + kategoriye göre toplar (cihaz içi repo için; sunucu aynısını SQL'de yapar) */
export function kasaToplamlari(entries: Pick<CashEntry, 'direction' | 'method' | 'category' | 'amount'>[]): KasaToplami[] {
  const gruplar = new Map<string, KasaToplami>();
  for (const e of entries) {
    const anahtar = `${e.direction}|${e.method}|${e.category}`;
    const g = gruplar.get(anahtar) ?? { direction: e.direction, method: e.method, category: e.category, amount: 0, count: 0 };
    g.amount += e.amount;
    g.count += 1;
    gruplar.set(anahtar, g);
  }
  return [...gruplar.values()];
}

const AYLAR = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' });
const GUN_AY = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });

/** Başlık: "Aralık 2026", "30 Kasım – 6 Aralık", "Tüm zamanlar" (gün başlığını ekran kendisi yazar) */
export function donemBasligi(donem: Donem, gun: string): string {
  if (donem === 'tumu') return 'Tüm zamanlar';
  const [y, m, d] = parcala(gun);
  if (donem === 'ay') return AYLAR.format(new Date(y, m - 1, d));
  const { baslangic, bitis } = donemAraligi(donem, gun);
  const tarih = (k: string) => {
    const [yy, mm, dd] = parcala(k);
    return new Date(yy, mm - 1, dd);
  };
  return `${GUN_AY.format(tarih(baslangic ?? gun))} – ${GUN_AY.format(tarih(bitis))}`;
}
