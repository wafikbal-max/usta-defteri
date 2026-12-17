# Ödeme sözü ve bildirimi — tasarım

Tarih: 06.12.2026 · Durum: onay bekliyor

## Amaç

Veresiyesi olan müşteri "şu gün öderim" der. Usta bunu müşteriye kaydeder. O gün gelince:

- **Uygulamada ve web panelinde** üstte bir uyarı şeridi çıkar, **dokunulana kadar kaybolmaz**.
- **Telefona bildirim** gelir (uygulama kapalı olsa da).

Neden: verilen ödeme sözü unutulmasın, tahsilat zamanında istensin. 811 borçlu müşterisi olan bir dükkânda
(`gorusme/SORULAR.md`) bu hatırlatmalar ustanın aklında tutulamaz.

## Hedefler

- Müşteri sayfasından ve Veresiye listesinden ödeme sözü ekleme: tarih (zorunlu), tutar (isteğe bağlı), not (isteğe bağlı).
- Ödeme günü gelen ya da geçmiş sözler için kalıcı uyarı şeridi (uygulama + panel, aynı bileşen).
- Ödeme günü sabahı telefona bildirim; bildirime dokununca müşterinin sayfası açılır.
- Müşteri ödeyince söz kendiliğinden kapanır.
- Veresiye listesinde sözü olan müşterinin yanında söz tarihi; geçmişse kırmızı.

## Hedef dışı

- Müşteriye otomatik mesaj göndermek (mevcut WhatsApp "Borç hatırlatma" düğmesi yeterli; şerit oraya kısa yol verir).
- Web tarayıcısına (panel) anlık bildirim. Panelde yalnız şerit.
- iOS. Altyapı hazır kalır, derlenmez.
- Müşteri uygulamasına bildirim (bu iş ustaya yöneliktir).

## Başarısızlık sayılacak durumlar

- Usta dokunmadan şeridin kaybolması.
- Aynı söz için her gün tekrar tekrar telefon bildirimi gelmesi (usta bildirimleri kapatır).
- Başka dükkânın ya da yetkisi olmayan çalışanın söz/borç bilgisini görmesi.
- Uygulama her açılışta tüm borçluları indirmek zorunda kalması (Supabase kotası).

## Kısıtlar

- Para kuruş, toplam/bakiye saklanmaz (`AGENTS.md`). Sözün "tutuldu" durumu kayıtlardan hesaplanır.
- Canlı veritabanı değişikliği SQL dosyasıyla; kullanıcı çalıştırır (ya da izin verirse Claude, Chrome'dan, bu oturumdaki gibi).
- Gizli anahtarlar (Firebase hizmet hesabı) yalnız Supabase Secrets'ta; git'e ve uygulamaya girmez.
- Ücretsiz servisler: Firebase Cloud Messaging ücretsiz; Supabase ücretsiz planında `pg_cron` ve `pg_net` var.
- v1 tasarımı bildirimi zaten Firebase + Edge Function olarak planlamış; şemada `bildirim_cihazlari` ve
  `bildirim_kayitlari` tabloları hazır ve RLS'li. Bu iş o altyapıyı ilk kullanan özellik olur.
- Uygulama ve panel aynı React kodu (`Kabuk` geniş ekranda panel, dar ekranda sekmeli). Şerit bir kez yazılır.

## Yaklaşımlar

1. **Ayrı "ödeme sözü" kaydı (seçilen).** Yeni tablo; her söz ayrı satır, geçmiş tutulur. Kısmi ödemelerle karışmaz,
   kim gördü / ne zaman gördü izlenir.
2. Borç kaydına vade tarihi. Söz genelde toplam hesap içindir; kısmi ödemede hangi borcun kapandığı belirsiz. Elendi.
3. Müşteri kartına tek "sonraki ödeme günü". Geçmiş yok, gördü bilgisi yok. Elendi.

Kullanıcı 1'i seçti ve telefon bildiriminin **şimdi** yapılmasını istedi.

## Tasarım

### Veri

Yeni tablo `odeme_sozleri` (Dexie'de karşılığı, yeni şema sürümü + geçiş testi):

| alan | not |
|---|---|
| `id`, `dukkan_id`, `musteri_id` | |
| `soz_tarihi` date | müşterinin ödeyeceğini söylediği gün (İstanbul günü) |
| `tutar` bigint null | kuruş; boşsa "tüm borç" |
| `not_metni` text | |
| `olusturan`, `olusturma` | |
| `goruldu` timestamptz null, `goren` uuid null | şeride dokunulunca dolar (dükkân geneli) |
| `iptal` timestamptz null | usta sözü silerse / yeni söz eskisinin yerine geçerse |
| `bildirim_gonderildi` timestamptz null | telefon bildirimi bir kez gider |

Kural: bir müşterinin aynı anda **tek açık sözü** olur. Yeni söz eklenince açık olan eskisi `iptal` edilir (geçmişte kalır).

**Söz durumu** (domain'de saf fonksiyon, SQL'de aynısı; testli):

- `tutuldu`: söz eklendikten sonraki ödemelerin toplamı ≥ `tutar` **ya da** müşterinin bakiyesi ≤ 0 (tutar boşsa yalnız bakiye).
- `iptal`: `iptal` dolu.
- `bekliyor`: söz günü gelmedi.
- `gunu_geldi`: söz günü bugün ya da geçmiş, tutulmadı. Şeritte görünür (`goruldu` boşsa).

### Şerit (uygulama + panel)

- `Kabuk`'ta sayfa başlığının üstünde amber şerit (amber = onay bekliyor/dikkat; `tokens.css`).
- Tek söz: "Bugün ödeme günü: Ahmet Y. · 2.500 ₺". Birden çok: "3 müşterinin ödeme günü geldi" → dokununca kısa liste.
- Dokunmak = o söz **görüldü** (dükkân geneli; kim gördüğü kaydedilir) ve müşterinin sayfası açılır.
  Listede her satır ayrı dokunulur; "Hepsini gördüm" düğmesi de olur.
- Görüldükten sonra şerit o söz için çıkmaz. Müşteri hâlâ ödemediyse Veresiye listesinde söz tarihi kırmızı kalır;
  usta yeni tarih girebilir.
- Veri: tek küçük sorgu `odeme_sozu_uyarilari()` → yalnız günü gelmiş, görülmemiş, tutulmamış sözler (ad, tutar, bakiye).
  Uygulama açılınca, ön plana gelince ve 15 dakikada bir sorulur. Gerçek zamanlı abonelik yok (kota).

### Kimler görür

- Dükkân sahibi ve kasa yetkisi olan çalışan (borç tahsilatı para işi). Diğer çalışan şeridi ve bildirimi görmez.
  Sunucuda `kasa_gorebilir_mi` ile zorlanır.

### Telefon bildirimi

1. **Uygulama tarafı:** `@capacitor/push-notifications` eklentisi (yeni bağımlılık; Capacitor'da Firebase bildirimini almanın
   standart yolu). Girişten sonra, yalnız Android uygulamasında izin istenir (Android 13+), alınan adres
   `bildirim_cihazi_kaydet(token, 'android')` ile kaydedilir; çıkışta silinir. Bildirime dokununca `/musteri/:id` açılır
   (tek söz) ya da `/veresiye` (birden çok).
2. **Sunucu:** Edge Function `odeme-sozu-bildir`. Her sabah **09:00 İstanbul** `pg_cron` + `pg_net` ile çağrılır
   (çağrı gizli bir başlıkla korunur; anahtar Vault'ta). İşlev:
   günü gelmiş, tutulmamış, iptal edilmemiş ve `bildirim_gonderildi` boş sözleri bulur; dükkân başına yetkili her kullanıcıya
   **tek** bildirim yazar (`bildirim_kayitlari`, tür `odeme_sozu`) ve Firebase'e gönderir; sözleri `bildirim_gonderildi` ile işaretler.
   Geçersiz cihaz adresleri silinir.
3. Gün içinde, o güne söz eklenirse telefon bildirimi gitmez (usta zaten ekranda); şerit görünür.

### Arayüz yerleri

- Müşteri sayfası (`MusteriDetaySayfasi`) ve Veresiye'de (`CreditScreen`) "Ödeme sözü" düğmesi → alt sayfa: tarih
  (hızlı seçim: Yarın / 1 hafta / Ay sonu / tarih seç), tutar, not. Açık söz varsa gösterilir, "Değiştir" / "Sil".
- Veresiye listesinde satırda "Söz: 12 Aralık" (geçmişse kırmızı, bugünse amber).

### Kullanıcının yapacakları (yalnız kendisinin yapabileceği)

- Firebase'de proje açmak, Android uygulamasını (`app.ustadefteri`) eklemek, `google-services.json` indirmek,
  hizmet hesabı anahtarını Supabase Secrets'a koymak. Adım adım tarif `supabase/KURULUM.md`'ye yazılır.
- Supabase'de `pg_cron` ve `pg_net` eklentilerini açmak (SQL ile; dosyada hazır).
- Yeni APK'yı ustanın telefonuna kurmak.

## Claude'un kendi kararları (kullanıcı düzeltebilir)

- "Görüldü" dükkân geneli: bir kişi dokununca herkesten kalkar. (Tek ustalı dükkânda fark etmez.)
- Bildirimi yalnız sahip + kasa yetkilisi alır.
- Bildirim saati 09:00, sabit (ayar yok).
- Söz başına tek telefon bildirimi; tekrar etmez.
- `google-services.json` git dışında tutulur (gizli değil ama dükkâna özel ayar; güvenli taraf).
- Web paneline tarayıcı bildirimi yok.

## Yapacak kişiye kalanlar

- Şeridin tam görünümü (`tokens.css` içinde), liste açılımının biçimi.
- SQL'de söz durumunun nasıl hesaplanacağı (görünüm ya da fonksiyon), Edge Function'ın Firebase HTTP v1 çağrısı.
- Dexie (demo) tarafında şerit çalışır; telefon bildirimi yalnız bulutta.
- Testler: domain (durum kuralları), repo sözleşmesi (Dexie + PGlite), SQL yetki testleri (başka dükkân / yetkisiz çalışan /
  anon), geçiş testi.
