// Davet kodu ile müşteri hesabı açma / bağlama / kurtarma akışı. Saf mantık: bağımlılıklar dışarıdan verilir.
// Bu dosya hiçbir şey içe aktarmaz ve Deno API'si kullanmaz: Supabase panelinden yüklenince
// yalnız fonksiyon klasörü gider; istemci (Vite) ve Vitest de aynı dosyayı derler.

/** Telefon başına 15 dakikada en çok bu kadar deneme (SQL: davet_denemesi_kaydet) */
export const EN_COK_DENEME = 5;
export const EN_AZ_SIFRE = 8;

/**
 * Telefonu 90XXXXXXXXXX (12 hane) biçimine çevirir; geçersizse null.
 * src/lib/phone.ts → normalizePhone ile aynı kural (test bunu doğrular).
 */
export function telefonuNormallestir(input: string): string | null {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('0090')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = '9' + d;
  if (d.length === 10 && d.startsWith('5')) d = '90' + d;
  if (/^90\d{10}$/.test(d)) return d;
  return null;
}

/** Müşterinin gerçek e-postası yok: Supabase hesabı bu iç adresle açılır (kullanıcı görmez). */
export function musteriEpostasi(telefon: string): string {
  return `m${telefon}@musteri.usta-defteri.invalid`;
}

/** Geçerli davetin müşteri kaydı: hangi dükkânın, şu an hangi hesaba bağlı */
export type DavetBilgisi = { musteriId: string; dukkanId: string; hesapId: string | null };

export interface DavetBagimliliklari {
  denemeKaydet(tel: string): Promise<number>;
  /** Kodu tüketmeden bakar; geçersizse null */
  davetBilgisi(tel: string, kod: string): Promise<DavetBilgisi | null>;
  kullaniciBul(eposta: string): Promise<{ id: string } | null>;
  /** E-posta zaten kayıtlıysa Error('hesap_zaten_var') fırlatır */
  kullaniciAc(eposta: string, sifre: string): Promise<{ id: string }>;
  /** Hesabın mevcut şifresi bu mu? */
  sifreDogrula(eposta: string, sifre: string): Promise<boolean>;
  /** Hesabın, verilen dükkân dışında bağlı müşteri kaydı var mı? */
  hesapBaskaDukkandaMi(id: string, dukkanId: string): Promise<boolean>;
  sifreYenile(id: string, sifre: string): Promise<void>;
  oturumlariKapat(id: string): Promise<void>;
  davetiKullan(tel: string, kod: string, kullaniciId: string): Promise<string>;
}

export type DavetSonucu = { durum: number; govde: { eposta?: string; hata?: string } };

const hata = (durum: number, kod: string): DavetSonucu => ({ durum, govde: { hata: kod } });
const hataMi = (e: unknown, anahtar: string) => e instanceof Error && e.message.includes(anahtar);

/**
 * Akış:
 *  1. Hesap yok → hesap açılır, davet bağlanır.
 *  2. Hesap var, davetin kaydı bu hesaba bağlı değil → şifre DEĞİŞMEZ; yazılan şifre hesabın mevcut şifresi
 *     olmalı (yoksa sifre_yanlis). Böylece başka dükkânın kurbanın telefonuyla açtığı kayıt hesabı ele geçiremez.
 *  3. Hesap var ve kayıt zaten bu hesaba bağlı (şifre unutma) → hesap yalnız davet eden dükkânda bağlıysa
 *     önce davet tüketilir, sonra şifre yenilenir ve eski oturumlar kapanır; başka dükkânda da bağlıysa reddedilir.
 */
export async function davetKullan(
  girdi: { telefon: string; kod: string; sifre: string },
  b: DavetBagimliliklari,
): Promise<DavetSonucu> {
  const telefon = typeof girdi.telefon === 'string' ? telefonuNormallestir(girdi.telefon) : null;
  if (!telefon) return hata(400, 'telefon_gecersiz');
  const kod = typeof girdi.kod === 'string' ? girdi.kod : '';
  if (!/^[0-9]{6}$/.test(kod)) return hata(400, 'davet_gecersiz');
  const sifre = typeof girdi.sifre === 'string' ? girdi.sifre : '';
  if (sifre.length < EN_AZ_SIFRE) return hata(400, 'sifre_kisa');

  // Her deneme (başarılı olan da) her şeyden önce sayılır: kod ve mevcut şifre tahminine karşı
  if ((await b.denemeKaydet(telefon)) > EN_COK_DENEME) return hata(429, 'cok_deneme');
  const davet = await b.davetBilgisi(telefon, kod);
  if (!davet) return hata(400, 'davet_gecersiz');

  const eposta = musteriEpostasi(telefon);
  const tamam: DavetSonucu = { durum: 200, govde: { eposta } };
  const bagla = async (kullaniciId: string): Promise<DavetSonucu | null> => {
    try {
      await b.davetiKullan(telefon, kod, kullaniciId);
      return null;
    } catch (e) {
      // Kod kontrol ile kullanım arasında başka bir istekte tükendiyse
      if (hataMi(e, 'davet_gecersiz')) return hata(400, 'davet_gecersiz');
      throw e;
    }
  };

  const mevcut = await b.kullaniciBul(eposta);

  // 1. Hesap yok
  if (!mevcut) {
    let yeni: { id: string };
    try {
      yeni = await b.kullaniciAc(eposta, sifre);
    } catch (e) {
      if (hataMi(e, 'hesap_zaten_var')) return hata(409, 'tekrar_deneyin');
      throw e;
    }
    return (await bagla(yeni.id)) ?? tamam;
  }

  // 2. Hesap var, kayıt bu hesaba bağlı değil: mevcut şifre gerekir, şifre değişmez
  if (davet.hesapId !== mevcut.id) {
    if (!(await b.sifreDogrula(eposta, sifre))) return hata(400, 'sifre_yanlis');
    return (await bagla(mevcut.id)) ?? tamam;
  }

  // 3. Kurtarma: yalnız davet eden dükkânda bağlı hesabın şifresi yenilenir
  if (await b.hesapBaskaDukkandaMi(mevcut.id, davet.dukkanId)) return hata(400, 'hesap_baska_dukkanda');
  const red = await bagla(mevcut.id);
  if (red) return red;
  await b.sifreYenile(mevcut.id, sifre);
  await b.oturumlariKapat(mevcut.id);
  return tamam;
}
