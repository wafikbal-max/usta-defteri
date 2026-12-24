// Çalışan davet kodu ile hesap açma / mevcut hesabı dükkâna bağlama. Saf mantık: bağımlılıklar dışarıdan verilir.
// Bu dosya hiçbir şey içe aktarmaz ve Deno API'si kullanmaz: panelden yalnız fonksiyon klasörü yüklenir;
// Vitest de aynı dosyayı derler.

/** E-posta başına 15 dakikada en çok bu kadar deneme (SQL: davet_denemesi_kaydet, anahtar 'e:<eposta>') */
export const EN_COK_DENEME = 5;
export const EN_AZ_SIFRE = 8;

/** Küçük harf, kırpılmış; biçimsiz ya da müşteri iç adresi (.invalid) ise null. SQL calisan_davet_et ile aynı kural. */
export function epostayiNormallestir(girdi: string): string | null {
  const e = girdi.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || e.endsWith('.invalid')) return null;
  return e;
}

export interface KatilBagimliliklari {
  denemeKaydet(anahtar: string): Promise<number>;
  /** Kodu tüketmeden bakar */
  kodGecerliMi(eposta: string, kod: string): Promise<boolean>;
  kullaniciBul(eposta: string): Promise<{ id: string } | null>;
  sifreDogrula(eposta: string, sifre: string): Promise<boolean>;
  /** E-posta zaten kayıtlıysa Error('hesap_zaten_var') fırlatır */
  kullaniciAc(eposta: string, sifre: string): Promise<{ id: string }>;
  /** Kod tükenmişse Error('davet_gecersiz'); dükkân kimliğini döner */
  davetiKullan(eposta: string, kod: string, kullaniciId: string): Promise<string>;
}

export type KatilSonucu = { durum: number; govde: { eposta?: string; hata?: string } };

const hata = (durum: number, kod: string): KatilSonucu => ({ durum, govde: { hata: kod } });
const hataMi = (e: unknown, anahtar: string) => e instanceof Error && e.message.includes(anahtar);

/**
 * Hesap yoksa açılır; varsa şifre ASLA değişmez, yazılan şifre hesabın mevcut şifresi olmalı (sifre_yanlis).
 * Böylece davet, başka bir dükkânın sahibinin hesabını ele geçirmeye yaramaz.
 */
export async function calisanKatil(
  girdi: { eposta: string; kod: string; sifre: string },
  b: KatilBagimliliklari,
): Promise<KatilSonucu> {
  const eposta = typeof girdi.eposta === 'string' ? epostayiNormallestir(girdi.eposta) : null;
  if (!eposta) return hata(400, 'eposta_gecersiz');
  const kod = typeof girdi.kod === 'string' ? girdi.kod : '';
  if (!/^[0-9]{6}$/.test(kod)) return hata(400, 'davet_gecersiz');
  const sifre = typeof girdi.sifre === 'string' ? girdi.sifre : '';
  if (sifre.length < EN_AZ_SIFRE) return hata(400, 'sifre_kisa');

  // Her deneme her şeyden önce sayılır: kod ve mevcut şifre tahminine karşı
  if ((await b.denemeKaydet('e:' + eposta)) > EN_COK_DENEME) return hata(429, 'cok_deneme');
  if (!(await b.kodGecerliMi(eposta, kod))) return hata(400, 'davet_gecersiz');

  let kullaniciId: string;
  const mevcut = await b.kullaniciBul(eposta);
  if (mevcut) {
    if (!(await b.sifreDogrula(eposta, sifre))) return hata(400, 'sifre_yanlis');
    kullaniciId = mevcut.id;
  } else {
    try {
      kullaniciId = (await b.kullaniciAc(eposta, sifre)).id;
    } catch (e) {
      if (hataMi(e, 'hesap_zaten_var')) return hata(409, 'tekrar_deneyin');
      throw e;
    }
  }

  try {
    await b.davetiKullan(eposta, kod, kullaniciId);
  } catch (e) {
    if (hataMi(e, 'davet_gecersiz')) return hata(400, 'davet_gecersiz');
    if (hataMi(e, 'abonelik_pasif')) return hata(403, 'abonelik_pasif');
    throw e;
  }
  return { durum: 200, govde: { eposta } };
}
