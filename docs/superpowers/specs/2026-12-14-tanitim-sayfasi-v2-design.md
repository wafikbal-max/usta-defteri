# Tanıtım sayfası v2 — daha canlı ve ayrıntılı (kısa tasarım)

Tarih: 14.12.2026 · Durum: kullanıcı onayladı · Önceki: `2026-12-13-tanitim-sayfasi-design.md` (yer, yönlendirme ve
Android kuralları aynen geçerli; burada yalnız sayfanın içeriği ve görünümü değişiyor).

## Neden

İlk sürüm kullanıcıya "çok sıkıcı" geldi: dört düz kart, tek maket. Rakip araştırması (14.12.2026):
Garajiz dükkânda bir günü saat saat, çizilmiş uygulama ekranlarıyla anlatıyor ama yalnız **ustanın ekranını** gösteriyor;
ServisDefteri uzun özellik listesi + SSS + fiyat; Tekmetric/AutoLeap sonuç vaadi + yorum. Kimse **müşterinin telefonunda
olanı** göstermiyor — bizim farkımız tam bu. Yeni sayfa bunu göstererek anlatır.

## Hedefler

1. **Açılış: iki ekran yan yana** — solda usta paneli, sağda müşteri telefonu. Döngüsel kısa animasyon: usta "Teklif gönder"
   → telefona WhatsApp mesajı + link → müşteri "Onaylıyorum" → panelde iş yeşile döner. Başlık:
   "Siz işinize bakın, müşteriniz arabasını telefondan izlesin."
2. **"Bir araç, bir gün" hikâyesi** — kaydırdıkça örnek araç (42 ABC 123) adım adım ilerler: Kabul → Teklif → Onay →
   Tamir → Hazır → Tahsilat. Her adımda "Usta ne yapar" / "Müşteri ne görür" yan yana.
3. **Dene: teklifi kendin onayla** — gerçek takip ekranı gibi: teklif bütün olarak onaylanır ya da onaylanmaz
   (onay için kutu işaretlenir). Kalem seçme müşteri ekranında yok, bu yüzden gösterilmez (Codex incelemesi, 14.12.2026).
4. **Defter teması** — kareli defter çizgisi zemin, kenarda kurşun kalem havasında kısa notlar. Plaka Mavisi + Manrope kalır.
5. **"Kâğıt defter / Usta Defteri" karşılaştırması** — kaybolan veresiye, unutulan müşteri, "araba ne zaman hazır?" telefonları;
   karşısında çözüm.
6. **Özellikler: hazır + "Yakında"** — bugün çalışanlar düz; yapılmamış olanlar görünür bir **Yakında** etiketiyle.
7. **Eski programdan geçiş** — "Kayıtlarınızı biz taşırız" (Progratik adıyla).
8. **Sık sorulanlar** — yalnız doğru cevaplanabilenler (aşağıda).
9. **Alt bilgi** — Usta girişi, iletişim (boş alanlar gizli, ilk sürümdeki `iletisim.ts` aynen).

## Doğruluk kuralı (anti-hedef)

Sayfa yapılmamış bir şeyi yapılmış gibi göstermez. Bugünkü gerçek:
- **Hazır:** iş emri ve teklif · link ile teklif onayı · canlı takip linki (uygulama indirmeden tarayıcıda) · talep ve randevu
  (usta kaydeder) · veresiye · kasa (gün/hafta/ay özeti) · stok ve parçacı · fiş (PDF) ve WhatsApp'tan gönderme ·
  eski programdan aktarma · çalışan ve yetki.
- **Yakında:** müşteri uygulaması (Android) ve bildirimler · kampanya ve puan · bakım/muayene/sigorta hatırlatma ·
  ruhsattan araç kaydı.
- Animasyonda müşteriye giden şey **WhatsApp mesajı + link**tir (bildirim değil — bildirim "Yakında").
- Sayı, puan, müşteri yorumu, "%30 artış" gibi iddia yok (kaynağımız yok). Ömer Usta'nın adı/sözü izinsiz kullanılmaz.

## Sık sorulanlar (cevaplar doğru olduğu için seçildi)

- Müşterim uygulama indirmek zorunda mı? — Hayır; takip ve teklif linki telefonun tarayıcısında açılır.
- Eski programımdaki kayıtlar ne olacak? — Biz aktarırız (Progratik'ten telefonu olan müşteri ve araçlar).
- Çalışanım kasayı görür mü? — Dükkân sahibinin ayarına bağlı.
- Verilerim güvende mi? — Her dükkân yalnız kendi verisini görür; sunucular Avrupa'da (Frankfurt).
- Hangi cihazda çalışır? — Bilgisayar, tablet ve telefon tarayıcısı; Android uygulaması.

## Kısıtlar

- Tokens, açık/koyu mod, `--tap`, kısa Türkçe metin; yeni bağımlılık yok (animasyon CSS + az JS).
- `prefers-reduced-motion`: animasyonlar durur, her sahne son haliyle durağan görünür.
- Teklif denemesindeki toplam `src/domain/money.ts` → `totals()` ile hesaplanır, kuruş cinsinden; ekranda hesap yok.
- Tüm örnek veri uydurma (plaka 42 ABC 123, "Fiat Egea", örnek müşteri adı yok ya da açıkça uydurma).
- Tanıtım ayrı parça olarak tembel yüklenmeye devam eder; panel paketine yük bindirmez.

## Yaklaşımlar

- **A. Mevcut React sayfasını bölümlere ayırıp genişletmek (seçildi)** — yer/yönlendirme kararları bozulmaz, testler kalır.
- B. Ayrı statik HTML'e geçmek — ilk tasarımda ertelendi; bu istek görünüm ile ilgili, adres yapısını değiştirmeyi gerektirmiyor.

## Yapanın kararına kalan

Animasyon zamanlaması, defter dokusunun nasıl çizileceği, bölüm sırasındaki küçük oynamalar, kurşun kalem notlarının metni
(doğruluk kuralına uyarak), ikon seçimi. Uygulayıcı `impeccable` skill'inin kalite çıtasını kullanır.
