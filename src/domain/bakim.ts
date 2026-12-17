/**
 * Bakım ve muayene takibi: sonraki bakım hesabı, tahmini km, durum ve "Yaklaşanlar" listesi.
 * Saf fonksiyonlar; arayüzden ve veritabanından bağımsız.
 */
import { addDays, gunAyYil } from '../lib/date';
import { formatPlate } from '../lib/plate';
import { bitisDurumu } from './arac';
import type { ID, ISODate } from './types';

export type BakimTuru =
  | 'yag'
  | 'hava_filtresi'
  | 'polen_filtresi'
  | 'yakit_filtresi'
  | 'triger'
  | 'fren_hidroligi'
  | 'antifriz'
  | 'diger';

/** Varsayılan aralıklar: km ya da ay (hangisi önce gelirse). null = o ölçü kullanılmaz. */
export const BAKIM_TURLERI: Record<BakimTuru, { ad: string; km: number | null; ay: number | null }> = {
  yag: { ad: 'Yağ ve yağ filtresi', km: 10000, ay: 12 },
  hava_filtresi: { ad: 'Hava filtresi', km: 15000, ay: 12 },
  polen_filtresi: { ad: 'Polen filtresi', km: 15000, ay: 12 },
  yakit_filtresi: { ad: 'Yakıt filtresi', km: 30000, ay: 24 },
  triger: { ad: 'Triger seti', km: 90000, ay: 60 },
  fren_hidroligi: { ad: 'Fren hidroliği', km: null, ay: 24 },
  antifriz: { ad: 'Antifriz', km: null, ay: 24 },
  diger: { ad: 'Diğer', km: null, ay: null },
};

export const BAKIM_TUR_LISTESI = Object.keys(BAKIM_TURLERI) as BakimTuru[];

export interface Bakim {
  id: ID;
  shopId: ID;
  createdAt: ISODate;
  updatedAt: ISODate;
  aracId: ID;
  tur: BakimTuru;
  /** Yalnız "diger" türünde: ustanın yazdığı ad */
  ad?: string;
  /** YYYY-MM-DD */
  yapilanTarih: string;
  yapilanKm?: number;
  sonrakiKm?: number;
  /** YYYY-MM-DD */
  sonrakiTarih?: string;
  isEmriId?: ID;
  not?: string;
}

/** Usta bir "bakım" işaretlediğinde düşülen kayıt: aynı dönem için tekrar sorulmaz */
export interface Hatirlatma {
  id: ID;
  shopId: ID;
  createdAt: ISODate;
  updatedAt: ISODate;
  aracId: ID;
  /** 'muayene' | 'sigorta' | 'kasko' | 'bakim:<tur>' */
  konu: string;
  /** Dönemin kimliği: belge için bitiş tarihi, bakım için bakım kaydının id'si */
  hedef: string;
}

export function bakimAdi(b: Pick<Bakim, 'tur' | 'ad'>): string {
  return b.tur === 'diger' ? b.ad?.trim() || BAKIM_TURLERI.diger.ad : BAKIM_TURLERI[b.tur].ad;
}

/** YYYY-MM-DD'ye ay ekler; ay sonu taşarsa ayın son gününe çeker (31 Ocak + 1 ay = 28/29 Şubat) */
export function ayEkle(tarih: string, ay: number): string {
  const [y, m, d] = tarih.split('-').map(Number);
  const hedefAy = m - 1 + ay;
  const sonGun = new Date(Date.UTC(y, hedefAy + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, hedefAy, Math.min(d, sonGun))).toISOString().slice(0, 10);
}

/** Varsayılan aralıkla sonraki bakım (km yoksa yalnız tarih) */
export function sonrakiBakim(tur: BakimTuru, yapilanTarih: string, yapilanKm?: number): { sonrakiKm?: number; sonrakiTarih?: string } {
  const a = BAKIM_TURLERI[tur];
  return {
    sonrakiKm: a.km !== null && typeof yapilanKm === 'number' ? yapilanKm + a.km : undefined,
    sonrakiTarih: a.ay !== null ? ayEkle(yapilanTarih, a.ay) : undefined,
  };
}

export interface KmNoktasi {
  /** YYYY-MM-DD */
  tarih: string;
  km: number;
}

const gunFarki = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * Tahmini güncel km. En az 30 gün arayla iki okuma varsa günlük ortalamayla bugüne taşır;
 * yoksa son okuma. Km geri gitmez: sonuç bilinen en yüksek okumanın ve `altSinir`in altına düşmez. Hiç bilgi yoksa null.
 * `altSinir`: tarihi belli olmayan km (araç kaydındaki km; kaydın güncellenme zamanı km'nin ölçüldüğü gün değildir).
 * Yalnız en eski, en yeni ve en yüksek okuma kullanılır; Supabase (`arac_km_ozeti`) aynı kuralla hesaplar.
 */
export function tahminiKm(noktalar: KmNoktasi[], bugun: string, altSinir?: number): number | null {
  const s = noktalar.filter((n) => Number.isFinite(n.km) && n.km >= 0).sort((a, b) => a.tarih.localeCompare(b.tarih) || a.km - b.km);
  const taban = typeof altSinir === 'number' && altSinir >= 0 ? altSinir : null;
  if (!s.length) return taban;
  const son = s[s.length - 1];
  const ilk = s[0];
  const enYuksek = Math.max(...s.map((n) => n.km), taban ?? 0);
  const gun = gunFarki(ilk.tarih, son.tarih);
  if (gun < 30 || son.km <= ilk.km) return enYuksek;
  const gunluk = (son.km - ilk.km) / gun;
  return Math.max(enYuksek, Math.round(son.km + gunluk * Math.max(0, gunFarki(son.tarih, bugun))));
}

/** Her bakım türünün en yeni kaydı ("diger" adına göre ayrı) */
export function sonBakimlar(bakimlar: Bakim[]): Bakim[] {
  const enYeni = new Map<string, Bakim>();
  for (const b of bakimlar) {
    const anahtar = b.tur === 'diger' ? `diger:${bakimAdi(b).toLocaleLowerCase('tr-TR')}` : b.tur;
    const eski = enYeni.get(anahtar);
    if (!eski || b.yapilanTarih > eski.yapilanTarih || (b.yapilanTarih === eski.yapilanTarih && b.createdAt > eski.createdAt)) {
      enYeni.set(anahtar, b);
    }
  }
  return [...enYeni.values()].sort((a, b) => BAKIM_TUR_LISTESI.indexOf(a.tur) - BAKIM_TUR_LISTESI.indexOf(b.tur));
}

export type TakipDurumu = 'gecti' | 'yaklasti' | 'tamam' | 'yok';

/** Bu kadar km kala bakım "yaklaştı" sayılır */
export const YAKLASTI_KM = 1000;

export interface BakimDurumu {
  durum: TakipDurumu;
  /** Sonraki tarihe kalan gün (geçtiyse eksi) */
  kalanGun?: number;
  /** Tahmini km'ye göre kalan km (geçtiyse eksi) */
  kalanKm?: number;
}

const SIRA: Record<TakipDurumu, number> = { gecti: 0, yaklasti: 1, tamam: 2, yok: 3 };
const kotu = (a: TakipDurumu, b: TakipDurumu) => (SIRA[a] <= SIRA[b] ? a : b);

/** Bakımın durumu: km ve tarihten hangisi önce gelirse o geçerli */
export function bakimDurumu(b: Pick<Bakim, 'sonrakiKm' | 'sonrakiTarih'>, km: number | null, bugun: string): BakimDurumu {
  let durum: TakipDurumu = 'yok';
  const sonuc: BakimDurumu = { durum };
  if (b.sonrakiTarih) {
    durum = kotu(durum, bitisDurumu(b.sonrakiTarih, bugun));
    sonuc.kalanGun = gunFarki(bugun, b.sonrakiTarih);
  }
  if (typeof b.sonrakiKm === 'number' && km !== null) {
    const kalan = b.sonrakiKm - km;
    durum = kotu(durum, kalan <= 0 ? 'gecti' : kalan <= YAKLASTI_KM ? 'yaklasti' : 'tamam');
    sonuc.kalanKm = kalan;
  }
  sonuc.durum = durum;
  return sonuc;
}

// ---------- Yaklaşanlar ----------

export interface YaklasanKaynagi {
  arac: { id: ID; plate: string; brand: string; model: string; inspectionUntil?: string; insuranceUntil?: string; cascoUntil?: string };
  sahip: { id: ID; name: string; phone: string; whatsappConsent: boolean } | null;
  /** Her türün en yeni kaydı yeterli; fazlası sonBakimlar ile süzülür */
  bakimlar: Bakim[];
  kmNoktalari: KmNoktasi[];
  /** Tarihsiz bilinen en yüksek km (araç kaydı) */
  kmAltSinir?: number;
  hatirlatmalar: Pick<Hatirlatma, 'konu' | 'hedef' | 'createdAt'>[];
}

export interface YaklasanSatir {
  aracId: ID;
  plaka: string;
  aracAdi: string;
  sahip: YaklasanKaynagi['sahip'];
  konu: string;
  konuAdi: string;
  hedef: string;
  durum: 'gecti' | 'yaklasti';
  hedefTarih?: string;
  hedefKm?: number;
  kalanGun?: number;
  kalanKm?: number;
  /** Son hatırlatma zamanı (ISO); bu dönem için hatırlatılmadıysa null */
  hatirlatildi: ISODate | null;
}

/** "Yaklaşanlar" listesi bu kadar gün ilerisine bakar (bitisDurumu ile aynı) */
export const YAKLASAN_GUN = 30;

export function yaklasanSiniri(bugun: string): string {
  return addDays(bugun, YAKLASAN_GUN);
}

const BELGELER = [
  { konu: 'muayene', ad: 'Muayene', alan: 'inspectionUntil' },
  { konu: 'sigorta', ad: 'Trafik sigortası', alan: 'insuranceUntil' },
  { konu: 'kasko', ad: 'Kasko', alan: 'cascoUntil' },
] as const;

/** Geçmiş ya da 30 gün / 1.000 km içinde olan muayene, sigorta, kasko ve bakımlar; önce geçenler, sonra en yakını */
export function yaklasanlariKur(kaynaklar: YaklasanKaynagi[], bugun: string): YaklasanSatir[] {
  const satirlar: YaklasanSatir[] = [];
  for (const k of kaynaklar) {
    const ortak = {
      aracId: k.arac.id,
      plaka: k.arac.plate,
      aracAdi: [k.arac.brand, k.arac.model].filter(Boolean).join(' '),
      sahip: k.sahip,
    };
    const hatirlatildi = (konu: string, hedef: string) =>
      k.hatirlatmalar
        .filter((h) => h.konu === konu && h.hedef === hedef)
        .map((h) => h.createdAt)
        .sort()
        .pop() ?? null;

    for (const b of BELGELER) {
      const tarih = k.arac[b.alan];
      if (!tarih) continue;
      const durum = bitisDurumu(tarih, bugun);
      if (durum !== 'gecti' && durum !== 'yaklasti') continue;
      satirlar.push({
        ...ortak,
        konu: b.konu,
        konuAdi: b.ad,
        hedef: tarih,
        durum,
        hedefTarih: tarih,
        kalanGun: gunFarki(bugun, tarih),
        hatirlatildi: hatirlatildi(b.konu, tarih),
      });
    }

    const km = tahminiKm(k.kmNoktalari, bugun, k.kmAltSinir);
    for (const b of sonBakimlar(k.bakimlar)) {
      const d = bakimDurumu(b, km, bugun);
      if (d.durum !== 'gecti' && d.durum !== 'yaklasti') continue;
      const konu = `bakim:${b.tur}`;
      satirlar.push({
        ...ortak,
        konu,
        konuAdi: bakimAdi(b),
        hedef: b.id,
        durum: d.durum,
        hedefTarih: b.sonrakiTarih,
        hedefKm: b.sonrakiKm,
        kalanGun: d.kalanGun,
        kalanKm: d.kalanKm,
        hatirlatildi: hatirlatildi(konu, b.id),
      });
    }
  }
  const yakinlik = (s: YaklasanSatir) => Math.min(s.kalanGun ?? Infinity, s.kalanKm !== undefined ? s.kalanKm / 50 : Infinity);
  return satirlar.sort((a, b) => SIRA[a.durum] - SIRA[b.durum] || yakinlik(a) - yakinlik(b) || a.plaka.localeCompare(b.plaka));
}

/** WhatsApp hatırlatma metni (müşteri adı yoksa selamsız başlar) */
export function hatirlatmaMesaji(s: YaklasanSatir, dukkanAdi: string): string {
  const selam = s.sahip?.name ? `Merhaba ${s.sahip.name}, ` : 'Merhaba, ';
  const plaka = formatPlate(s.plaka);
  let govde: string;
  if (s.konu.startsWith('bakim:')) {
    govde = `${plaka} plakalı aracınızın ${s.konuAdi.toLocaleLowerCase('tr-TR')} bakım zamanı ${s.durum === 'gecti' ? 'geçti' : 'yaklaştı'}.`;
  } else {
    const tarih = s.hedefTarih ? gunAyYil(s.hedefTarih) : '';
    const fiil = s.durum === 'gecti' ? 'bitti' : 'bitiyor';
    govde = `${plaka} plakalı aracınızın ${s.konuAdi.toLocaleLowerCase('tr-TR')} süresi ${tarih} tarihinde ${fiil}.`;
  }
  const imza = dukkanAdi.trim() ? `\n${dukkanAdi.trim()}` : '';
  return `${selam}${govde} Randevu için bize yazabilirsiniz.${imza}`;
}

/** Bakım işle formunun doğrulaması (kayıt öncesi; Dexie ve Supabase aynı kuralı kullanır) */
export interface BakimKalemiGirdisi {
  tur: BakimTuru;
  ad?: string;
  sonrakiKm?: number;
  sonrakiTarih?: string;
}

export interface BakimGirdisi {
  aracId: ID;
  yapilanTarih: string;
  yapilanKm?: number;
  not?: string;
  kalemler: BakimKalemiGirdisi[];
}

/** Katı takvim tarihi: "2026-02-31" gibi taşan günler geçersiz (Date.parse bunları sonraki aya kaydırır) */
export function gecerliTarih(t: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const [y, m, d] = t.split('-').map(Number);
  const g = new Date(Date.UTC(y, m - 1, d));
  return g.getUTCFullYear() === y && g.getUTCMonth() === m - 1 && g.getUTCDate() === d;
}

/** "Diğer" bakımın adı en fazla (SQL ile aynı) */
export const BAKIM_ADI_EN_FAZLA = 80;

/** Hatalıysa Türkçe hata metni, doğruysa null */
export function bakimGirdisiHatasi(g: BakimGirdisi, bugun: string): string | null {
  if (!g.kalemler.length) return 'En az bir bakım kalemi seçin.';
  if (!gecerliTarih(g.yapilanTarih)) return 'Bakım tarihi hatalı.';
  if (g.yapilanTarih > bugun) return 'Bakım tarihi ileri bir gün olamaz.';
  const kmGecerli = (n: number | undefined) => n === undefined || (Number.isInteger(n) && n >= 0 && n <= 3_000_000);
  if (!kmGecerli(g.yapilanKm)) return 'Km hatalı.';
  for (const k of g.kalemler) {
    if (!BAKIM_TURLERI[k.tur]) return 'Bakım türü hatalı.';
    if (k.tur === 'diger' && !k.ad?.trim()) return '"Diğer" bakımın adını yazın.';
    if (k.ad && k.ad.trim().length > BAKIM_ADI_EN_FAZLA) return `Bakım adı en fazla ${BAKIM_ADI_EN_FAZLA} karakter olabilir.`;
    if (!kmGecerli(k.sonrakiKm)) return 'Sonraki bakım km\'si hatalı.';
    if (k.sonrakiKm !== undefined && g.yapilanKm !== undefined && k.sonrakiKm <= g.yapilanKm) {
      return 'Sonraki bakım km\'si yapılan km\'den büyük olmalı.';
    }
    if (k.sonrakiTarih !== undefined && (!gecerliTarih(k.sonrakiTarih) || k.sonrakiTarih <= g.yapilanTarih)) {
      return 'Sonraki bakım tarihi bakım gününden sonra olmalı.';
    }
  }
  if (g.not && g.not.length > 500) return 'Not en fazla 500 karakter olabilir.';
  return null;
}
