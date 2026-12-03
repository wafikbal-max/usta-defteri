/**
 * Talep ve randevu iş kuralları (saf fonksiyonlar). Veri katmanının tiplerini bilmez;
 * ihtiyaç duyduğu alanları kendi küçük tipleriyle tanımlar.
 */
import { addDays } from '../lib/date';
import { formatMoney } from '../lib/format';
import type { Kurus } from './types';

export type TalepDurumu = 'yeni' | 'cevaplandi' | 'randevu_alindi' | 'kapandi' | 'is_emrine_dondu' | 'iptal';
export type TalepTuru = 'ariza' | 'genel_soru';
export type CevapTuru = 'net' | 'yaklasik' | 'randevu';
export type Aralik = 'sabah' | 'ogle';
export type RandevuDurumu = 'istendi' | 'onaylandi' | 'baska_zaman_onerildi' | 'geldi' | 'gelmedi' | 'iptal';

export const TALEP_DURUM_ETIKETLERI: Record<TalepDurumu, string> = {
  yeni: 'Yeni',
  cevaplandi: 'Cevaplandı',
  randevu_alindi: 'Randevu alındı',
  kapandi: 'Kapandı',
  is_emrine_dondu: 'İş emrine döndü',
  iptal: 'İptal',
};

export const ARALIK_ETIKETLERI: Record<Aralik, string> = { sabah: 'Sabah', ogle: 'Öğleden sonra' };

export const RANDEVU_DURUM_ETIKETLERI: Record<RandevuDurumu, string> = {
  istendi: 'İstendi',
  onaylandi: 'Onaylandı',
  baska_zaman_onerildi: 'Başka zaman önerildi',
  geldi: 'Geldi',
  gelmedi: 'Gelmedi',
  iptal: 'İptal',
};

/** Ustanın cevap formu girdisi (tutarlar KDV dahil kuruş) */
export interface CevapGirdisi {
  tur: CevapTuru;
  tutar?: Kurus;
  altTutar?: Kurus;
  ustTutar?: Kurus;
  not?: string;
  onerilenGun?: string; // YYYY-MM-DD
  onerilenAralik?: Aralik;
}

/** "4.500 ₺" — kuruşsuz tutarda kuruş yazılmaz (formatMoney ile aynı) */
const tl = (k: Kurus | undefined | null) => formatMoney(k ?? 0);

/**
 * Cevabın tek satırlık metni. SQL talep_cevabini_kabul_et'in müşteriye kanıt olarak yazdığı ifadelerle aynı dil.
 */
export function cevapOzeti(c: { tur: CevapTuru; tutar?: Kurus | null; altTutar?: Kurus | null; ustTutar?: Kurus | null }): string {
  switch (c.tur) {
    case 'net':
      return `${tl(c.tutar)} (KDV dahil)`;
    case 'yaklasik':
      return `Yaklaşık ${tl(c.altTutar).replace(' ₺', '')} – ${tl(c.ustTutar)} (KDV dahil; araç görülünce netleşir)`;
    case 'randevu':
      return 'Fiyat araç görüldükten sonra verilecek';
  }
}

/** Geçerli cevap: en son yazılan cevap (eskisi kabul edilemez) */
export function gecerliCevap<T extends { olusturma: string }>(cevaplar: T[]): T | null {
  let son: T | null = null;
  for (const c of cevaplar) if (!son || c.olusturma > son.olusturma) son = c;
  return son;
}

/** Doluluk listesinden gün gün seçilebilir aralıklar (true = seçilebilir); ikisi de dolu gün listede kalır */
export function gunSecenekleri(doluluk: { gun: string; aralik: Aralik; dolu: boolean }[]): { gun: string; sabah: boolean; ogle: boolean }[] {
  const gunler = new Map<string, { gun: string; sabah: boolean; ogle: boolean }>();
  for (const d of doluluk) {
    const g = gunler.get(d.gun) ?? { gun: d.gun, sabah: false, ogle: false };
    g[d.aralik] = !d.dolu;
    gunler.set(d.gun, g);
  }
  return [...gunler.values()].sort((a, b) => a.gun.localeCompare(b.gun));
}

/**
 * Talepte hangi eylemlerin görüneceği (SQL kurallarıyla aynı):
 *  - cevap: yalnız yeni | cevaplandi (talep_cevapla)
 *  - iş emrine çevir: yalnız arıza talebi, açık durumda (talepten_is_emri_ac)
 *  - kapat: cevaplandi | randevu_alindi (talep_kapat)
 *  - iptal: açık durumda (iş emrine dönmüş, kapanmış ya da iptal talepte değil)
 */
export function talepEylemleri(t: { tur: TalepTuru; durum: TalepDurumu }): {
  cevapla: boolean;
  isEmrineCevir: boolean;
  kapat: boolean;
  iptal: boolean;
} {
  const acik = t.durum === 'yeni' || t.durum === 'cevaplandi' || t.durum === 'randevu_alindi';
  return {
    cevapla: t.durum === 'yeni' || t.durum === 'cevaplandi',
    isEmrineCevir: acik && t.tur === 'ariza',
    kapat: t.durum === 'cevaplandi' || t.durum === 'randevu_alindi',
    iptal: acik,
  };
}

/** Günün içinde bulunduğu hafta, Pazartesi–Pazar (yerel gün anahtarı) */
export function haftaAraligi(gun: string): { baslangic: string; bitis: string } {
  const [y, m, d] = gun.split('-').map(Number);
  const haftaGunu = new Date(y, m - 1, d).getDay(); // 0 = Pazar
  const baslangic = addDays(gun, -((haftaGunu + 6) % 7));
  return { baslangic, bitis: addDays(baslangic, 6) };
}

/** Randevuları güne (artan) ve aralığa göre gruplar; sıra içinde gelen sıra korunur */
export function randevulariGrupla<T extends { randevu: { gun: string; aralik: Aralik } }>(r: T[]): { gun: string; sabah: T[]; ogle: T[] }[] {
  const gunler = new Map<string, { gun: string; sabah: T[]; ogle: T[] }>();
  for (const x of r) {
    const g = gunler.get(x.randevu.gun) ?? { gun: x.randevu.gun, sabah: [], ogle: [] };
    g[x.randevu.aralik].push(x);
    gunler.set(x.randevu.gun, g);
  }
  return [...gunler.values()].sort((a, b) => a.gun.localeCompare(b.gun));
}

/**
 * Randevu kartında hangi eylemler görünür (SQL randevu_* kurallarıyla aynı):
 *  - istendi: onayla, başka zaman öner, iptal
 *  - onaylandi: geldi, öner, iptal; "gelmedi" yalnız günü geçmişse ya da bugünse (gunGecti)
 *  - baska_zaman_onerildi: yalnız iptal (müşterinin cevabı beklenir)
 */
export function randevuEylemleri(
  d: RandevuDurumu,
  gunGecti: boolean,
): { onayla: boolean; oner: boolean; geldi: boolean; gelmedi: boolean; iptal: boolean } {
  return {
    onayla: d === 'istendi',
    oner: d === 'istendi' || d === 'onaylandi',
    geldi: d === 'onaylandi',
    gelmedi: d === 'onaylandi' && gunGecti,
    iptal: d === 'istendi' || d === 'onaylandi' || d === 'baska_zaman_onerildi',
  };
}

/** Ücretsiz depolama sınırı (Supabase Storage, 1 GB) */
export const MEDYA_ALANI_MB = 1024;

/** "Fotoğraf/video alanı" satırı: kullanılan MB (yukarı yuvarlanmış), yüzde ve %80'i geçince uyarı */
export function medyaAlaniOzeti(bayt: number): { mb: number; yuzde: number; uyari: boolean } {
  const mb = Math.ceil(bayt / (1024 * 1024));
  const yuzde = Math.min(100, Math.round((bayt / (MEDYA_ALANI_MB * 1024 * 1024)) * 100));
  return { mb, yuzde, uyari: bayt > MEDYA_ALANI_MB * 1024 * 1024 * 0.8 };
}
