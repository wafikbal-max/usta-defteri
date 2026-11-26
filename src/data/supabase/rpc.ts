/**
 * RPC portu: repo bölümleri Supabase'i değil bu arayüzü bilir.
 * Üretimde supabase-js, testlerde PGlite arkasında çalışır.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { RepoError } from '../types';

export interface RpcIstemcisi {
  cagir<T>(fonksiyon: string, argumanlar?: Record<string, unknown>): Promise<T>;
}

/** SQL `raise exception 'anahtar'` anahtarı → kullanıcıya gösterilecek Türkçe metin. Sonraki görevler ekler. */
const ANAHTAR_METINLERI: Record<string, string> = {
  yetki_yok: 'Bu işlem için yetkiniz yok.',
  abonelik_pasif: 'Aboneliğiniz pasif. Kayıtları görebilirsiniz ama değiştiremezsiniz.',
  is_emri_kilitli: 'Teslim edilmiş iş emri değiştirilemez.',
  kasa_yetkisi_yok: 'Kasa yetkiniz yok.',
  plaka_kayitli: 'Bu plaka zaten kayıtlı.',
  telefon_kayitli: 'Bu telefon numarası başka bir müşteride kayıtlı.',
  arac_bulunamadi: 'Araç bulunamadı.',
  musteri_bulunamadi: 'Müşteri bulunamadı.',
  ayni_sahip: 'Araç zaten bu müşteride.',
  gecersiz_bilgi: 'Bilgiler eksik ya da hatalı.',
};

const OTURUM_DOLDU = 'Oturumunuzun süresi doldu. Yeniden giriş yapın.';
const BAGLANTI_YOK = 'Bağlantı yok. İnternet gelince tekrar deneyin.';
const BEKLENMEYEN = 'Beklenmeyen bir hata oluştu.';

export function sqlHatasiniCevir(mesaj: string): RepoError {
  if (/JWT expired/i.test(mesaj)) return new RepoError(OTURUM_DOLDU);
  if (/Failed to fetch|NetworkError/i.test(mesaj)) return new RepoError(BAGLANTI_YOK);
  for (const [anahtar, metin] of Object.entries(ANAHTAR_METINLERI)) {
    // Anahtar mesajda kelime olarak aranır ("abonelik_pasif_x" eşleşmez)
    if (new RegExp(`(^|[^a-z0-9_])${anahtar}($|[^a-z0-9_])`).test(mesaj)) return new RepoError(metin);
  }
  console.error('Beklenmeyen veritabanı hatası:', mesaj);
  return new RepoError(BEKLENMEYEN);
}

export function supabaseRpc(client: SupabaseClient): RpcIstemcisi {
  return {
    async cagir<T>(fonksiyon: string, argumanlar: Record<string, unknown> = {}): Promise<T> {
      const { data, error } = await client.rpc(fonksiyon, argumanlar);
      if (error) throw sqlHatasiniCevir(error.message);
      return data as T;
    },
  };
}
