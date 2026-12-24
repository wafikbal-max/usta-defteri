// 14 günlük ücretsiz deneme: doğrulama, hesap açma ve dükkân yazma sırası.
// Saf mantık: bağımlılıklar dışarıdan verilir. Bu dosya hiçbir şey içe aktarmaz ve Deno API'si kullanmaz:
// Supabase panelinden yalnız fonksiyon klasörü yüklenir; istemci (Vite) ve Vitest de aynı dosyayı derler.

export const EN_AZ_SIFRE = 8;

export type DenemeKaydi = {
  dukkanAdi: string;
  adSoyad: string;
  /** 905XXXXXXXXX */
  telefon: string;
  il: string;
  eposta: string;
  sifre: string;
};

const metin = (d: unknown) => (typeof d === 'string' ? d.replace(/\s+/g, ' ').trim() : '');

/** Cep telefonu → 905XXXXXXXXX; cep değilse null (demo-talebi/mantik.ts ile aynı; test doğrular) */
export function cepTelefonu(girdi: string): string | null {
  let d = girdi.replace(/\D/g, '');
  if (d.startsWith('0090')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = '9' + d;
  if (d.length === 10) d = '90' + d;
  return /^905\d{9}$/.test(d) ? d : null;
}

export function denemeDogrula(girdi: unknown): { kayit: DenemeKaydi } | { hata: string } {
  if (!girdi || typeof girdi !== 'object') return { hata: 'gecersiz_bilgi' };
  const g = girdi as Record<string, unknown>;
  const dukkanAdi = metin(g.dukkanAdi);
  const adSoyad = metin(g.adSoyad);
  const il = metin(g.il);
  if ([dukkanAdi, adSoyad, il].some((x) => x.length < 2 || x.length > 100)) return { hata: 'gecersiz_bilgi' };
  const telefon = cepTelefonu(metin(g.telefon));
  if (!telefon) return { hata: 'telefon_gecersiz' };
  const eposta = metin(g.eposta).toLowerCase();
  // .invalid: müşteri hesaplarının yapay adresleri; dükkân sahibi bunlarla açılamaz
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta) || eposta.endsWith('.invalid')) return { hata: 'eposta_gecersiz' };
  const sifre = typeof g.sifre === 'string' ? g.sifre : '';
  if (sifre.length < EN_AZ_SIFRE) return { hata: 'sifre_kisa' };
  if (g.kvkk !== true) return { hata: 'onay_gerekli' };
  return { kayit: { dukkanAdi, adSoyad, telefon, il, eposta, sifre } };
}

export interface DukkanAcBagimliliklari {
  /** SQL deneme_istek_say; saatlik sınır dolduysa false */
  istekSay(): Promise<boolean>;
  /** E-posta zaten kayıtlıysa Error('hesap_zaten_var') fırlatır */
  hesapAc(eposta: string, sifre: string): Promise<string>;
  /** SQL deneme_dukkani_ac */
  dukkanYaz(kullaniciId: string, kayit: DenemeKaydi): Promise<void>;
  hesapSil(kullaniciId: string): Promise<void>;
}

export type DukkanAcSonucu = { durum: number; govde: { tamam?: true; hata?: string } };

const hata = (durum: number, kod: string): DukkanAcSonucu => ({ durum, govde: { hata: kod } });
const iceriyor = (e: unknown, anahtar: string) => e instanceof Error && e.message.includes(anahtar);

export async function dukkanAc(girdi: unknown, b: DukkanAcBagimliliklari): Promise<DukkanAcSonucu> {
  // Tuzak alan: insan görmez, bot doldurur. Bota başarılı görünür, hiçbir şey açılmaz.
  if (girdi && typeof girdi === 'object' && (girdi as Record<string, unknown>).webSitesi) return { durum: 200, govde: { tamam: true } };
  const d = denemeDogrula(girdi);
  if ('hata' in d) return hata(400, d.hata);
  if (!(await b.istekSay())) return hata(429, 'cok_deneme');

  let kullaniciId: string;
  try {
    kullaniciId = await b.hesapAc(d.kayit.eposta, d.kayit.sifre);
  } catch (e) {
    if (iceriyor(e, 'hesap_zaten_var')) return hata(409, 'eposta_kayitli');
    throw e;
  }

  const bilinenRet = (e: unknown) => iceriyor(e, 'telefon_kullanildi') || iceriyor(e, 'gunluk_sinir');
  try {
    // Bilinmeyen hatada yazım gerçekleşip cevap kaybolmuş olabilir: bir kez yinelenir (SQL aynı dükkânı döner)
    await b.dukkanYaz(kullaniciId, d.kayit).catch((e) => {
      if (bilinenRet(e)) throw e;
      return b.dukkanYaz(kullaniciId, d.kayit);
    });
  } catch (e) {
    // Dükkânsız hesap bırakılmaz: kişi aynı e-postayla yeniden deneyebilsin
    await b.hesapSil(kullaniciId);
    if (iceriyor(e, 'telefon_kullanildi')) return hata(409, 'telefon_kullanildi');
    if (iceriyor(e, 'gunluk_sinir')) return hata(429, 'gunluk_sinir');
    return hata(500, 'sunucu_hatasi');
  }
  return { durum: 200, govde: { tamam: true } };
}
