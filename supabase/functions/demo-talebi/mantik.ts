// Tanıtım sayfasındaki demo talebi: doğrulama, kayıt ve e-posta haberi.
// Saf mantık: bağımlılıklar dışarıdan verilir. Bu dosya hiçbir şey içe aktarmaz ve Deno API'si kullanmaz:
// Supabase panelinden yalnız fonksiyon klasörü yüklenir; istemci (Vite) ve Vitest de aynı dosyayı derler.

/** SQL demo_talepleri.meslek ile aynı anahtarlar */
export const MESLEKLER = {
  tamirci: 'Tamirci',
  kaportaci: 'Kaportacı / boyacı',
  elektrikci: 'Oto elektrikçi',
  lastikci: 'Lastikçi',
  diger: 'Diğer',
} as const;
export type Meslek = keyof typeof MESLEKLER;
export const CALISAN_SAYILARI = ['1', '2-5', '6-10', '11+'] as const;
export const EN_UZUN_NOT = 500;

export type DemoTalebi = {
  adSoyad: string;
  dukkanAdi: string;
  /** 905XXXXXXXXX */
  telefon: string;
  sehir: string;
  meslek: Meslek;
  calisanSayisi: string | null;
  not: string | null;
};

/** Tek satırlık metin: satır sonları ve fazla boşluklar tek boşluğa iner (e-posta konusuna da girer) */
const metin = (d: unknown) => (typeof d === 'string' ? d.replace(/\s+/g, ' ').trim() : '');

/** Cep telefonu → 905XXXXXXXXX; cep değilse null */
export function cepTelefonu(girdi: string): string | null {
  let d = girdi.replace(/\D/g, '');
  if (d.startsWith('0090')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = '9' + d;
  if (d.length === 10) d = '90' + d;
  return /^905\d{9}$/.test(d) ? d : null;
}

export type Dogrulama = { talep: DemoTalebi } | { hata: 'gecersiz_bilgi' | 'telefon_gecersiz' | 'onay_gerekli' };

export function demoDogrula(girdi: unknown): Dogrulama {
  if (!girdi || typeof girdi !== 'object') return { hata: 'gecersiz_bilgi' };
  const g = girdi as Record<string, unknown>;
  const adSoyad = metin(g.adSoyad);
  const dukkanAdi = metin(g.dukkanAdi);
  const sehir = metin(g.sehir);
  const meslek = metin(g.meslek);
  const calisanSayisi = metin(g.calisanSayisi) || null;
  const not = (typeof g.not === 'string' ? g.not.trim() : '') || null;
  if (
    [adSoyad, dukkanAdi, sehir].some((x) => x.length < 2 || x.length > 100) ||
    !Object.hasOwn(MESLEKLER, meslek) ||
    (calisanSayisi && !(CALISAN_SAYILARI as readonly string[]).includes(calisanSayisi)) ||
    (not && not.length > EN_UZUN_NOT)
  ) return { hata: 'gecersiz_bilgi' };
  const telefon = cepTelefonu(metin(g.telefon));
  if (!telefon) return { hata: 'telefon_gecersiz' };
  if (g.kvkk !== true) return { hata: 'onay_gerekli' };
  return { talep: { adSoyad, dukkanAdi, telefon, sehir, meslek: meslek as Meslek, calisanSayisi, not } };
}

export function demoEpostasi(t: DemoTalebi): { subject: string; text: string } {
  return {
    subject: `Yeni demo talebi: ${t.dukkanAdi} (${t.sehir})`,
    text: [
      `Ad soyad: ${t.adSoyad}`,
      `Dükkân: ${t.dukkanAdi}`,
      `Telefon: +${t.telefon}`,
      `Şehir: ${t.sehir}`,
      `İş kolu: ${MESLEKLER[t.meslek]}`,
      `Çalışan sayısı: ${t.calisanSayisi ?? '-'}`,
      `Not: ${t.not ?? '-'}`,
    ].join('\n'),
  };
}

export interface DemoBagimliliklari {
  /** SQL demo_talebi_kaydet; saatlik sınır dolduysa false */
  kaydet(talep: DemoTalebi): Promise<boolean>;
  /** E-posta haberi; ayar yoksa hiçbir şey yapmaz */
  haberVer(talep: DemoTalebi): Promise<void>;
}

export type DemoSonucu = { durum: number; govde: { tamam?: true; hata?: string } };

export async function demoTalebiAl(girdi: unknown, b: DemoBagimliliklari): Promise<DemoSonucu> {
  // Tuzak alan: insan görmez, bot doldurur. Bota başarılı görünür, kayıt açılmaz.
  if (girdi && typeof girdi === 'object' && (girdi as Record<string, unknown>).webSitesi) return { durum: 200, govde: { tamam: true } };
  const d = demoDogrula(girdi);
  if ('hata' in d) return { durum: 400, govde: { hata: d.hata } };
  if (!(await b.kaydet(d.talep))) return { durum: 429, govde: { hata: 'cok_deneme' } };
  // Talep artık kayıtlı: e-posta gitmese de ziyaretçiye hata gösterilmez, panelde görünür
  try {
    await b.haberVer(d.talep);
  } catch {
    /* index.ts loglar */
  }
  return { durum: 200, govde: { tamam: true } };
}
