# Usta Defteri v1 — Tasarım

Tarih: 26.11.2026 · Durum: son taslak (kullanıcı onayı bekliyor)
Kaynaklar: `gorusme/OZET.md` (ustanın istekleri), `ARASTIRMA.md` (rakipler), `PROJE_NOTLARI.md` (kararlar), `README.md` (mevcut kod).

## 1. Amaç ve neden

Ömer Usta (Konya, oto bakım servisi) **müşterilerinin sorunlarını çözen ve böylece daha çok kişiye yayılan** bir sistem istiyor.
Müşterinin aklında şu kalmalı: "aracımda bir sorun olursa dükkâna hemen ulaşırım."

Bugün elimizde yalnız ustanın telefonunda çalışan bir defter var (iş emri, teklif, veresiye, stok, kasa — veri cihazda).
v1 bunu **usta ile müşterinin aynı veriyi canlı paylaştığı** bir sisteme çevirir.

Sistem baştan **çok dükkânlı** kurulur: ilk müşteri Ömer Usta, sonra başka dükkânlara abonelikle satılır.

## 2. Hedefler

1. **İki giriş, tek veri:** usta (ve çalışanları) ile müşteri ayrı girer; biri bir şey değiştirince öbürü anında görür.
2. **Müşteri dükkâna kolayca ulaşır:** sorun bildirir, teklif ister, randevu alır, yazar, arar, acil durumda tek tuşla yardım ister.
3. **Usta her şeyi tek yerden yönetir:** web panelinde müşterinin bütün geçmişi (talepler, cevaplar, randevular, işler, ödemeler, mesajlar) kayıtlı.
4. **Yayılma:** kampanya bildirimi, kolay müşteri kaydı, eski müşteri listesini içe aktarma.

## 3. Hedef olmayanlar (v1'de yok)

- Puan/indirim, çekiliş, üyelik paketleri
- Araç alım-satım ilanları
- Muayene/sigorta/kasko **otomatik hatırlatma** (tarihler v1'de kaydedilir, hatırlatma sonraki sürüm)
- Ruhsat fotoğrafından otomatik okuma (OCR)
- E-fatura / e-arşiv
- Etkinlik/bilet, çekici/transfer
- Online ödeme (ödeme dükkânda; kayıt sistemde)
- Otomatik toplu WhatsApp (ücretli Business API) — kampanyalar uygulama bildirimiyle gider
- Çevrimdışı çalışma (bkz. §8)
- iOS mağaza yayını (bkz. §9; yapı iOS'a hazır, yayın sonraki adım)

## 4. Başarısızlık sayılacak durumlar (anti-hedefler)

- Bir dükkânın, başka bir dükkânın müşterisini/verisini görebilmesi. Bir müşterinin başka müşterinin aracını görebilmesi.
- 60 yaşındaki ustanın ya da ilk kez uygulama indiren müşterinin yardım almadan temel işi yapamaması.
- Müşteriye bildirim yağdırıp uygulamanın silinmesine yol açmak.
- Para hesabında (kuruş, KDV, bakiye, stok) mevcut kurallardan sapma.
- Supabase ücretsiz kotasını gereksiz trafikle (tam liste indirme, sık tazeleme) bitirmek. (WAFEX'te yaşandı.)

## 5. Kısıtlar

- **Sunucu:** Supabase (bulut, ücretsiz plan başlangıçta). VPS'e taşınma ileride; kod Supabase'e özgü olmayan iş kurallarını `src/domain`'de tutar.
- **Güvenlik:** `anon` hiçbir tabloya doğrudan erişemez; her şey RLS. Yazma işlerinin kritik olanları SQL fonksiyonlarıyla
  (WAFEX'teki `kurye_siparis_ilerlet` örneği). `service_role` anahtarı yalnız Edge Function'da.
- **Mevcut iş kuralları korunur:** para kuruş, toplamlar saklanmaz, iş emri teslimde kilitlenir, teklif onaylanmadan toplama girmez,
  borç iş emri açıldığındaki sahibe yazılır, stok hareketlerden hesaplanır (bkz. `README.md`). 132 mevcut test geçmeye devam eder.
- **Ücretli servis yok (v1):** SMS, WhatsApp Business API, ücretli harita kullanılmaz. Bildirim için Firebase Cloud Messaging (ücretsiz).
- **KVKK:** müşteri kaydında açık rıza (KVKK) ve kampanya izni ayrı ayrı tutulur; kampanya yalnız izinli müşteriye gider.
- **Windows geliştirme ortamı:** `npx.cmd`; iOS derlemesi için Mac yok.

## 6. Yaklaşımlar

| Yol | Özet | Neden seçilmedi / seçildi |
|---|---|---|
| A. Tek uygulama, her şey içinde | Panel de müşteri de aynı uygulamada | Usta için geniş ekranlı panel gerekiyor; telefon ekranına sıkışır |
| B. Web paneli + müşteri uygulaması ayrı | İki ayrı uygulama | Usta da telefondan iş görmek istiyor; ayrı usta uygulaması gerekir |
| C. Expo (React Native) müşteri uygulaması | WAFEX kurye uygulaması gibi | Mevcut React arayüzü baştan yazılır |
| **Seçilen: Web paneli + tek mobil uygulama (girişe göre usta/müşteri)** | Kullanıcının kararı | Usta bilgisayarda geniş panel, sahada telefondan kısa işler; müşteri aynı uygulamada kendi ekranını görür |

**Seçilen yapı:**
- **Tek kod tabanı** (mevcut React 19 + Vite + TypeScript), iki çıktı:
  - **Web** (`panel`): usta/çalışan için geniş ekranlı yönetim paneli + giriş gerektirmeyen **müşteri takip sayfası** (`/takip/:token`).
  - **Mobil uygulama** (Capacitor, önce Android): açılışta "Müşteriyim / Ustayım" seçimi.
    - Müşteri girişi → müşteri ekranları.
    - Usta girişi → mevcut telefon ekranlarının sadeleştirilmiş hali (bugünün işleri, talepler, randevular, iş emri durumu değiştirme, acil uyarılar).
- `src/domain` (iş kuralları) ve `src/data/types.ts` (repo sözleşmesi) ortak. `createSupabaseRepo` yazılır; Dexie repo testler/demo için kalır.

## 7. Kullanıcılar ve roller

| Rol | Nerede | Ne yapar |
|---|---|---|
| **Platform yöneticisi** (biz) | Supabase / basit yönetim sayfası | Dükkân açar, abonelik durumunu işaretler |
| **Dükkân sahibi** | Web paneli + mobil (usta) | Her şey; çalışan ekler, yetki verir, kampanya gönderir, Excel alır |
| **Çalışan** | Web paneli + mobil (usta) | İş emri, talep, randevu, müşteri. Kasa/kâr/Excel yalnız sahip izin verirse (`kasa_gorur`) |
| **Müşteri** | Mobil uygulama (+ takip linki) | Yalnız kendi kaydı, kendi araçları ve bunlara ait talep/randevu/iş emri/teklif/mesajlar |

Bir müşteri hesabı birden fazla dükkâna bağlanabilir (veri modeli izin verir); v1 arayüzü tek dükkân varsayar, birden fazlaysa liste gösterir.

## 8. Ana akışlar

### 8.1 Müşteri hesabı ve giriş (SMS'siz)
- Usta müşteriyi panelde kaydeder (ya da Excel'den içe aktarır). Panel müşteriye **davet** üretir: tek kullanımlık 6 haneli kod +
  uygulama indirme linki, **WhatsApp ile gönder** düğmesiyle (ücretsiz, `wa.me` linki) ya da dükkânda QR olarak gösterilir.
- Müşteri uygulamada telefon + davet kodu girer, kendine şifre belirler. Telefon sahipliği, kodun ustanın bildiği numaraya gitmesiyle doğrulanmış sayılır.
- **Kendi kendine kayıt:** dükkânın QR'ını/linkini açan yeni müşteri ad, telefon, şifre ve aracını girer; kayıt "onay bekliyor" durumunda düşer,
  usta panelde tek dokunuşla onaylar (aynı telefon varsa mevcut kayıtla birleştirir). Onay öncesi müşteri yalnız talep oluşturabilir.
- Usta/çalışan girişi: e-posta + şifre (WAFEX paneli gibi). Dükkân sahibi çalışanı davet eder.
- Uygulama oturumu hatırlar; her açılışta şifre sorulmaz.

### 8.2 Arıza bildirimi ve teklif (müşteri başlatır)
1. Müşteri aracını seçer, sorunu yazar, isterse en fazla 4 fotoğraf ve 1 kısa video (≤30 sn) ekler.
2. Talep panelde "Yeni talepler"e düşer; ustanın mobil uygulamasına bildirim gider.
3. Usta üç cevaptan birini verir:
   - **Net fiyat** (tek tutar, KDV dahil gösterilir),
   - **Yaklaşık fiyat** (alt–üst tutar; ekranda "yaklaşık, araç görülünce netleşir" diye açıkça ayrılır),
   - **Yalnız randevu** ("görmeden fiyat veremeyiz").
   Her cevaba not ve önerilen randevu zamanı eklenebilir.
4. Müşteri cevabı görür (bildirimle), kabul eder → randevu adımı; ya da vazgeçer / yazışır.
5. Talebin altında **mesajlaşma** vardır (müşteri ↔ dükkân). Bütün yazışma talebin kaydında kalır.
6. Araç dükkâna gelince randevu/talep tek dokunuşla **iş emrine** dönüşür (şikâyet metni ve fiyat önerisi iş emrine taşınır).
   İş emrindeki teklif/onay akışı mevcut kurallarla devam eder.

Talep durumları: `yeni` → `cevaplandi` → (`randevu_alindi` | `kapandi`) → `is_emrine_dondu`. Müşteri ya da usta `iptal` edebilir.

### 8.3 Genel soru
Müşteri araçla ilgisiz ya da araç seçmeden de "Dükkâna yaz" diyebilir; bu, türü `genel_soru` olan bir talep olarak açılır (aynı mesajlaşma).

### 8.4 Randevu
- Müşteri gün + aralık seçer: **sabah / öğleden sonra** (dakika takvimi yok; sanayide iş süresi belirsiz).
- Dükkân ayarında günlük aralık başına kapasite (ör. sabah 4, öğle 4) ve kapalı günler tanımlanır; dolu aralık seçilemez.
- Usta onaylar ya da başka zaman önerir; müşteri öneriyi kabul eder ya da yeni zaman ister.
- Panelde **günlük/haftalık randevu listesi**; geldi / gelmedi işaretlenir. "Geldi" → iş emri açılır.
- Randevu bir talebe bağlı olabilir ya da talepsiz (ör. "periyodik bakım") alınabilir.
- Randevudan 1 gün önce müşteriye hatırlatma bildirimi.

Randevu durumları: `istendi` → (`onaylandi` | `baska_zaman_onerildi` → `onaylandi`) → (`geldi` | `gelmedi`); `iptal`.

### 8.5 Canlı araç durumu
- Mevcut iş emri durumları (`kabul`, `serviste`, `onay_bekliyor`, `hazir`, `teslim`) müşteri uygulamasında aşama çubuğu olarak görünür.
- Durum değişince müşteriye bildirim gider (`onay_bekliyor` ve `hazir` her zaman; diğerleri dükkân ayarına göre).
- Teklif onayı: müşteri kalem kalem onaylar/reddeder (mevcut `ApprovalRecord` kanıt kaydı korunur; `decidedVia: 'musteri_uygulama'` eklenir).
- Uygulaması olmayan müşteri için mevcut **takip linki** çalışmaya devam eder (artık her cihazda açılır).

### 8.6 Acil yardım butonu
- Müşteri ana ekranında kırmızı, büyük **"Acil yardım"** düğmesi. Basınca onay sorulur ("Dükkâna acil yardım çağrısı gönderilsin mi?").
- Konum izni istenir (verilmezse konumsuz gider). Kayıt: müşteri, araç (seçilen/varsayılan), konum, saat, kısa not (isteğe bağlı).
- Dükkân tarafında: panelde kırmızı uyarı + ses, ustanın mobil uygulamasına yüksek öncelikli bildirim.
- Aynı anda müşterinin telefonunda **WhatsApp** açılır: dükkân numarasına plaka + Google Haritalar konum linkiyle hazır mesaj (ücretsiz yedek kanal).
  Ayrıca "Dükkânı ara" düğmesi.
- Usta "Gördüm / ilgileniyorum" der; müşteri bunu görür. Kapanınca kayıt müşteri geçmişinde kalır.
- Çekiciye otomatik yönlendirme yok (ustanın isteği: her şey dükkân üzerinden).

### 8.7 Kampanya bildirimi
- Sahip panelde başlık + metin (+ isteğe bağlı görsel) yazar, önizler, gönderir.
- Yalnız **kampanya izni olan** müşterilere uygulama bildirimi olarak gider; uygulamada "Kampanyalar" listesinde durur.
- **Sınır:** dükkân başına ayda 1 kampanya bildirimi (platform ayarı; sunucuda zorunlu). Ustanın kendi isteği: "insanlar engellemesin."
- Uygulaması olmayan müşteriye: panelde "WhatsApp ile tek tek gönder" listesi (her satır `wa.me` linki; toplu otomatik gönderim yok).

### 8.8 Müşteri ve araç kaydı (detaylı)
- **Kişi:** ad soyad, telefon (WhatsApp ile aynı mı), ikinci telefon, adres, il/ilçe, bireysel/firma (firmaysa unvan, vergi dairesi, vergi no),
  doğum günü (isteğe bağlı), bizi nereden buldu (tavsiye — kimden, Google, sosyal medya, yoldan geçerken, diğer), not,
  KVKK açık rıza (tarih), kampanya izni (tarih), uygulama durumu (davet edildi / kullanıyor / yok).
- **Araç (birden çok):** plaka, marka, model, yıl, yakıt, vites, motor hacmi, şasi no, motor no, km (+ km geçmişi iş emirlerinden), renk,
  ruhsat fotoğrafı, muayene / trafik sigortası / kasko bitiş tarihleri, not.
- Aynı telefon ya da plaka girilince uyarı (mükerrer kayıt önleme; mevcut "araç el değiştirme" kuralı korunur).
- Müşteri kendi uygulamasından iletişim bilgilerini ve araç bilgilerini güncelleyebilir; plaka/şasi değişikliği usta onayına düşer.

### 8.9 Excel
- **Dışa aktar** (yalnız sahip, ya da izinli çalışan): müşteriler (tüm alanlar), araçlar, güncel bakiye; tek dosya, ayrı sayfalar (`.xlsx`).
  İsteğe bağlı filtre: tümü / borçlu olanlar / son X ayda gelenler.
- **İçe aktar:** `.xlsx` veya `.csv`; sütun eşleme ekranı, önizleme, mükerrer kontrolü (telefon/plaka), hatalı satır raporu. Önce deneme, sonra kaydet.

### 8.10 Usta paneli (web) — sayfalar
Bugün (yeni talepler, bugünün randevuları, servisteki araçlar, açık acil çağrılar, hazır bekleyenler) · Talepler · Randevular · İş emirleri ·
Müşteriler · Araçlar · Stok · Parçacılar · Kasa / gün sonu · Kampanyalar · Ayarlar (dükkân bilgisi, çalışanlar ve yetkiler, randevu kapasitesi,
bildirim tercihleri, mesaj şablonları).
Her müşteri sayfasında **zaman çizelgesi**: talepler, cevaplar, mesajlar, randevular, iş emirleri, ödemeler, acil çağrılar, kampanyalar — tek akışta.

### 8.11 Usta mobil (uygulamada "Ustayım")
Bugün özeti · yeni talepler (cevap verme) · randevular (onay/öneri, geldi) · servisteki araçlar (durum değiştirme, fotoğraf ekleme) ·
acil çağrılar · iş emri açma (mevcut ekranlar). Stok, kasa ayrıntısı, Excel ve kampanya web panelde.

## 9. Teknik kararlar (tasarımda karar verilenler)

- **Veri:** Supabase Postgres, her tabloda `dukkan_id` (mevcut `shopId`), RLS ile ayrım. Müşteri erişimi `musteri_id` üzerinden.
- **Yeni tablolar (kavramsal):** dükkan üyeleri (rol, yetkiler), müşteri hesapları ↔ müşteri kayıtları bağı, davetler, talepler, talep cevapları,
  talep mesajları, talep medyası, randevular, randevu kapasite ayarı, acil çağrılar, kampanyalar, bildirim cihaz kayıtları (FCM token), bildirim kaydı.
- **Kritik yazmalar SQL fonksiyonu ile:** talep cevaplama, randevu onay/öneri, talebi iş emrine çevirme, teklif onayı, acil çağrı oluşturma,
  kampanya gönderme (aylık sınır kontrolü), davet kodu kullanma, kendi kendine kaydı onaylama.
- **Medya:** Supabase Storage, dükkân bazlı klasör, RLS'li. İstemcide küçültme (fotoğraf ~1600 px, video ≤30 sn). Ücretsiz plan 1 GB — panelde kullanım göstergesi.
- **Canlılık:** Supabase Realtime, dükkân/müşteri bazında filtreli abonelik. Değişiklikte yalnız ilgili kayıt güncellenir; tam liste yeniden indirilmez.
  Emniyet tazelemesi seyrek (WAFEX'teki gibi: bağlıyken 5 dk, koparsa 30 sn, sekme arka plandayken bekle).
- **Bildirim:** Firebase Cloud Messaging (Android; iOS'a hazır). Gönderim Supabase Edge Function'dan (FCM anahtarı Secrets'ta).
- **Çevrimdışı:** v1 internet ister. Bağlantı yokken net "Bağlantı yok" uyarısı ve son görülen verinin okunabilir hali; yazma internet gelince yapılır uyarısı.
  (Bugünkü uygulama çevrimdışı çalışıyor; bu bilinçli bir geri adım — sanayide internet kesintisi için sonraki sürümde yerel kuyruk.)
- **Web yayını:** Cloudflare Pages (ticari kullanıma ücretsiz izin veriyor; Vercel Hobby vermiyor).
- **Mobil:** Capacitor Android (mevcut). iOS: Mac olmadığı için bulut derleme (ör. Codemagic) ve Apple geliştirici hesabı (yıllık ücret) — v1 sonrası.
- **Testler:** iş kuralları Vitest (mevcut); SQL + RLS testleri PGlite ile bilgisayarda (WAFEX `supabase/test` düzeni). Her rol için
  "görebilir / göremez" testleri zorunlu.
- **Codex ile çalışma:** her aşama bitince Claude, Codex CLI'yi salt okunur modda çalıştırıp AGENTS.md'deki inceleme sırasıyla inceletir;
  bulgular değerlendirilip düzeltilir, sonra kullanıcıya commit önerilir.
- **Görünüm (kullanıcı kararı):** renkler bugünkü **Plaka Mavisi** paleti (`src/styles/tokens.css`: ana `#1f4fb4`, zemin `#eef0f3`,
  yazı `#14171c`, acil/borç kırmızısı `#c4302b`; koyu mod karşılıkları mevcut). Yazı tipi başlık ve gövdede **Manrope**
  (Barlow / Barlow Condensed yerine). Plaka görseli dar yazı tipiyle kalabilir. Örnek: `tasarim/tema-ornekleri.html` → "Seçilen".
  Çok dükkân için öneri: düzen ve yazı tipi sabit, ana renk ileride dükkân ayarından değiştirilebilir (v1'de herkes Plaka Mavisi).

## 10. Kurucuya bırakılanlar

- Tablo/sütun adları ve tam şema, indeksler
- Ekran düzenleri, bileşen yapısı, panel menü sırası (sade ve büyük dokunma alanı kuralına uyarak)
- Excel kütüphanesi seçimi
- Klasör yapısı (web ve mobil çıktının aynı kod tabanında nasıl ayrılacağı)
- Dexie repo'nun demo/test için nasıl korunacağı
- Aşamaların sırası (öneri: şema+RLS+test → Supabase repo + giriş → web panel iskeleti → talep/randevu → müşteri uygulaması → bildirim+acil+kampanya → Excel → Android derleme)

## 11. Kurucu kontrolünden sonra netleşenler

Belgeyi Codex kurucu gözüyle okudu (26.11.2026). Sorduklarına verilen cevaplar; **(Claude'un kararı)** işaretliler kullanıcı düzeltebilir.

- **Ortam:** v1 ve pilot **Supabase bulutunda** (kullanıcı kararı). VPS ertelendi; taşınma sonraki iş. `PROJE_NOTLARI.md` buna göre düzeltildi.
- **Telefon sahipliği ve hesap kurtarma (Claude'un kararı):** kendi kendine kayıt mevcut bir müşterinin telefonuyla eşleşse bile **otomatik bağlanmaz**;
  geçmiş kayıtlar, usta kimliği doğrulayıp (dükkânda ya da telefonla) "bu kişi o müşteri" diye birleştirene kadar görünmez.
  Şifresini unutan ya da numarası değişen müşteriye usta panelden **yeni davet kodu** üretir (WhatsApp/QR); eski oturumlar kapanır. SMS yok.
- **Araç el değiştirince görünürlük (Claude'un kararı):** müşteri, **o kayıt açıldığında sahibi kendisi olan** iş emirlerini, teklifleri, mesajları ve
  fotoğrafları görür (mevcut borç kuralıyla aynı mantık: kayıt anındaki sahip). Yeni sahip yalnız kendi döneminin kayıtlarını görür.
  Açık iş emri varken devir yapılırsa teklifi o iş emrinin müşterisi onaylar; usta devri iş emri kapanınca yapmaya teşvik edilir (uyarı).
- **Kasa yetkisi olmayan çalışan (Claude'un kararı):** iş emri açar/günceller, teslim eder, **tahsilat kaydeder**, müşterinin bakiyesini görür
  (müşteriye söylemesi gerekir). **Göremez/yapamaz:** kasa toplamları, gün sonu, kâr, parça alış fiyatları, ödeme/kasa kaydı silme, Excel dışa aktarma,
  kampanya. Bunlar sahipte ya da sahibin verdiği `kasa_gorur` yetkisinde. Kural sunucuda (RLS + SQL fonksiyonu) uygulanır.
- **Abonelik pasif (Claude'un kararı):** panel ve usta mobil **salt okunur** olur ve uyarı gösterir; veri silinmez, Excel dışa aktarma açık kalır.
  Müşteri tarafı (takip linki, mesaj okuma, acil buton) çalışmaya devam eder — müşteri cezalandırılmaz. Yeni kampanya gönderilemez.
- **Randevu kapasitesi (Claude'un kararı):** kapasiteden yalnız **onaylanmış** randevular düşer. Müşteri seçim yaparken onaylılarla dolmuş aralığı göremez.
  Usta onaylarken aralık dolduysa uyarı alır ve başka zaman önerir. Bekleyen istek ya da öneri yer tutmaz (süre dolumu gerekmez).
- **Net fiyat kabulü (Claude'un kararı):** müşterinin kabulü, gördüğü metinle birlikte kanıt olarak kaydedilir (mevcut `ApprovalRecord` mantığı).
  Talep iş emrine dönüşünce kabul edilen tutar teklif kalemi olarak taşınır. Fiyat **artarsa** iş emrinde mevcut teklif akışıyla müşteriden yeniden onay
  zorunlu; düşerse onay gerekmez. Yaklaşık fiyat bağlayıcı değildir; kesin tutar her zaman iş emrinde teklifle onaylanır.

## 12. Kullanıcının cevapları (26.11.2026)

- **Veri:** sistem **sıfırdan** başlar; demo uygulamadan veri taşınmaz. Ustanın eski programındaki bilgileri kullanıcı ileride kendisi aktaracak →
  v1'deki Excel/CSV **içe aktarma** (§8.9) bunun için yeterli olmalı; açık iş/borç/ödeme taşıma v1 kapsamında değil.
- **Supabase:** mevcut hesapta (WAFEX'in yanında) **yeni, ayrı bir proje**. WAFEX projesine hiçbir şekilde dokunulmaz; bağlantılarda proje kimliği her işte kontrol edilir.
- **İsimlendirme:** yeni kod **Türkçe** isimlerle (tablolar, sütunlar, SQL fonksiyonları, yeni modüller, dosyalar). Mevcut İngilizce kod toplu olarak
  yeniden adlandırılmaz; dokunulan eski dosyada o dosyanın düzeni korunur. Sınırda (ör. `shopId` ↔ `dukkan_id`) eşleme veri katmanında yapılır.
