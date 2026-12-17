# Telefon bildirim altyapısı (Android + iOS, "tit tit" sesi) — tasarım

Tarih: 17.12.2026 · Durum: onay bekliyor

## Amaç ve neden

wafmobil'in bildirimleri telefona markanın sesiyle ("tit tit" çift korna, `wafmobil_tit_tit.wav`) gelsin:
uygulama açıkken, arka plandayken ve kapalıyken. Uygulama Android'de ve **App Store'dan iPhone'da** yayınlanacak.

Bugün uygulamada bildirim gönderen hiçbir şey yok. Ses kaynakları hazır (Android kanalı `wafmobil_bildirim`, iOS paket
kaynağı; bkz. açılış animasyonu işi, 17.12.2026). Bu iş, sonraki bildirimlerin (ödeme sözü, araç hazır, randevu, kampanya)
üstüne kurulacağı **genel altyapıyı** kurar. İlk gerçek kullanıcısı ödeme sözü hatırlatması olur
(`docs/superpowers/specs/2026-12-06-odeme-sozu-bildirimi-design.md`); o planın 6. ve 7. görevlerindeki bildirim kısmı
buraya taşınır, ödeme sözü bu altyapıyı kullanır.

## Hedefler

- Usta/çalışan girişten sonra telefon bir kez bildirim izni ister; cihaz adresi kullanıcıya bağlanır, çıkışta silinir.
- Ayarlar'da **"Telefon bildirimleri"** satırı: açık/kapalı anahtarı ve **"Bildirimleri dene"** düğmesi. Deneme bildirimi
  yalnız basan kişinin kendi cihazlarına gider.
- Sunucuda tek bir gönderim modülü: Android'e Firebase (FCM HTTP v1), iPhone'a doğrudan Apple (APNs).
- Ses her durumda **bir kez** çalar; sessiz mod, "Rahatsız etmeyin" ve kullanıcının bildirim ayarlarına uyulur.
- Bildirime dokununca ilgili ekran açılır (verideki `yol`; deneme bildiriminde Ayarlar).

## Hedef dışı

- Ödeme sözü özelliğinin kendisi (kendi planı var; bu altyapıyı kullanacak).
- Müşteri uygulamasına bildirim, kampanya gönderimi, web tarayıcısına bildirim.
- Uygulama içi bildirim geçmişi ekranı (tablo var, ekran sonra).
- Yerel (sunucusuz) bildirim eklentisi.

## Başarısızlık sayılacak durumlar

- Aynı bildirimde sesin iki kez çalması (sistem + uygulama).
- Telefon sessizdeyken uygulamanın kendi kornayı çalması.
- Başka kullanıcının/dükkânın cihazına bildirim gitmesi; birinin başkası adına deneme bildirimi tetiklemesi.
- Gizli anahtarların (Firebase hizmet hesabı, Apple `.p8`) koda, uygulamaya, git'e ya da loglara girmesi.
- "Bildirimleri dene" düğmesiyle sınırsız gönderim (kota/kötüye kullanım).

## Kısıtlar

- Yeni bağımlılık yalnız `@capacitor/push-notifications` (Capacitor 8 uyumlu sürüm).
- Gizli anahtarlar yalnız Supabase Secrets'ta. `android/app/google-services.json` git dışında (`.gitignore`).
- Supabase MCP salt okunur; SQL dosyası yazılır, kullanıcı çalıştırır. Edge Function'lar mevcut düzende
  (`supabase/functions/<ad>/index.ts` + test edilebilir `mantik.ts`).
- Mevcut tablolar kullanılır: `bildirim_cihazlari` (token, platform, kullanıcı), `bildirim_kayitlari`. RLS gevşetilmez.
- Kişisel veri (ad, plaka, token) loglanmaz; yalnız sayılar.
- Sadelik ilkesi: Ayarlar'da tek satır, tek anahtar, tek deneme düğmesi.

## Yaklaşımlar

1. **Android Firebase'den, iOS doğrudan Apple'dan (seçilen).** Capacitor eklentisi Android'de FCM adresi, iOS'ta APNs
   adresi verir; sunucu platforma göre gönderir. Uygulamaya tek bağımlılık, iOS projesine Firebase SDK girmez.
2. Her ikisi Firebase'den. iOS'a Firebase SDK (ek eklenti ya da elle kurulum) gerekir; uygulama büyür, Xcode bakımı artar.
3. Yalnız yerel bildirim. Başka cihazdan gelen olaylar ve anlık bildirimler çalışmaz. Elendi.

Kullanıcı nasıl yapılacağını Claude'a bıraktı; Claude 1'i seçti (en az bağımlılık, App Store gönderiminde ek iş yok).

## Tasarım

### Uygulama (Android + iOS)

- `src/lib/telefonBildirimi.ts` (ya da benzeri): `baslat`, `durdur`, `dene`. Yalnız `Capacitor.isNativePlatform()`.
  - Usta oturumu açılınca ve Ayarlar'daki anahtar açıksa: izin sor (ilk kez) → `register` → token
    `bildirim_cihazi_kaydet(token, platform)` ile kaydedilir. Çıkışta ve anahtar kapatılınca `bildirim_cihazi_sil(token)`.
  - Anahtar durumu cihazda saklanır (kullanıcının bu telefondaki tercihi). İzin reddedildiyse satır "Telefon ayarlarından
    izin verin" der.
- **Ses bir kez çalar:**
  - Uygulama kapalı/arka planda: sesi sistem çalar (Android kanal `wafmobil_bildirim`, iOS `aps.sound`).
  - Uygulama açıkken: sistem bildirimi gösterilmez (iOS `presentationOptions: []`; Android FCM bildirimi ön planda zaten
    gösterilmez). Uygulama `pushNotificationReceived` ile kısa bir uyarı (mevcut toast/feedback) gösterir ve sesi
    **bir kez** çalar. Bildirim kimliği (`veri.id`) hatırlanır; aynı kimlik ikinci kez ses çıkarmaz.
  - Ön planda ses yalnız cihaz sessiz değilken: Android'de mevcut `SesDurumu` eklentisi, iOS'ta ses oturumu `ambient`
    (açılış animasyonundaki kural, `sesliOynasinMi`). Ses dosyası web varlıklarına da kopyalanır (`public/ses/`), uygulama
    paketine girer, internet gerekmez.
- Bildirime dokunma (`pushNotificationActionPerformed`): `veri.yol` uygulama içi bir yol ise oraya gider; değilse ana sayfa.
  Yol doğrulaması saf fonksiyon, testli (dış adres/garip değer kabul edilmez).

### iOS proje ayarları

- Push Notifications yeteneği: `App.entitlements` (`aps-environment`) + pbxproj bağlantısı.
- `AppDelegate`: `didRegisterForRemoteNotificationsWithDeviceToken` / `didFailToRegister…` Capacitor'a iletilir
  (eklentinin istediği kod).
- `capacitor.config.ts`: `plugins.PushNotifications.presentationOptions: []`.

### Android ayarları

- `google-services.json` → `android/app/` (git dışı). Gradle eklentisi şablonda dosya varsa zaten uygulanıyor.
- `POST_NOTIFICATIONS` izni eklentiden gelir. Kanal ve varsayılan kanal manifest kaydı hazır.

### Sunucu

- SQL (`supabase/uygulama.sql` ya da yeni `bildirim.sql`): `bildirim_cihazi_kaydet`, `bildirim_cihazi_sil`
  (yalnız `auth.uid()`; aynı token başka kullanıcıdaysa yeni kullanıcıya geçer; token uzunluk üst sınırı; anon çağıramaz).
- Ortak gönderim modülü (Edge Function'ların paylaştığı dosya): `gonder(kullaniciIdleri, {baslik, metin, veri})`
  → `bildirim_kayitlari`'na yazar, kullanıcıların cihazlarını bulur, platforma göre gönderir:
  - Android: FCM HTTP v1, `android.notification.channel_id = "wafmobil_bildirim"`, `sound = "wafmobil_tit_tit"`.
  - iOS: APNs HTTP/2, ES256 JWT (`.p8`, Key ID, Team ID), `aps.sound = "wafmobil_tit_tit.wav"`, `apns-topic = app.ustadefteri`.
  - Geçersiz token (FCM `UNREGISTERED`, APNs `BadDeviceToken`/`Unregistered`) silinir.
- Edge Function `bildirim-dene`: oturum açmış kullanıcı (JWT zorunlu), yalnız kendi cihazlarına deneme bildirimi.
  Kullanıcı başına sınır (ör. dakikada 1, günde 10); sınır `bildirim_kayitlari` sayımından.
- Secrets: `FIREBASE_HIZMET_HESABI` (JSON), `APNS_ANAHTARI` (.p8 içeriği), `APNS_ANAHTAR_ID`, `APNS_TAKIM_ID`.

### Kurulum (işin sonunda)

- Claude (kullanıcının tarayıcısında, kullanıcının hesabıyla): Firebase projesi + Android uygulaması (`app.ustadefteri`),
  `google-services.json`'ı projeye koymak; Apple Developer'da App ID için Push Notifications'ı açmak;
  Edge Function'ları yüklemeye hazırlamak; `supabase/KURULUM.md`'ye adımları yazmak.
- Kullanıcı: Firebase hizmet hesabı anahtarını ve Apple `.p8` anahtarını indirip Supabase Secrets'a yapıştırmak
  (gizli anahtarları Claude görmez/girmez); SQL dosyasını SQL Editor'de çalıştırmak; telefonda denemek.

## Claude'un kendi kararları (kullanıcı düzeltebilir)

- iOS doğrudan APNs; Firebase yalnız Android.
- Bildirim izni ilk usta girişinden sonra istenir (açılışta değil).
- Ayarlar'daki anahtar cihaz başına (bu telefonda bildirim al / alma).
- Deneme sınırı: dakikada 1, günde 10.
- Ön planda sistem bildirimi yerine uygulama içi kısa uyarı + tek ses.

## Yapacak kişiye kalanlar

- APNs ortamı: Xcode'dan kurulan sürüm "sandbox", TestFlight/App Store "production". Önerilen: önce production, `BadDeviceToken`
  gelirse sandbox'ı dene (ya da kayıtta ortamı sakla) — testli seçim.
- Ortak modülün Edge Function'lar arasında nasıl paylaşılacağı (`supabase/functions/_ortak/`).
- Uyarının tam görünümü mevcut `feedback` bileşeniyle; metinler kısa Türkçe.
- Testler: yol doğrulama, tek-ses kuralı (aynı kimlik ikinci kez çalmaz, sessizde çalmaz), gönderim mantığı (sahte FCM/APNs:
  platform seçimi, yük biçimi, geçersiz token silme, sınır), SQL yetki testleri (başkasının token'ı, anon).
