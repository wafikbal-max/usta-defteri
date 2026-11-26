// Davet kodu ile müşteri hesabı açma / kurtarma akışı. Saf mantık: bağımlılıklar dışarıdan verilir.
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

export interface DavetBagimliliklari {
  denemeKaydet(tel: string): Promise<number>;
  kodGecerliMi(tel: string, kod: string): Promise<boolean>;
  kullaniciBul(eposta: string): Promise<{ id: string } | null>;
  kullaniciAc(eposta: string, sifre: string): Promise<{ id: string }>;
  sifreYenile(id: string, sifre: string): Promise<void>;
  oturumlariKapat(id: string): Promise<void>;
  davetiKullan(tel: string, kod: string, kullaniciId: string): Promise<string>;
}

export type DavetSonucu = { durum: number; govde: { eposta?: string; hata?: string } };

const hata = (durum: number, kod: string): DavetSonucu => ({ durum, govde: { hata: kod } });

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

  // Her deneme (başarılı olan da) koddan önce sayılır: sınır aşılınca kod hiç denenmez
  if ((await b.denemeKaydet(telefon)) > EN_COK_DENEME) return hata(429, 'cok_deneme');
  if (!(await b.kodGecerliMi(telefon, kod))) return hata(400, 'davet_gecersiz');

  const eposta = musteriEpostasi(telefon);
  const mevcut = await b.kullaniciBul(eposta);
  let kullaniciId: string;
  if (mevcut) {
    // Hesap kurtarma: yeni hesap açılmaz; şifre yenilenir, eski oturumlar kapanır
    await b.sifreYenile(mevcut.id, sifre);
    await b.oturumlariKapat(mevcut.id);
    kullaniciId = mevcut.id;
  } else {
    kullaniciId = (await b.kullaniciAc(eposta, sifre)).id;
  }

  try {
    await b.davetiKullan(telefon, kod, kullaniciId);
  } catch (e) {
    // Kod kontrol ile kullanım arasında başka bir istekte tükendiyse
    if (e instanceof Error && /davet_gecersiz/.test(e.message)) return hata(400, 'davet_gecersiz');
    throw e;
  }
  return { durum: 200, govde: { eposta } };
}
