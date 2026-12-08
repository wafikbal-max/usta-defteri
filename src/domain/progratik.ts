/**
 * Progratik "cari listesi" dökümünü okur ve aktarım planına çevirir (saf fonksiyonlar).
 *
 * Döküm biçimi (06.12.2026'da incelendi):
 *  - Başlıkta 43 alan var ama satırlarda ilk alan (CariTipi) yok: alanlar başlık adıyla değil SIRA ile okunur.
 *  - Unvani (kart adı) içinde tırnaksız virgül olabilir → satır 42'den fazla alana bölünür; fazlası Unvani'ye geri eklenir.
 *  - Bazı kartlar birkaç satıra bölünmüş: 42 alana ulaşana kadar ardışık satırlar birleştirilir.
 *  - Türkçe harfler bozuk (Windows-1254 metin 1252 sanılmış): ý→ı, þ→ş, ð→ğ…
 *  - Kart başına bir araç: Unvani = "PLAKA MARKA MODEL … YIL MODEL YAKIT RENK".
 * Bu sürüm yalnız geçerli telefonu olan kartları alır (kullanıcı kararı, 09.12.2026).
 */
import type { Fuel } from './types';
import { normalizePhone } from '../lib/phone';

/** Satırdaki alan sırası (CariTipi olmadan) */
const A = {
  kod: 0,
  adi: 1,
  soyadi: 2,
  unvani: 3,
  cep1: 10,
  cep2: 11,
  sabit: 12,
  ekBilgi1: 14,
  adres: 18,
  il: 22,
  ilce: 23,
} as const;
export const ALAN_SAYISI = 42;

const BOZUK_HARF: Record<string, string> = { ý: 'ı', þ: 'ş', ð: 'ğ', Ý: 'İ', Þ: 'Ş', Ð: 'Ğ' };

/** Bozuk Türkçe harfleri düzeltir (ý, þ, ð Türkçede yok: her zaman güvenli). */
export function kodlamaDuzelt(metin: string): string {
  return metin.replace(/[ýþðÝÞÐ]/g, (h) => BOZUK_HARF[h]);
}

/** Bir CSV satırını alanlara böler (çift tırnaklı alanlar içindeki virgül bölmez). */
export function csvSatiriniBol(satir: string): string[] {
  const alanlar: string[] = [];
  let alan = '';
  let tirnak = false;
  for (let i = 0; i < satir.length; i++) {
    const c = satir[i];
    if (tirnak) {
      if (c === '"' && satir[i + 1] === '"') {
        alan += '"';
        i++;
      } else if (c === '"') tirnak = false;
      else alan += c;
    } else if (c === '"' && alan.trim() === '') {
      tirnak = true;
      alan = '';
    } else if (c === ',') {
      alanlar.push(alan);
      alan = '';
    } else alan += c;
  }
  alanlar.push(alan);
  return alanlar;
}

/** Kapanmayan tek bir tırnak (ör. kart adının başında) satırı yutmasın: tırnaklı bölme eksik kalırsa düz bölme */
function alanlaraBol(metin: string): string[] {
  const alanlar = csvSatiriniBol(metin);
  const duz = metin.split(',');
  return alanlar.length < ALAN_SAYISI && duz.length >= ALAN_SAYISI ? duz : alanlar;
}

const SAYISAL = /^\s*-?[0-9.,]*\s*$/;

export type Alinamayan = { satir: number; neden: string };

/**
 * Döküm satırlarını (başlık dahil) kartlara çevirir. Her kart tam 42 alandır.
 * Dönen `satir` numarası dosyadaki (1'den başlayan) satırdır.
 */
export function kartlariAyir(satirlar: string[]): { kartlar: { satir: number; alanlar: string[] }[]; alinamayan: Alinamayan[] } {
  const kartlar: { satir: number; alanlar: string[] }[] = [];
  const alinamayan: Alinamayan[] = [];
  let i = 0;
  // Başlık: ilk satır "Kodu" alanını içeriyorsa atlanır
  if (satirlar.length && /(^|,)Kodu(,|$)/.test(satirlar[0])) i = 1;
  while (i < satirlar.length) {
    const ilk = i;
    let metin = satirlar[i];
    i++;
    if (metin.trim() === '') continue;
    let alanlar = alanlaraBol(metin);
    // Bölünmüş kart: 42 alana ulaşana kadar sonraki satırları ekle (en çok 4 satır)
    while (alanlar.length < ALAN_SAYISI && i < satirlar.length && i - ilk < 4) {
      metin += ' ' + satirlar[i];
      i++;
      alanlar = alanlaraBol(metin);
    }
    if (alanlar.length < ALAN_SAYISI) {
      alinamayan.push({ satir: ilk + 1, neden: 'Satır eksik' });
      continue;
    }
    if (alanlar.length > ALAN_SAYISI) {
      // Unvani içindeki tırnaksız virgüller: fazla alanlar Unvani'ye geri eklenir
      const fazla = alanlar.length - ALAN_SAYISI;
      alanlar = [...alanlar.slice(0, A.unvani), alanlar.slice(A.unvani, A.unvani + fazla + 1).join(','), ...alanlar.slice(A.unvani + fazla + 1)];
    }
    // Doğrulama: Unvani'den sonraki üç alan (borç, alacak, bakiye) sayısal olmalı
    if (![4, 5, 6].every((k) => SAYISAL.test(alanlar[k]))) {
      alinamayan.push({ satir: ilk + 1, neden: 'Alanlar kaymış' });
      continue;
    }
    kartlar.push({ satir: ilk + 1, alanlar: alanlar.map((a) => kodlamaDuzelt(a).trim()) });
  }
  return { kartlar, alinamayan };
}

// ---------------------------------------------------------------------------
// Araç metni
// ---------------------------------------------------------------------------

/** Yanlış yazımlar → doğru marka */
const MARKALAR: [RegExp, string][] = [
  [/^(HYUNDA[Iİ]|HYNDA[Iİ]|HUNDA[Iİ]|HYUHNDA[Iİ]|HYUNDA|HYUDA[Iİ]|HYUND[Iİ]|HYYUNDA[Iİ])$/, 'Hyundai'],
  [/^(PEJEOUT|PEUGEPT)$/, 'Peugeot'],
  [/^(WOLSVOGEN)$/, 'Volkswagen'],
  [/^(MERCEDES-BENZ|BENZ)$/, 'Mercedes'],
  [/^(CHRYSLER|CHRYESLER|CREYSLER)$/, 'Chrysler'],
  [/^SSANYONG$/, 'SsangYong'],
  [/^CHOVROLET$/, 'Chevrolet'],
  [/^SUZ[Iİ]K[Iİ]$/, 'Suzuki'],
  [/^(DAIHATSU|DIATSHU)$/, 'Daihatsu'],
  [/^PROTON$/, 'Proton'],
  [/^RENAULT$/, 'Renault'],
  [/^F[Iİ]AT$/, 'Fiat'],
  [/^OPEL$/, 'Opel'],
  [/^FOR[DT]$/, 'Ford'],
  [/^TOY[OA]T[AO]$/, 'Toyota'],
  [/^PE[UV]GEO?U?T$/, 'Peugeot'],
  [/^(VOLKSWAGEN|WOLKSVAGEN|VOLKWAGEN|VOLSWOGEN|VOLSWAGEN|WOLSVAGEN|VOLSSWOGEN|VW)$/, 'Volkswagen'],
  [/^K[Iİ]A$/, 'Kia'],
  [/^N[Iİ]SSAN$/, 'Nissan'],
  [/^SEAT$/, 'Seat'],
  [/^BMW$/, 'BMW'],
  [/^SKODA$/, 'Skoda'],
  [/^AUD[Iİ]$/, 'Audi'],
  [/^HONDA$/, 'Honda'],
  [/^C[Iİ][TD]ROEN$/, 'Citroen'],
  [/^MERCEDES$/, 'Mercedes'],
  [/^(M[Iİ]TSUB[Iİ]SH[Iİ]|M[Iİ]STBUSH[Iİ]|M[Iİ]TSUBH[Iİ]S[Iİ])$/, 'Mitsubishi'],
  [/^VOLVO$/, 'Volvo'],
  [/^DAC[Iİ]A$/, 'Dacia'],
  [/^CHEVROLET$/, 'Chevrolet'],
  [/^JEEP$/, 'Jeep'],
  [/^SSANGYONG$/, 'SsangYong'],
  [/^SUZUK[Iİ]$/, 'Suzuki'],
  [/^TOFAŞ$/, 'Tofaş'],
  [/^DOĞAN$/, 'Tofaş'],
  [/^DODGE$/, 'Dodge'],
  [/^RANGE$/, 'Land Rover'],
  [/^(DAEWOO|DOEVOOD)$/, 'Daewoo'],
  [/^MAZDA$/, 'Mazda'],
  [/^DS$/, 'DS'],
];

/** Marka yazılmamış, doğrudan model yazılmışsa: model → marka (model adı modelde kalır) */
const MODEL_MARKA: [RegExp, string][] = [
  [/^(PASSAT|W?\.?POLO|GOLF|JETTA|CADDY|TRANSPORTER)$/, 'Volkswagen'],
  [/^(F[Iİ]OR[Iİ]NO|UNO|DOBLO|L[Iİ]NEA|EGEA|PAL[Iİ]O|ALBEA)$/, 'Fiat'],
  [/^([Iİ]10|[Iİ]20|[Iİ]30|TUCSON|SANTAFE|SANTA|ACCENT|GETZ|ELANTRA|STAREX)$/, 'Hyundai'],
  [/^(A3|A4|A6)$/, 'Audi'],
  [/^MAZDA-?\d?$/, 'Mazda'],
];

const YAKITLAR: [RegExp, Fuel][] = [
  [/^D[Iİ]ZEL$/, 'dizel'],
  [/^BENZ[Iİ]NL[Iİ]-LPG$|^LPG$|^LPGL[Iİ]$/, 'lpg'],
  [/^BENZ[Iİ]NL[Iİ]$|^BENZ[Iİ]N$/, 'benzin'],
  [/^H[Iİ]BR[Iİ]T$/, 'hibrit'],
  [/^ELEKTR[Iİ]KL[Iİ]?$/, 'elektrik'],
];

const RENKLER: Record<string, string> = {
  BEYAZ: 'Beyaz',
  'GRİ': 'Gri',
  SİYAH: 'Siyah',
  'MAVİ': 'Mavi',
  KIRMIZI: 'Kırmızı',
  YEŞİL: 'Yeşil',
  'GÜMÜŞ': 'Gümüş',
  LACİVERT: 'Lacivert',
  BORDO: 'Bordo',
  SARI: 'Sarı',
  KAHVERENGİ: 'Kahverengi',
  BEJ: 'Bej',
  TURUNCU: 'Turuncu',
  FÜME: 'Füme',
};

export type AracBilgisi = {
  plaka: string | null;
  marka: string | null;
  model: string | null;
  yil: number | null;
  yakit: Fuel | null;
  renk: string | null;
};

const PLAKA = /^(\d{2})\s*([A-ZÇĞİÖŞÜ]{1,3})\s*(\d{2,5})(?=\s|$)\s*(.*)$/;
/** Veritabanındaki plaka kuralı (sema.sql araclar.plaka) */
const PLAKA_KURALI = /^[0-9]{2}[A-Z]{1,3}[0-9]{1,5}$/;

/** "42 ABC 123 HYUNDAİ ACCENT ERA 2012 MODEL DİZEL BEYAZ" → plaka, marka, model, yıl, yakıt, renk */
export function aracMetniCoz(metin: string, buYil = new Date().getFullYear()): AracBilgisi {
  const bos: AracBilgisi = { plaka: null, marka: null, model: null, yil: null, yakit: null, renk: null };
  const u = metin.replace(/^"+|"+$/g, '').trim().toLocaleUpperCase('tr-TR');
  const m = PLAKA.exec(u);
  if (!m) return bos;
  const plaka = `${m[1]}${m[2]}${m[3]}`;
  if (!PLAKA_KURALI.test(plaka)) return bos;
  const sonuc: AracBilgisi = { ...bos, plaka };
  const kalan: string[] = [];
  for (const k of m[4].split(/\s+/).filter(Boolean)) {
    if (!sonuc.marka && kalan.length === 0) {
      const marka = MARKALAR.find(([d]) => d.test(k));
      if (marka) {
        sonuc.marka = marka[1];
        continue;
      }
      const modeldenMarka = MODEL_MARKA.find(([d]) => d.test(k));
      if (modeldenMarka) sonuc.marka = modeldenMarka[1];
    }
    if (!sonuc.yil && /^(19|20)\d\d$/.test(k) && +k >= 1960 && +k <= buYil + 1) {
      sonuc.yil = +k;
      continue;
    }
    if (k === 'MODEL' || k === 'MODELİ') continue;
    const yakit = YAKITLAR.find(([d]) => d.test(k));
    if (yakit && !sonuc.yakit) {
      sonuc.yakit = yakit[1];
      continue;
    }
    if (RENKLER[k] && !sonuc.renk) {
      sonuc.renk = RENKLER[k];
      continue;
    }
    kalan.push(k);
  }
  const model = kalan.join(' ').slice(0, 60).trim();
  sonuc.model = model || null;
  return sonuc;
}

/** EkBilgi1 → şasi no ("ŞASE: VF1…", "ŞASİ :…" ya da doğrudan 17 hane); değilse null */
export function sasiAyikla(metin: string): string | null {
  const t = metin.toLocaleUpperCase('tr-TR').replace(/^Ş?AS[EİI]?\s*(NO)?\s*:?/, '').replace(/\s/g, '');
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(t) ? t : null;
}

// ---------------------------------------------------------------------------
// Aktarım planı
// ---------------------------------------------------------------------------

export type AktarimAraci = AracBilgisi & { plaka: string; kod: string; sasiNo: string | null };

export type AktarimMusterisi = {
  /** İlk kartın Progratik kodu (tekrar aktarımda mükerrer oluşmaz) */
  kod: string;
  ad: string;
  telefon: string;
  adres: string | null;
  il: string | null;
  ilce: string | null;
  not: string | null;
  araclar: AktarimAraci[];
  /** Kaynak satırlar (önizlemede gösterilir) */
  satirlar: number[];
};

export type AktarimPlani = {
  musteriler: AktarimMusterisi[];
  kartSayisi: number;
  /** Telefonu boş ya da geçersiz olduğu için bu turda alınmayan kart sayısı */
  telefonsuz: number;
  alinamayan: Alinamayan[];
  /** Alınan ama dikkat isteyenler (aynı plaka iki kartta, plaka okunamadı…) */
  uyarilar: Alinamayan[];
};

/** Kart adındaki boşluklar sadeleşir; tamamı büyük harfse baş harfler büyük yazılır */
function adiDuzenle(ad: string): string {
  const t = ad.replace(/\s+/g, ' ').trim();
  if (t !== t.toLocaleUpperCase('tr-TR')) return t;
  return t
    .toLocaleLowerCase('tr-TR')
    .split(' ')
    .map((k) => k.charAt(0).toLocaleUpperCase('tr-TR') + k.slice(1))
    .join(' ');
}

function bosaNull(s: string): string | null {
  const t = s.replace(/\s+/g, ' ').trim();
  return t ? t : null;
}

/**
 * Kartları müşterilere gruplar: aynı telefon = tek müşteri, araçları altında.
 * Ad: kartlarda en sık geçen ad; diğer adlar nota yazılır. Ad yoksa "Adsız müşteri – PLAKA".
 * Aynı plaka iki kartta geçerse ilk kart alınır, diğeri uyarıya yazılır.
 */
export function aktarimPlaniKur(satirlar: string[]): AktarimPlani {
  const { kartlar, alinamayan } = kartlariAyir(satirlar);
  const uyarilar: Alinamayan[] = [];
  const gruplar = new Map<string, { satir: number; f: string[] }[]>();
  let telefonsuz = 0;
  for (const k of kartlar) {
    const f = k.alanlar;
    const tel = normalizePhone(f[A.cep1]) ?? normalizePhone(f[A.cep2]) ?? normalizePhone(f[A.sabit]);
    if (!tel) {
      telefonsuz++;
      continue;
    }
    const g = gruplar.get(tel);
    if (g) g.push({ satir: k.satir, f });
    else gruplar.set(tel, [{ satir: k.satir, f }]);
  }

  const gorulenPlaka = new Set<string>();
  const musteriler: AktarimMusterisi[] = [];
  for (const [telefon, g] of gruplar) {
    const adlar = new Map<string, number>();
    for (const { f } of g) {
      const ad = adiDuzenle(`${f[A.adi]} ${f[A.soyadi]}`);
      if (ad) adlar.set(ad, (adlar.get(ad) ?? 0) + 1);
    }
    const sirali = [...adlar.entries()].sort((a, b) => b[1] - a[1]).map(([ad]) => ad);
    const araclar: AktarimAraci[] = [];
    const plakasizMetinler: string[] = [];
    for (const { satir, f } of g) {
      const arac = aracMetniCoz(f[A.unvani]);
      if (!arac.plaka) {
        if (f[A.unvani]) {
          plakasizMetinler.push(f[A.unvani]);
          uyarilar.push({ satir, neden: 'Plaka okunamadı: araç notlara yazıldı' });
        }
        continue;
      }
      if (gorulenPlaka.has(arac.plaka)) {
        uyarilar.push({ satir, neden: `${arac.plaka} başka kartta da var: ilk kart alındı` });
        continue;
      }
      gorulenPlaka.add(arac.plaka);
      araclar.push({ ...arac, plaka: arac.plaka, kod: f[A.kod], sasiNo: sasiAyikla(f[A.ekBilgi1]) });
    }
    const notlar: string[] = [];
    if (sirali.length > 1) notlar.push(`Eski programdaki diğer adlar: ${sirali.slice(1).join(', ')}`);
    if (plakasizMetinler.length) notlar.push(`Eski programdaki araç: ${plakasizMetinler.join('; ')}`);
    const ilk = g[0].f;
    musteriler.push({
      kod: ilk[A.kod],
      ad: sirali[0] ?? `Adsız müşteri${araclar[0] ? ` – ${araclar[0].plaka}` : ''}`,
      telefon,
      adres: bosaNull(ilk[A.adres]),
      il: bosaNull(adiDuzenle(ilk[A.il])),
      ilce: bosaNull(adiDuzenle(ilk[A.ilce])),
      not: notlar.length ? notlar.join('\n') : null,
      araclar,
      satirlar: g.map((x) => x.satir),
    });
  }
  return { musteriler, kartSayisi: kartlar.length, telefonsuz, alinamayan, uyarilar };
}

/** Parçalara böler (sunucuya her çağrıda en çok `boyut` müşteri) */
export function parcala<T>(dizi: T[], boyut: number): T[][] {
  const sonuc: T[][] = [];
  for (let i = 0; i < dizi.length; i += boyut) sonuc.push(dizi.slice(i, i + boyut));
  return sonuc;
}
