/**
 * RPC portu: repo bölümleri Supabase'i değil bu arayüzü bilir.
 * Üretimde supabase-js, testlerde PGlite arkasında çalışır.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { RepoError } from '../types';

export interface RpcIstemcisi {
  cagir<T>(fonksiyon: string, argumanlar?: Record<string, unknown>): Promise<T>;
}

/** `is_emri_durum` reddi; iş emri bölümü bunu hangi duruma geçilemediğini yazan metne çevirir */
export const DURUM_GECILEMEZ = 'Bu duruma buradan geçilemez.';

/** SQL `raise exception 'anahtar'` anahtarı → kullanıcıya gösterilecek Türkçe metin. Sonraki görevler ekler. */
const ANAHTAR_METINLERI: Record<string, string> = {
  yetki_yok: 'Bu işlem için yetkiniz yok.',
  davet_siniri: 'Deneme süresinde günde en çok 10 davet gönderilebilir. Yarın tekrar deneyin.',
  abonelik_pasif: 'Aboneliğiniz pasif ya da deneme süreniz bitti. Kayıtları görebilirsiniz ama değiştiremezsiniz.',
  dukkan_degistirilemez: 'Kayıt başka bir dükkâna taşınamaz.',
  is_emri_kilitli: 'Teslim edilmiş iş emri değiştirilemez.',
  kasa_yetkisi_yok: 'Kasa yetkiniz yok.',
  plaka_kayitli: 'Bu plaka zaten kayıtlı.',
  telefon_kayitli: 'Bu telefon numarası başka bir müşteride kayıtlı.',
  arac_bulunamadi: 'Araç bulunamadı.',
  bakim_bulunamadi: 'Bakım kaydı bulunamadı.',
  musteri_bulunamadi: 'Müşteri bulunamadı.',
  ayni_sahip: 'Araç zaten bu müşteride.',
  gecersiz_bilgi: 'Bilgiler eksik ya da hatalı.',
  // İş emri (Dexie workOrderRepo.ts / ledgerRepo.ts ile aynı metinler)
  is_emri_bulunamadi: 'İş emri bulunamadı.',
  bekleyen_teklif_var: 'Önce bekleyen teklif için müşterinin cevabını işleyin.',
  tutar_gecersiz: 'Tutar sıfırdan büyük olmalı.',
  durum_gecilemez: DURUM_GECILEMEZ,
  teslim_icin_teslim_et: 'Teslim için "Teslim et" düğmesini kullanın.',
  dogrudan_is_emri_yok: 'İş emri yalnız uygulamadan açılabilir.',
  dogrudan_degisiklik_yok: 'Bu bilgi yalnız uygulamadan değiştirilebilir.',
  // Kalem ve teklif (Dexie workOrderRepo.ts / ortak/dogrulama.ts / domain/tracking.ts ile aynı metinler)
  aciklama_gerekli: 'Açıklama yazın.',
  adet_gecersiz: 'Adet sıfırdan büyük olmalı.',
  fiyat_gecersiz: 'Fiyat hatalı.',
  kdv_gecersiz: 'KDV oranı hatalı.',
  stok_secilmeli: 'Stoktan bir parça seçin.',
  alis_fiyati_gecersiz: 'Alış fiyatı hatalı.',
  alis_fiyati_gerekli: 'Alış fiyatını yazın.',
  parcaci_gerekli: 'Borçlanmak için parçacı seçin.',
  parcaci_bulunamadi: 'Parçacı bulunamadı.',
  stok_karti_bulunamadi: 'Stok kalemi bulunamadı.',
  kalem_bulunamadi: 'Kalem bulunamadı.',
  maliyet_var: 'Bu parçanın alış fiyatı zaten girilmiş.',
  kalem_teklifte: 'Bu kalem onay bekleyen teklifte. Önce teklifi sonuçlandırın.',
  teklif_bos: 'Teklif için en az bir kalem seçin.',
  teklif_var: 'Bu iş emrinde zaten onay bekleyen bir teklif var.',
  teklif_bulunamadi: 'Teklif bulunamadı.',
  teklif_sonuclanmis: 'Bu teklif zaten sonuçlanmış.',
  teklif_kapali: 'Bu teklif için zaten karar verilmiş.',
  takip_gecersiz: 'Bu bağlantının süresi dolmuş ya da geçersiz.',
  // Cari ve mesaj (Dexie ledgerRepo.ts / dexieRepo.ts / workOrderRepo.ts ile aynı metinler)
  odeme_bulunamadi: 'Ödeme bulunamadı.',
  sadece_odeme_silinir: 'Sadece ödemeler silinebilir. Borç kaydı teslimden oluşur.',
  odeme_yontemi_hatali: 'Ödeme yöntemi hatalı.',
  sablon_bulunamadi: 'Şablon bulunamadı.',
  mesaj_bos: 'Mesaj metni boş olamaz.',
  // Stok, parçacı ve kasa (Dexie stockRepo.ts / supplierRepo.ts / cashRepo.ts / ortak/dogrulama.ts ile aynı metinler)
  parca_adi_gerekli: 'Parça adını yazın.',
  satis_fiyati_gecersiz: 'Satış fiyatı hatalı.',
  min_miktar_gecersiz: 'Minimum miktar hatalı.',
  birim_gecersiz: 'Birim hatalı.',
  maliyet_gecersiz: 'Birim maliyet hatalı.',
  miktar_hatali: 'Miktar hatalı.',
  parcaci_adi_gerekli: 'Parçacı adını yazın.',
  telefon_gecersiz: 'Telefon numarası hatalı. Örnek: 0532 000 00 01',
  tahsilat_gider_degil: 'Tahsilat, müşteriden ödeme alınarak girilir.',
  kasa_kaydi_bulunamadi: 'Kasa kaydı bulunamadı.',
  // Sıra önemli: 'kasa_kaydi_bagli:odeme' (müşteri ödemesine bağlı) 'kasa_kaydi_bagli'dan (parça alımına bağlı) önce aranır
  'kasa_kaydi_bagli:odeme': 'Bu kayıt bir müşteri ödemesine bağlı. Ödemeyi iş emrinden silin.',
  kasa_kaydi_bagli: 'Bu kayıt bir parça alımına bağlı, buradan silinemez.',
  tarih_gecersiz: 'Tarih hatalı.',
  sayilan_gecersiz: 'Sayılan para hatalı.',
  gun_kapali: 'Bu gün zaten kapatılmış.',
  // Çalışanlar ve davetler (Plan 3)
  eposta_gecersiz: 'E-posta geçersiz.',
  zaten_uye: 'Bu e-posta zaten dükkânınızda çalışıyor.',
  kendini_degistiremez: 'Kendi hesabınızı buradan değiştiremezsiniz.',
  sahip_degistirilemez: 'Dükkân sahibi değiştirilemez.',
  calisan_bulunamadi: 'Çalışan bulunamadı.',
  kayit_onay_bekliyor: 'Önce müşterinin kaydını onaylayın.',
  // Talep ve randevu (Plan 4)
  talep_durumu_uygun_degil: 'Bu talep için bu işlem artık yapılamaz.',
  talep_kapatilamaz: 'İş emrine dönmüş talep iptal edilemez.',
  cevap_eskidi: 'Dükkân yeni bir cevap yazdı; lütfen onu inceleyin.',
  aralik_dolu: 'Bu gün ve saat aralığı dolu.',
  aralik_uygun_degil: 'Bu gün ve saat aralığı seçilemez.',
  medya_siniri: 'En çok 4 fotoğraf ve 1 video eklenebilir.',
  arac_sahibi_degisti: 'Araç başka müşteriye devredilmiş; iş emri açılamaz.',
  arac_size_ait_degil: 'Bu araç bu müşteriye ait değil.',
  randevu_durumu_uygun_degil: 'Bu randevu için bu işlem artık yapılamaz.',
  musteri_kaydi_yok: 'Müşteri kaydı bulunamadı.',
  demo_talebi_bulunamadi: 'Demo talebi bulunamadı.',
};

const OTURUM_DOLDU = 'Oturumunuzun süresi doldu. Yeniden giriş yapın.';
const BAGLANTI_YOK = 'Bağlantı yok. İnternet gelince tekrar deneyin.';
const BEKLENMEYEN = 'Beklenmeyen bir hata oluştu.';

/**
 * Sunucu isteği kesin reddetti mi? Bağlantı / oturum / beklenmeyen hatada istek sunucuda tamamlanmış olabilir
 * (yanıt kaybolmuş); bu durumda geri alma (ör. yüklenen dosyayı silme) yapılmaz.
 */
export function sunucuReddettiMi(e: unknown): boolean {
  return e instanceof RepoError && ![BAGLANTI_YOK, OTURUM_DOLDU, BEKLENMEYEN].includes(e.message);
}

export function sqlHatasiniCevir(mesaj: string): RepoError {
  if (/JWT expired/i.test(mesaj)) return new RepoError(OTURUM_DOLDU);
  if (/Failed to fetch|NetworkError|Load failed/i.test(mesaj)) return new RepoError(BAGLANTI_YOK);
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
