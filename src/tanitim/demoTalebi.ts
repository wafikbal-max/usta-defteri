/** Demo formunu Edge Function demo-talebi'ne gönderir. Alan kuralları sunucuyla ortak (mantik.ts). */
import { demoDogrula } from '../../supabase/functions/demo-talebi/mantik';

export interface DemoFormu {
  adSoyad: string;
  dukkanAdi: string;
  telefon: string;
  sehir: string;
  meslek: string;
  calisanSayisi: string;
  not: string;
  kvkk: boolean;
  /** Tuzak alan: ekranda yok, yalnız botlar doldurur */
  webSitesi: string;
}

export const BOS_FORM: DemoFormu = {
  adSoyad: '', dukkanAdi: '', telefon: '', sehir: '', meslek: '', calisanSayisi: '', not: '', kvkk: false, webSitesi: '',
};

const HATALAR: Record<string, string> = {
  gecersiz_bilgi: 'Bilgiler eksik ya da hatalı. Alanları kontrol edin.',
  telefon_gecersiz: 'Cep telefonunu kontrol edin. Örnek: 0555 000 00 01',
  onay_gerekli: 'Sizi arayabilmemiz için onay kutusunu işaretleyin.',
  cok_deneme: 'Kısa sürede çok fazla talep geldi. Bir saat sonra tekrar deneyin.',
};
const GITMEDI = 'Talebiniz gönderilemedi. İnternetinizi kontrol edip tekrar deneyin.';

export type DemoCevabi = { tamam: true } | { tamam: false; anahtar: string; mesaj: string };

const hata = (anahtar: string): DemoCevabi => ({ tamam: false, anahtar, mesaj: HATALAR[anahtar] ?? GITMEDI });

export async function demoIste(form: DemoFormu): Promise<DemoCevabi> {
  const d = demoDogrula(form);
  if ('hata' in d) return hata(d.hata);
  try {
    const yanit = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/demo-talebi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify(form),
    });
    const sonuc = (await yanit.json()) as { tamam?: unknown; hata?: unknown };
    if (yanit.ok && sonuc.tamam === true) return { tamam: true };
    return hata(typeof sonuc.hata === 'string' ? sonuc.hata : '');
  } catch {
    return hata('');
  }
}
