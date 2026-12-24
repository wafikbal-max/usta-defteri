/** Ücretsiz deneme formunu Edge Function dukkan-ac'a gönderir. Alan kuralları sunucuyla ortak (mantik.ts). */
import { denemeDogrula, type DenemeKaydi } from '../../supabase/functions/dukkan-ac/mantik';

export type DenemeFormu = DenemeKaydi & {
  kvkk: boolean;
  /** Tuzak alan: ekranda yok, yalnız botlar doldurur */
  webSitesi: string;
};

export const BOS_DENEME: DenemeFormu = {
  dukkanAdi: '', adSoyad: '', telefon: '', il: '', eposta: '', sifre: '', kvkk: false, webSitesi: '',
};

const DOLU = 'Şu an yeni deneme açılamıyor. Biraz sonra tekrar deneyin.';
const HATALAR: Record<string, string> = {
  gecersiz_bilgi: 'Bilgiler eksik ya da hatalı. Alanları kontrol edin.',
  telefon_gecersiz: 'Cep telefonunu kontrol edin. Örnek: 0555 000 00 01',
  eposta_gecersiz: 'E-posta adresini kontrol edin.',
  sifre_kisa: 'Şifre en az 8 karakter olmalı.',
  onay_gerekli: 'Devam etmek için onay kutusunu işaretleyin.',
  eposta_kayitli: 'Bu e-postayla bir hesap var. Giriş yapın.',
  telefon_kullanildi: 'Bu telefonla daha önce deneme açılmış.',
  cok_deneme: DOLU,
  gunluk_sinir: DOLU,
};
const GITMEDI = 'Dükkânınız açılamadı. İnternetinizi kontrol edip tekrar deneyin.';

export type DenemeCevabi = { tamam: true; eposta: string } | { tamam: false; mesaj: string };

const hata = (anahtar: string): DenemeCevabi => ({ tamam: false, mesaj: HATALAR[anahtar] ?? GITMEDI });

export async function denemeAc(form: DenemeFormu): Promise<DenemeCevabi> {
  const d = denemeDogrula(form);
  if ('hata' in d) return hata(d.hata);
  try {
    const yanit = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/dukkan-ac`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify(form),
    });
    const sonuc = (await yanit.json()) as { tamam?: unknown; hata?: unknown };
    if (yanit.ok && sonuc.tamam === true) return { tamam: true, eposta: d.kayit.eposta };
    return hata(typeof sonuc.hata === 'string' ? sonuc.hata : '');
  } catch {
    return hata('');
  }
}
