import type { Fuel as FuelType } from './types';
import { FUEL_LABELS } from './types';
import { isValidPlate, normalizePlate } from '../lib/plate';

export interface OcrSatiri { metin: string; kutu: { sol: number; ust: number; sag: number; alt: number } }
export interface OcrSonucu { metin: string; satirlar: OcrSatiri[] }
export type Guven = 'yuksek' | 'dusuk';
export interface OkunanAlan<T> { deger: T | null; ham: string | null; guven: Guven }
export interface RuhsatBilgisi {
  plaka: OkunanAlan<string>;
  marka: OkunanAlan<string>;
  model: OkunanAlan<string>;
  yil: OkunanAlan<number>;
  sasiNo: OkunanAlan<string>;
  motorNo: OkunanAlan<string>;
  yakit: OkunanAlan<FuelType>;
  renk: OkunanAlan<string>;
  motorHacmi: OkunanAlan<string>;
}

// Kişisel alanlar yalnızca sınır olarak tanınır. Yerleşim gerçek belgeyle doğrulanacak.
const RUHSAT_ALANLARI = [
  ['plaka', 'A', 'PLAKA'], ['atla', 'B', 'İLK TESCİL TARİHİ'],
  ['marka', 'D.1', 'MARKASI'], ['atla', 'D.2', 'TİPİ'], ['model', 'D.3', 'TİCARİ ADI'],
  ['yil', 'D.4', 'MODEL YILI'], ['atla', 'D.5', 'CİNSİ'],
  ['sasiNo', 'E', 'ŞASE NO', 'ŞASİ NO'], ['motorNo', 'P.5', 'MOTOR NO'],
  ['motorHacmi', 'P.1', 'SİLİNDİR HACMİ'], ['yakit', 'P.3', 'YAKIT CİNSİ'], ['renk', 'R', 'RENGİ'],
  ['sahip', 'C.1.1', 'SOYADI', 'TİCARİ UNVAN'], ['sahip', 'C.1.2', 'ADI'],
  ['sahip', 'C.1.3', 'ADRES'], ['sahip', 'Y.1', 'TC KİMLİK', 'VERGİ NO'],
] as const;

function sade(s: string) {
  return s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const desenler = RUHSAT_ALANLARI.map(([alan, kod, ...etiketler]) => {
  const k = kod.replaceAll('.', '\\s*\\.\\s*');
  const e = '(?:' + etiketler.map(sade).join('|') + ')';
  const ayir = '[\\s:.)-]*';
  const kodDeseni = '\\(?\\s*' + k + '(?=$|[\\s:.)-])';
  return {
    alan,
    baslik: new RegExp('^(?:' + kodDeseni + '(?:' + ayir + e + ')?|' + e + ')(?=$|[\\s:.)-])' + ayir),
    sinir: new RegExp('(?:^|\\s)(?:' + kodDeseni + '|' + e + '(?=$|[\\s:.)-]))'),
  };
});

function degerleriBul(ocr: OcrSonucu) {
  const satirlar = ocr.satirlar.length
    ? [...ocr.satirlar].sort((a, b) => a.kutu.ust - b.kutu.ust || a.kutu.sol - b.kutu.sol)
    : ocr.metin.split(/\r?\n/).map((metin, i) => ({ metin, kutu: { sol: 0, sag: 0, ust: i, alt: i + 1 } }));
  const bulunan: Partial<Record<keyof RuhsatBilgisi, string>> = {};
  const yedek: string[] = [];
  // Yan yana sütunlarda bir sahip başlığı diğer sütundaki değerle eşleşmemeli.
  type Baslik = { alan: typeof desenler[number]['alan']; kutu: OcrSatiri['kutu']; bos: boolean };
  const sutunlar: Baslik[] = [];
  for (const satir of satirlar) {
    const metin = satir.metin.trim().replace(/\s+/g, ' ');
    if (!metin) continue;
    const duz = sade(metin);
    const baslik = desenler.find(d => d.baslik.test(duz));
    const { kutu } = satir;
    const son = sutunlar[0];
    const solda = son && kutu.ust < son.kutu.alt && kutu.sol >= son.kutu.sag;
    const ustte = sutunlar.find(s => kutu.sol >= s.kutu.sol && kutu.sol <= s.kutu.sag);
    const yakin = solda ? son : ustte;
    const kalan = baslik ? metin.slice(duz.match(baslik.baslik)![0].length) : metin;
    if (baslik?.alan === 'sahip' || desenler.some(d => d.alan === 'sahip' && d.sinir.test(sade(kalan)))) {
      sutunlar.unshift({ alan: 'sahip', kutu, bos: false });
      continue;
    }
    if (!baslik && (yakin?.alan === 'sahip' || (!yakin && son?.alan === 'sahip'))) continue;
    const alan = baslik?.alan ?? (yakin?.bos ? yakin.alan : undefined);
    if (baslik) sutunlar.unshift({ alan: baslik.alan, kutu, bos: !kalan });
    else if (yakin) yakin.bos = false;
    if (!kalan || alan === 'atla' || alan === 'sahip' || /\d{11}/.test(kalan.replace(/[\s.-]/g, ''))) continue;
    if (!alan) {
      yedek.push(kalan);
    } else {
      bulunan[alan] ??= kalan;
    }
  }
  return { bulunan, yedek };
}

export function ruhsatAyristir(ocr: OcrSonucu, bugun: Date): RuhsatBilgisi {
  const { bulunan: b, yedek } = degerleriBul(ocr);
  function oku<T>(ham: string | undefined, deger: T | null, kesin = true): OkunanAlan<T> {
    return { ham: ham ?? null, deger, guven: deger !== null && kesin ? 'yuksek' : 'dusuk' };
  }
  const plaka = b.plaka ?? yedek.find(s => isValidPlate(normalizePlate(s)));
  const p = normalizePlate(plaka ?? '');
  const sasi = b.sasiNo ?? yedek.find(s => /^[A-Z0-9]{17}$/i.test(s) && /\d/.test(s));
  const kod = (sasi ?? '').toUpperCase().replace(/\s/g, '');
  const vin = kod.replace(/I/g, '1').replace(/[OQ]/g, '0');
  const yil = Number(b.yil);
  const hacim = b.motorHacmi?.match(/^(\d{2,5})(?:\s*cm[³3])?$/i)?.[1];
  const yakit = sade(b.yakit ?? '');
  const tur = yakit === 'MAZOT' ? 'dizel' :
    (Object.keys(FUEL_LABELS) as FuelType[]).find(k => sade(FUEL_LABELS[k]) === yakit);
  return {
    plaka: oku(plaka, isValidPlate(p) ? p : null, !!b.plaka),
    marka: oku(b.marka, b.marka ?? null),
    model: oku(b.model, b.model ?? null),
    yil: oku(b.yil, /^\d{4}$/.test(b.yil ?? '') && yil >= 1950 && yil <= bugun.getFullYear() + 1 ? yil : null),
    sasiNo: oku(sasi, /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : null, !!b.sasiNo && kod === vin),
    motorNo: oku(b.motorNo, b.motorNo ?? null),
    yakit: oku(b.yakit, tur ?? null),
    renk: oku(b.renk, b.renk ?? null),
    motorHacmi: oku(b.motorHacmi, hacim && +hacim >= 50 && +hacim <= 10000 ? String(+hacim) : null),
  };
}

export function okunanAlanSayisi(b: RuhsatBilgisi): number {
  return Object.values(b).filter(a => a.deger !== null).length;
}

export type AracFormAlani = 'plate' | 'brand' | 'model' | 'year' | 'vin' | 'engineNo' | 'fuel' | 'color' | 'engineSize';
export interface AlanOnerisi {
  alan: AracFormAlani;
  mevcut: string | null;
  okunan: string;
  guven: Guven;
  varsayilanSecili: boolean;
}

export const formAlanlari: Record<AracFormAlani, keyof RuhsatBilgisi> = {
  plate: 'plaka', brand: 'marka', model: 'model', year: 'yil', vin: 'sasiNo',
  engineNo: 'motorNo', fuel: 'yakit', color: 'renk', engineSize: 'motorHacmi',
};

export function ruhsatOnerileri(
  b: RuhsatBilgisi,
  mevcut: Partial<Record<AracFormAlani, string | number | null>>,
): { oneriler: AlanOnerisi[]; plakaFarkli: boolean } {
  const oneriler: AlanOnerisi[] = [];
  let plakaFarkli = false;
  for (const alan of Object.keys(formAlanlari) as AracFormAlani[]) {
    const { deger, guven } = b[formAlanlari[alan]];
    if (deger === null) continue;
    const eski = String(mevcut[alan] ?? '').trim() || null;
    const okunan = String(deger);
    if (eski && alan === 'plate') {
      plakaFarkli = normalizePlate(eski) !== okunan;
      continue;
    }
    if (eski && sade(eski) === sade(okunan)) continue;
    oneriler.push({ alan, mevcut: eski, okunan, guven, varsayilanSecili: !eski });
  }
  return { oneriler, plakaFarkli };
}
