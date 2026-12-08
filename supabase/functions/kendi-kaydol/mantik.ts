// Dükkân koduyla kendi kendine kayıt: hesap açma (ya da mevcut hesabın şifresini doğrulama) + "onay bekliyor" kaydı.
// Saf mantık: bağımlılıklar dışarıdan verilir. Bu dosya hiçbir şey içe aktarmaz ve Deno API'si kullanmaz:
// Supabase panelinden yalnız fonksiyon klasörü yüklenir; istemci (Vite) ve Vitest de aynı dosyayı derler.
// telefonuNormallestir ve musteriEpostasi davet-kullan/mantik.ts ile aynıdır (test bunu doğrular).

/** Telefon başına 15 dakikada en çok bu kadar deneme (SQL: davet_denemesi_kaydet, anahtar 'k:<telefon>') */
export const EN_COK_DENEME = 5;
/** Dükkân kodu başına 15 dakikada en çok bu kadar kayıt denemesi (anahtar 'kd:<KOD>') */
export const EN_COK_DUKKAN_DENEMESI = 30;
export const EN_AZ_SIFRE = 8;

export function telefonuNormallestir(input: string): string | null {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('0090')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = '9' + d;
  if (d.length === 10 && d.startsWith('5')) d = '90' + d;
  if (/^90\d{10}$/.test(d)) return d;
  return null;
}

export function musteriEpostasi(telefon: string): string {
  return `m${telefon}@musteri.usta-defteri.invalid`;
}

/** Dükkân kodu: 6 büyük harf/rakam (SQL dukkanlar.kod ile aynı kural); geçersizse null */
export function dukkanKodunuNormallestir(girdi: string): string | null {
  const k = girdi.trim().toLocaleUpperCase('tr-TR').replace(/İ/g, 'I');
  return /^[A-Z0-9]{6}$/.test(k) ? k : null;
}

export interface KayitBagimliliklari {
  denemeKaydet(anahtar: string): Promise<number>;
  dukkanVarMi(kod: string): Promise<boolean>;
  kullaniciBul(eposta: string): Promise<{ id: string } | null>;
  /** E-posta zaten kayıtlıysa Error('hesap_zaten_var') fırlatır */
  kullaniciAc(eposta: string, sifre: string): Promise<{ id: string }>;
  sifreDogrula(eposta: string, sifre: string): Promise<boolean>;
  /** SQL kendi_kaydi_ac: onay bekleyen kaydı yazar (varsa mevcut kaydı döner) */
  kaydiAc(kullaniciId: string, kod: string, ad: string, plaka: string): Promise<string>;
}

export type KayitGirdisi = { dukkanKodu: string; ad: string; telefon: string; sifre: string; plaka?: string };
export type KayitSonucu = { durum: number; govde: { eposta?: string; hata?: string } };

const hata = (durum: number, kod: string): KayitSonucu => ({ durum, govde: { hata: kod } });
const hataMi = (e: unknown, anahtar: string) => e instanceof Error && e.message.includes(anahtar);
/** SQL'in istemciye anlamlı hata anahtarları (400 döner) */
const SQL_HATALARI = ['dukkan_bulunamadi', 'ad_gecersiz', 'plaka_gecersiz', 'cok_bekleyen_kayit', 'telefon_gecersiz'];

/**
 * Hesap yoksa açılır. Varsa şifre ASLA değişmez: yazılan şifre hesabın mevcut şifresi olmalı (sifre_yanlis).
 * Böylece kayıt formu başkasının hesabını ele geçirmeye yaramaz. Kayıt "onay bekliyor" düşer; usta onaylar.
 */
export async function kendiKaydol(girdi: KayitGirdisi, b: KayitBagimliliklari): Promise<KayitSonucu> {
  const kod = typeof girdi.dukkanKodu === 'string' ? dukkanKodunuNormallestir(girdi.dukkanKodu) : null;
  if (!kod) return hata(400, 'dukkan_bulunamadi');
  const ad = typeof girdi.ad === 'string' ? girdi.ad.trim().replace(/\s+/g, ' ') : '';
  if (ad.length < 2 || ad.length > 80) return hata(400, 'ad_gecersiz');
  const telefon = typeof girdi.telefon === 'string' ? telefonuNormallestir(girdi.telefon) : null;
  if (!telefon) return hata(400, 'telefon_gecersiz');
  const sifre = typeof girdi.sifre === 'string' ? girdi.sifre : '';
  if (sifre.length < EN_AZ_SIFRE) return hata(400, 'sifre_kisa');
  const plaka = typeof girdi.plaka === 'string' ? girdi.plaka.toLocaleUpperCase('tr-TR').replace(/\s/g, '') : '';
  if (plaka.length > 12) return hata(400, 'plaka_gecersiz');

  // Her deneme her şeyden önce sayılır: şifre tahmini ve toplu hesap açmaya karşı
  if ((await b.denemeKaydet(`k:${telefon}`)) > EN_COK_DENEME) return hata(429, 'cok_deneme');
  if ((await b.denemeKaydet(`kd:${kod}`)) > EN_COK_DUKKAN_DENEMESI) return hata(429, 'cok_deneme');
  // Kod yanlışsa hesap açılmaz
  if (!(await b.dukkanVarMi(kod))) return hata(400, 'dukkan_bulunamadi');

  const eposta = musteriEpostasi(telefon);
  let kullanici = await b.kullaniciBul(eposta);
  if (kullanici) {
    if (!(await b.sifreDogrula(eposta, sifre))) return hata(400, 'sifre_yanlis');
  } else {
    try {
      kullanici = await b.kullaniciAc(eposta, sifre);
    } catch (e) {
      if (hataMi(e, 'hesap_zaten_var')) return hata(409, 'tekrar_deneyin');
      throw e;
    }
  }

  try {
    await b.kaydiAc(kullanici.id, kod, ad, plaka);
  } catch (e) {
    const anahtar = SQL_HATALARI.find((k) => hataMi(e, k));
    if (anahtar) return hata(400, anahtar);
    throw e;
  }
  return { durum: 200, govde: { eposta } };
}
