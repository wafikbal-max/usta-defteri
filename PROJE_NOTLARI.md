# Proje notları

Projenin hafızası. Kararlar tarihle, kısa satırlarla eklenir. Çelişki varsa en yeni karar geçerli.

## Kararlar

- 03.12.2026 — Ruhsat okuma v1'e alındı. Uygulama içi kamera ve cihazda ML Kit kullanılacak (Android, ileride iOS). Sahip bilgileri ayrıştırılmaz, fotoğraf saklanmaz.

- **23.11.2026** — İlk sürüm: PWA + Capacitor APK, veri cihazda (Dexie). Aşama 1 (iş emri, veresiye) ve aşama 2 (stok, parçacı, kasa) bitti.
- **26.11.2026** — Ustayla (Ömer Usta, Konya) görüşüldü; istekler `gorusme/OZET.md`'de.
- **26.11.2026** — Sistem **çok dükkânlı** olacak: ilk müşteri Ömer Usta, başka dükkânlara da satılacak.
- **26.11.2026** — Konum: dükkân yönetimi + dükkânın müşteri uygulaması tek pakette (gerekçe `ARASTIRMA.md`).
- **26.11.2026** — Claude + Codex birlikte çalışacak: ortak kurallar `AGENTS.md`'de, git deposu başlatıldı.
- **26.11.2026** — Toplu kampanya mesajının asıl kanalı uygulama bildirimi olacak (ücretsiz). Otomatik toplu WhatsApp ücretli
  (Business API); WhatsApp tek tek gönderim ve acil durum için kullanılır.
- **26.11.2026** — ~~Supabase ayrı hesapta açılacak~~ → **Kendi VPS'imiz alınacak** (KVM 4, 16 GB RAM). Proje sayısı artacağı için
  WAFEX, Usta Defteri ve sonraki projeler aynı sunucuda, her biri kendi ayrı Supabase kurulumuyla çalışacak.
  Usta Defteri sunucudaki ilk proje olur (kullanıcısı yok, deneme için uygun); WAFEX ardından, kopyayla test edilip taşınır.

- **26.11.2026** — VPS **ertelendi**. v1 ve Ömer Usta pilotu **Supabase bulutunda**. Yapı: web paneli (usta) + tek mobil uygulama
  (girişe göre usta/müşteri). Tasarım: `docs/superpowers/specs/2026-11-26-usta-defteri-v1-tasarim.md`.
- **26.11.2026** — Codex, Claude'un terminalinden (CLI, salt okunur) inceleme ve kurucu kontrolü için çağrılır.

- **26.11.2026** — Sistem **sıfırdan** başlar (demo verisi taşınmaz; eski programın bilgileri ileride Excel'den aktarılır).
- **26.11.2026** — ~~Supabase: mevcut hesapta WAFEX'in yanında ayrı yeni proje~~ → Usta Defteri **yeni, ayrı bir Supabase hesabında** açılacak (Frankfurt).
- **26.11.2026** — Yeni kod **Türkçe** isimlerle; eski İngilizce kod toplu yeniden adlandırılmaz.
- **26.11.2026** — **Plan 1 (veritabanı) bitti**: `supabase/sema.sql`, `guvenlik.sql`, `islemler.sql`, `izinler.sql`; PGlite testleri 229/229.
- **26.11.2026** — Görünüm: **Plaka Mavisi** renkleri + **Manrope** yazı tipi (örnek: `tasarim/tema-ornekleri.html`).
- **27.11.2026** — Müşteri davet kodu hesabı ele geçiremez: o telefonla hesap varsa ve davetin kaydı bu hesaba bağlı değilse şifre değişmez, mevcut şifre istenir (`sifre_yanlis`). Şifre yenileme (kurtarma) yalnız kayıt zaten bu hesaba bağlıysa ve hesap yalnız davet eden dükkânda kullanılıyorsa yapılır; başka dükkânda da varsa reddedilir (`hesap_baska_dukkanda`). Davet önce tüketilir, sonra şifre yenilenir.
- **27.11.2026** — Kurtarmada "başka dükkânda mı" kontrolü ve davet tüketimi tek SQL çağrısında (`davet_kullan_kurtarma`, hesap kimliğine kilit); bağlama (`davet_kullan`) aynı kilidi alır.
- **27.11.2026** — Müşteri telefonu dükkân içinde tekildir (aynı dükkânda iki aktif müşteri aynı numarayı taşıyamaz).
- **27.11.2026** — Kasa yetkisiz çalışan kalemin adet/fiyatını değiştirince bağlı kasa çıkışı / parçacı borcu da yeni tutara gelir (maliyeti göremese de). Kapalı gün sorusu (`gun_kapali_mi`) yalnız üyelik ister.
- **27.11.2026** — Gün sonu, kapalı günü yeniden kapatınca üzerine yazar (Dexie ile aynı).
- **27.11.2026** — İşgal edilmiş numara kabul edilir: platform yöneticisi kimliği doğrular, ilgili `m<telefon>@musteri…` kullanıcısını siler, dükkân yeni davet üretir (`supabase/KURULUM.md`). Supabase'de herkese açık kayıt (**Allow new users to sign up**) **kapalı**.
- **27.11.2026** — İş emrinin durumu, numarası, müşterisi, aracı ve tarihleri doğrudan tablo yazımıyla değişmez (`is_emri_korunan_alanlar`); kalem başka iş emrine taşınamaz. Müşteri uygulamasının teklif kararı usta/link ile aynı kalem bazlı yolda (`teklif_kalem_karari_uygula`).
- **03.12.2026** — Usta telefonla gelen talep ve randevuyu kendisi kaydeder (`kaynak='dukkan'`; randevu doğrudan onaylı).
- **03.12.2026** — Talepte geçerli cevap **en son** cevaptır; eski cevap kabul edilemez (`cevap_eskidi`). Kabul edilen net fiyat iş emrine KDV hariç onaylı işçilik kalemi olarak geçer.
- **03.12.2026** — Talep/randevu yalnız bulutta (`TalepRepo`); demo modunda menü, ekran ve Bugün kartları gizli.
- **03.12.2026** — Talep fotoğraf/videosu özel `talep-medya` kovasında (yol `<dükkân>/<talep>/…`, en çok 4 foto + 1 video ≤30 sn, foto 1600 px JPEG), imzalı adres 1 saat. Sahip ayarlarda kullanılan alanı görür (%80'de uyarı).
- **05.12.2026** — Web paneli **Cloudflare Pages**'te (ücretsiz, ticari kullanıma izinli), adres **https://wafextr.xyz** (www de aynı siteye).
  Alan adı Natro'da kayıtlı, DNS yönetimi Cloudflare'de (ad sunucuları Cloudflare'e çevrildi). `*.pages.dev` adresleri Türkiye'den
  açılmıyor: kullanıcılara hep kendi alan adı verilir.
- **05.12.2026** — Hesaplar: ilk usta hesabı **platform yöneticisi (admin)** yapıldı; pilot boyunca Ömer Usta dükkânında sahip üyeliği
  de duruyor (destek için; pilot bitince `aktif=false`). Dükkâna ikinci bir sahip hesabı eklendi. Uygulamada admin ekranı yok:
  dükkân açma/abonelik Supabase'den yapılır; dükkâna bağlı olmayan hesap girişte "Bu hesap bir dükkâna bağlı değil" görür.
  Usta hesaplarında başkasına ait alan adı kullanılmaz (sıfırlama postası o alan adının sahibine gider); öneri
  `<dükkân kodu>@wafextr.xyz` + Cloudflare Email Routing ile yöneticinin postasına iletme.
- **06.12.2026** — Ustanın eski programı **Progratik**. Cari listesi CSV olarak alınabiliyor (1.675 kart; kart başına bir araç, plaka ve
  araç bilgisi kart adında). Dökümün biçim sorunları: Türkçe karakter kodlaması bozuk, başlık bir sütun kaymış, virgüllü alanlar
  tırnaksız, bazı satırlar bölünmüş. Hepsi aktarımda otomatik düzeltilecek.
- **06.12.2026** — **Eksik bilgili müşteriler olduğu gibi alınır** (kullanıcı kararı): 885 kartta telefon, 441 kartta ad yok.
  Müşteri tekrar gelince eksikler birlikte doldurulur; panel eksik bilgiyi uyarı olarak gösterir. Bunun için müşteri telefonu
  **isteğe bağlı** olacak (telefonsuz müşteriye davet gönderilemez). Bakiyelerin taşınması ve TC no ustaya sorulunca karara bağlanacak
  (`gorusme/SORULAR.md`).
- **09.12.2026** — Progratik aktarımı **iki turda** (kullanıcı kararı): ilk tur yalnız geçerli cep numarası olan kartlar
  (döküm: 1.673 kart → 622 müşteri, 663 araç; aynı numara = tek müşteri, araçları altında). Telefon zorunlu kalır; telefonsuz
  kartlar (995) ikinci turda, telefon isteğe bağlı olunca. Adsız karta "Adsız müşteri – PLAKA", aynı numarada farklı adlar
  varsa en sık geçen ad, diğerleri nota. Mükerrer önleme: kart kodu (`musteriler.aktarim_kodu`) + telefon; plaka dükkânda varsa araç atlanır.
- **06.12.2026** — **Kasa dönem özeti**: Kasa ekranında Gün / Hafta (pazartesi–pazar) / Ay / Tümü seçimi. Hafta, ay ve tümünde
  hareketler indirilmez; sunucu `kasa_donemi` yön + yöntem + kategoriye göre toplamları döner (kota dostu). Hareket listesi ve
  gün sonu yalnız "Gün"de.
- **13.12.2026** — wafextr.xyz'de giriş yapmamış web ziyaretçisine **tanıtım sayfası** (uygulama içinde, yaklaşım A); Android'de gösterilmez, panel/takip adresleri değişmedi. İletişim bilgileri `src/tanitim/iletisim.ts`'de yer tutucu, kullanıcı verecek.
- **14.12.2026** — Tanıtım sayfası v2: iki ekranlı açılış, "bir araç bir gün", teklif denemesi; yapılmamış özellikler "Yakında" etiketiyle (doğruluk kuralı `src/tanitim/icerik.ts` testlerinde). El yazısı notlar için Caveat yazı tipi yerel (`public/fonts`).
- **17.12.2026** — Ürünün adı **wafmobil** oldu (kullanıcı kararı). Telefonda görünen ad, PWA, sekme başlığı ve uygulama metinleri
  değişti; paket kimliği `app.ustadefteri` ve IndexedDB adı `usta-defteri` **bilerek aynı kaldı** (değişirse kurulu uygulama güncellenemez / cihazdaki veri kaybolur).
- **17.12.2026** — Ruhsat okuma (Android) yazıldı (Codex, `ruhsat-okuma` dalı). Alan kodları resmi düzene göre; gerçek ruhsatla ve
  gerçek cihazda henüz denenmedi. iOS projesi eklendi (`ios/`, CocoaPods, iOS 15.5); derleme Mac + Xcode ister.
- **17.12.2026** — Açılış animasyonu ve bildirim sesi (marka paketi "06 Uygulama"): telefon uygulaması soğuk açılınca
  `public/giris/wafmobil_intro.mp4` bir kez oynar (web sitesinde yok); sessiz mod/rahatsız etmeyin → sessiz, hareket azaltma
  veya video hatası → `wafmobil_static.png`. Açılış ekranları lacivert (#0E1D39). Bildirim sesi Android kanalı
  `wafmobil_bildirim` (res/raw) ve iOS paket kaynağı olarak hazır; **uygulamada henüz bildirim gönderen kod yok**
  (yerel/push eklentisi + Firebase/APNs kurulumu ayrı iş). Kanal sesi sonradan değişmez: ses değişirse yeni kanal kimliği.
- **17.12.2026** — Bakım ve muayene takibi (tasarım: `docs/superpowers/specs/2026-12-17-bakim-muayene-takibi-design.md`): araç başına
  bakım kaydı (`bakimlar`), "Yaklaşanlar" listesi, elle WhatsApp hatırlatması (`hatirlatmalar`). Otomatik bildirim yok (Firebase ile gelecek).
  Canlıya: `supabase/bakim.sql` → `izinler.sql`. Cihaz veritabanı sürüm 4.
- **17.12.2026** — Codex incelemesi (bakım + ruhsat): bakım silme yalnız sahip; km tahmini sunucu ve cihazda aynı kural
  (`arac_km_ozeti` ↔ `tahminiKm`), araç kaydının km'si yalnız alt sınır; formdaki km tahmin değil gerçek okuma. **Ertelenenler:**
  (1) ruhsatta sahip adının OCR başlığı kaçarsa marka/model alanına düşme riski — gerçek ruhsat fotoğraflarıyla geometrik
  dışlama yapılacak (usta zaten "Kontrol edin" ekranında görüp seçiyor, kendiliğinden kaydedilmez);
  (2) ~~`araclar_uye_guncelle` iki dükkâna üye kullanıcının aracın `dukkan_id`'sini değiştirmesine izin veriyordu~~ — **kapatıldı
  17.12.2026:** `guvenlik.sql`'de `dukkan_id`'si olan bütün tablolara `a_dukkan_degismez` tetikleyicisi (`dukkan_degistirilemez`;
  service_role dahil kimse taşıyamaz, bakim.sql kendi tablolarına bağlar), test `supabase/test/dukkan-degismez.test.mjs`;
  (3) Bugün/Araçlar sayacı için hafif bir sayım RPC'si (şimdilik yalnız gerçekten yaklaşan araçlar indiriliyor).
- **22.12.2026** — Tanıtım sayfası v3 (`tanitim-v3` dalı): logo renkleriyle düz renk blokları, Saira Condensed başlık, liftteki araç ve
  müşteri telefonu, takım panosu, yolda ilerleyen araç, damgalı teklif denemesi. Sayfa sistemin koyu modundan bağımsız. Kâğıt defter
  karşılaştırması ve Caveat yazı tipi kaldırıldı. `iletisim.ts` boşken asıl düğme denemeye gider; **WhatsApp numarası girilince**
  "Demo isteyin" olur.
- **22.12.2026** — "Demo isteyin" artık form: `demo-talebi` Edge Function → `demo_talepleri` (`supabase/demo.sql`), isteğe bağlı Resend e-postası; talepleri yalnız platform yöneticisi panelde görür (**Demo talepleri**). Kayıtlar 12 ay sonra silinir. Canlıya almadan önce KURULUM.md'deki adımlar yapılır ve `/gizlilik` sayfasındaki "Doldurulacak" alanları (`GizlilikSayfasi.tsx`, `iletisim.ts`) doldurulur.
- **24.12.2026** — **14 günlük ücretsiz deneme** (`ucretsiz-deneme` dalı): usta web'de `/ucretsiz-dene`'den kendi dükkânını açar; süre dolunca salt okunur (`dukkanlar.deneme_bitis`, boş = süresiz). **Uygulamada ve sitede ödeme ekranı yok** (kullanıcı kararı); ücretliye geçirme SQL ile. E-posta doğrulaması yok. Canlıya: SQL dosyaları sırayla (`deneme.sql` dahil) → `dukkan-ac` fonksiyonu (Enforce JWT kapalı), `calisan-katil` yeniden yüklenir → web; önce `/gizlilik` alanları ve `iletisim.ts` doldurulur.

## Açık sorular

- **İsim:** "ServisDefteri" adında bir rakip var; "Usta Defteri" adı kalacak mı?
- **Fiyat:** abonelik; tutar Salih abiyle görüşülünce netleşecek.

## Fikirler (ileride)

- **Özellik aç/kapat (17.12.2026, kullanıcının fikri):** uygulamaya zamanla çok özellik eklenecek, ama amaç basit ve herkesin
  kullanabileceği bir uygulama olmak. Bu yüzden her dükkân kullanmadığı özellikleri kapatabilmeli; kapalı özellik menüde ve
  ekranlarda görünmez. Kararı dükkân sahibi (usta / sanayideki patron) verir: istediği özelliği ekler, istemediğini çıkarır.
  Yapı esnek olmalı. Böylece özellik çoğalsa da basitlik ve sadelikten ayrılmayız. Şimdilik yalnız not; tasarımı sonra yapılacak.
- **Ana ilke (unutulmayacak):** her yeni özellikte önce "bu uygulamayı karmaşıklaştırıyor mu?" diye sorulur. Yeni özellik
  mümkünse kapatılabilir olur; temel ekranlar sade kalır.

## Canlı ortam

- **Supabase:** yeni ayrı hesap, proje `usta-defteri`, bölge eu-central-1 (Frankfurt), ücretsiz plan. Proje kimliği: `waibcuudgmjtzetdvvcu`.
  27.11.2026 (Plan 2 canlıya): altı SQL dosyası sırayla çalıştırıldı. Kontrol: 36 tablo, hepsinde RLS açık, 151 fonksiyon;
  anon yalnız `takip_goruntule` ve `takip_teklif_karari`'yı çağırabiliyor, hiçbir tabloya erişemiyor.
  Herkese açık kayıt kapalı. `davet-kullan` Edge Function yüklendi (JWT doğrulaması kapalı; yeni SECRET/PUBLISHABLE_KEYS okur).
  İlk dükkân açıldı: "Ömer Usta Oto Servis" (kod OMERUS), sahibi panelden eklenen usta hesabı. Telefon henüz girilmedi.
  Uygulama `.env.local` ile canlıya bağlı (dosya git dışında).
  05.12.2026: dokuz SQL dosyasının hepsi (Plan 4 dahil) KURULUM.md sırasıyla yeniden çalıştırıldı. Kontrol: yeni fonksiyonlar ve
  `talep-medya` kovası (özel, 25 MB) var; anon yine yalnız iki takip fonksiyonu; RLS'si kapalı tablo yok.
  Auth → URL Configuration: Site URL `https://wafextr.xyz`; yönlendirme `https://wafextr.xyz/**`, `https://www.wafextr.xyz/**`,
  `http://localhost:5173/**`.
- **Web paneli:** Cloudflare hesabında Pages projesi `usta-defteri`, GitHub `wafikbal-max/usta-defteri` → `main` dalına her push
  otomatik derlenip yayına çıkar (`npm run build`, çıktı `dist`). Ortam değişkenleri Cloudflare'de: `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_GENEL_ADRES=https://wafextr.xyz`, `NODE_VERSION=22` (`VITE_UYGULAMA_LINKI` henüz yok).
  Değişken değişince Deployments'tan yeniden derlemek gerekir. Cloudflare alan adı ayarı: Caching → Browser Cache TTL =
  **Respect Existing Headers** (yoksa `public/_headers`'daki `sw.js` no-cache kuralı ezilir, yeni sürüm 4 saat gecikir).
  Canlıda görüldü (05.12.2026): giriş, Bugün sayaçları, Talepler, Randevular ekranları; `/takip/…` doğrudan açılıyor; konsol temiz.

## Sıradaki iş

**Bekleyen (06.12.2026): Ödeme sözü ve bildirimi.** Tasarım onaylandı: `docs/superpowers/specs/2026-12-06-odeme-sozu-bildirimi-design.md`.
Plan yazıldı, **kullanıcı henüz onaylamadı ve yürütme yolunu seçmedi** (öneri: bu oturumda sırayla, sonda tek bağımsız inceleme):
`docs/superpowers/plans/2026-12-06-odeme-sozu-bildirimi.md`. Kod yazılmadı. Firebase hesabı kullanıcı tarafından açılacak.

Plan 2 uçtan uca denendi (27.11.2026): usta girişi, araç, iş emri (2026-0001), kalem/KDV, teklif, girişsiz takip linki ve onay,
tek işlemde teslim + borç + ödeme, kasa, davet kodu deneme sınırı (6. denemede 429) canlıda çalışıyor.
Test kayıtları canlıda BIRAKILDI (kullanıcı kararı): araç 42 TST 001, "Test Müşteri", iş emri 2026-0001; sayaç sıfırlanmadı.

1. Küçük düzeltmeler: canlı modda "Örnek verileri yükle" düğmesi gizlenmeli (basınca hata veriyor); iş emri ekranındaki
   "Şimdilik veriler bu cihazda…" takip metni canlıda yanlış.
2. **Plan 3** (web paneli) — plan: `docs/superpowers/plans/2026-11-27-plan-3-web-paneli.md`. Görev 1–11 bitti, yerel dal
   `plan-3-web-paneli` (son commit 85fc466, push yok). Codex incelemesi yapıldı, bulgular düzeltildi.
   **Canlıda (02.12.2026):** yedi SQL dosyası çalıştırıldı (izin kontrolü doğru), `calisan-katil` Edge Function yayında (Verify JWT kapalı).
   **Kalan (Codex yapabilir):** kullanıcı uçtan uca denemeyi yapar (müşteri daveti, çalışan daveti, `/calisan-katil` ile katılma,
   çalışanı çıkarma); sorun çıkarsa düzelt + test. Sonra `Kararlar`'a ekle: çalışan e-posta + davet kodu + Edge Function ile katılır,
   şifresi davetle yenilenmez; alış fiyatını sonradan kasa yetkilisi girer; gün sonu yeniden kapatılınca eski kapanış geçmişe yazılır.
   Ertelenen: panel listesi yenilenince 200'den fazla yüklenmiş satır düşüyor (`src/panel/useSayfali.ts`).
   Kullanıcı onaylarsa dal `main`'e birleştirilir. Ardından **Plan 4** (talep, mesaj, randevu) — planı Claude yazar.
3. **Plan 4** (talep, mesaj, randevu) — plan: `docs/superpowers/plans/2026-12-03-plan-4-talep-randevu.md`. Görev 1–7 yazıldı ve
   testleri geçiyor; dal `plan-4-talep-randevu` (Plan 3 dalından), **commit yok**. Codex incelemesi yapıldı (03.12.2026), 7 bulgu
   düzeltildi. `main`'e birleştirildi; **SQL'ler canlıda (05.12.2026)**, ekranlar https://wafextr.xyz'de canlı veriyle açılıyor.
   **Uçtan uca denendi (05.12.2026, canlı):** telefonla talep (Test Müşteri / 42 TST 001) → net fiyat cevabı (1.500 ₺) → mesaj →
   randevu (7 Aralık sabah, Pazar kapalı görünüyor) → Randevular'da "Geldi" → iş emri 2026-0002 ("Kabul", şikâyet talepten) →
   talep "İş emrine döndü". Randevu ayarları ekranı açılıyor (değiştirilmedi). Konsol temiz. Test kayıtları canlıda bırakıldı.
   Küçük not: randevu seçiminde kapalı gün düğmelerinin erişilebilirlik etiketi "(dolu)" diyor, "(kapalı)" olmalı.
   Müşteri tarafı (uygulamadan talep, cevabı kabul, medya yükleme) mobil uygulamayla (Plan 5) denenecek.
4. **Şifremi unuttum / şifre değiştir** yok: 05.12.2026'da sahip şifresi SQL Editor'den elle yenilendi. Panele kurtarma
   (`resetPasswordForEmail` → `/sifre-yenile`) ve Ayarlar'a şifre değiştirme eklenmeli.
5. APK'yı canlı adresle yeniden derle (`npm run build` → `npx.cmd cap sync android`; `.env.local`'da `VITE_GENEL_ADRES=https://wafextr.xyz`).
6. **Ruhsat okuma** — Görev 1–4 yazıldı (`ruhsat-okuma` dalı). Kalan: 2–3 karartılmış ruhsat fotoğrafıyla alan tablosunu doğrulamak,
   Android cihazda uçtan uca deneme, Mac'te iOS derlemesi.
7. **Bakım ve muayene takibi** — yazıldı (`ruhsat-okuma` dalı). Canlıya almak için `bakim.sql` ve `izinler.sql` SQL Editor'de çalıştırılır.
8. Müşteri davet koduyla ilk giriş mobil uygulamada (Plan 5) gerçek telefonla denenecek.
9. **Progratik'ten aktarma** — 1. tur (telefonu olanlar) yazıldı: Müşteriler → "Eski kayıtları aktar" (yalnız sahip),
   `src/domain/progratik.ts`, `src/lib/tabloOku.ts`, `supabase/aktarim.sql`. Canlıya: `aktarim.sql` → `izinler.sql` çalıştırılır,
   önce boş deneme dükkânında denenir. 2. tur (telefonsuz kartlar): plandaki Görev 1–3 (telefon isteğe bağlı + eksik bilgi uyarısı).
   Ustaya sorulacaklar: `gorusme/SORULAR.md`.
