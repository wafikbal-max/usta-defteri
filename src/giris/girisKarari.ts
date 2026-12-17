/**
 * Uygulama açılış animasyonu (wafmobil_intro.mp4) kararları. Saf fonksiyonlar; bileşen yalnız bunları çağırır.
 *
 * - Yalnız telefon uygulamasında (Android/iOS) ve uygulama soğuk açıldığında bir kez oynar.
 *   Arka plandan dönüşte WebView yeniden yüklenmez, oturum bayrağı da tekrar oynamayı engeller.
 * - Hareket azaltma açıksa video yerine sabit görsel gösterilir.
 */

export type GirisTuru = 'yok' | 'video' | 'sabit';

/** Bu açılışta gösterildi bayrağı (sessionStorage: uygulama süreci kapanınca silinir). */
export const GIRIS_BAYRAGI = 'wafmobil_giris_gosterildi';

export const GIRIS_VIDEO = '/giris/wafmobil_intro.mp4';
export const GIRIS_SABIT = '/giris/wafmobil_static.png';

/** Video 5 sn; takılırsa kullanıcı en fazla bu kadar bekler. */
export const VIDEO_UST_SINIR_MS = 9000;
/** Sabit görsel (hareket azaltma / video hatası) ekranda kalma süresi. */
export const SABIT_SURE_MS = 1500;
/** Animasyon bitince oturum hâlâ yükleniyorsa en fazla bu kadar beklenir. */
export const OTURUM_BEKLEME_MS = 3000;
/** Uygulamaya yumuşak geçiş (kararma) süresi. */
export const GECIS_MS = 400;

export function girisTuru(d: {
  yerelUygulama: boolean;
  buAcilistaGosterildi: boolean;
  hareketAzalt: boolean;
}): GirisTuru {
  if (!d.yerelUygulama || d.buAcilistaGosterildi) return 'yok';
  return d.hareketAzalt ? 'sabit' : 'video';
}

/**
 * Korna sesi çalınsın mı?
 * - Android: cihaz sessiz/titreşimde ya da "Rahatsız etmeyin" açıksa sessiz.
 * - iOS: sessiz anahtarı uygulamaya bildirilmez; ses oturumu "ambient" yapılabiliyorsa
 *   sistem sessiz anahtarına kendisi uyar (iOS 16.4+). Yapılamıyorsa güvenli taraf: sessiz.
 * - Durum öğrenilemezse (eklenti yok/hata) sessiz.
 */
export function sesliOynasinMi(d: {
  platform: string;
  cihazSessiz?: boolean;
  iosAmbientAyarlandi?: boolean;
}): boolean {
  if (d.platform === 'android') return d.cihazSessiz === false;
  if (d.platform === 'ios') return d.iosAmbientAyarlandi === true;
  return false;
}
