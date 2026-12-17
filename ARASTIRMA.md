# Rakip ve ilham araştırması (26.11.2026)

Amaç: yurtdışındaki oto servis yazılımlarından ilham almak, Türkiye'de ne olduğunu görmek ve
ustanın istekleriyle ([gorusme/OZET.md](gorusme/OZET.md)) birleştirip kendi sistemimizi ilgi çekici kılmak.

## Kısa sonuç

1. **Türkiye'de dükkân yönetim programı çok.** İş emri, stok, cari, kasa, teklif onayı yapan en az 10 bulut program var,
   aylık 300 ₺ – 2.900 ₺. Bu tarafta "bir program daha" olmak bizi öne çıkarmaz.
2. **Müşteri tarafı Türkiye'de neredeyse boş.** Yurtdışında ayrı bir sektör olmuş: dükkânın kendi markalı müşteri
   uygulaması, sadakat puanı, bakım hatırlatma, kilit ekranında canlı araç durumu. Türk rakiplerin çoğu en fazla
   "takip linki" veriyor.
3. **Ustanın istedikleri tam bu boşluğa düşüyor:** müşteri uygulaması, kampanya, indirim, acil buton, araç ilanları.
4. Önerilen konum: **"Dükkânın kendi uygulaması + dükkân yönetimi, tek pakette."** Usta dükkânı yönetir,
   müşterisi dükkânın uygulamasını telefonunda taşır.

## Yurtdışında öne çıkan fikirler

| # | Fikir | Kimde var | Bizde nasıl olur | Usta istedi mi |
|---|---|---|---|---|
| 1 | **Fotoğraf/videolu araç kontrolü (DVI).** Usta her kalemi yeşil/sarı/kırmızı işaretler, fotoğraf ve video ekler; müşteri telefonda görür, kalem kalem onaylar. | Tekmetric, AutoLeap, Shop-Ware, Torque360, Autoflow | Mevcut "teklif onayı" bunun temeli. Fotoğraf + renkli durum + kalem kalem onay eklenir. Ölçüm alanları (balata mm, lastik diş derinliği, akü volt). | Dolaylı (fiş, onay) |
| 2 | **Reddedilen işi takip.** Müşteri "frenleri sonra yaptırırım" derse 30/60/90 gün sonra hatırlatma gider. | AutoLeap, Pitlane, Mech Correct, Moxie Miles | Reddedilen kalemler zaten kayıtta kalıyor. Üstüne zamanlanmış hatırlatma. **Ek satışın en kolay yolu.** | Hayır — öneri |
| 3 | **Canlı araç durumu.** Kabul → kontrol → onay bekliyor → tamirde → hazır. Müşteri kilit ekranından izler. | Moxie Miles, Garajiz (TR), Pitlane | Mevcut iş emri durumları. Uygulamada canlı aşama çubuğu + bildirim. | Evet ("aracın durumu") |
| 4 | **Markalı müşteri uygulaması.** Dükkânın logosu ve rengiyle; randevu, geçmiş, puan, bildirim. | Autivo, AppFueled, MyCars, AppInstitute | Tek uygulama, içinde dükkân seçilir/QR ile bağlanır; dükkânın logo ve renkleri gösterilir. (Her dükkâna ayrı mağaza uygulaması ileride, pahalı.) | Evet |
| 5 | **Sadakat puanı / üyelik.** Her ödemede puan; X puan = indirim. Aylık üyelik paketleri ("Altın üye: işçilik %25 indirim"). | 1stMILE, OOROO, Autivo, Moxie Miles | Usta "uygulamayı indirene %30 işçilik indirimi, çeyrek altın çekilişi" dedi. Puan + kampanya + çekiliş modülü. | Evet |
| 6 | **Bakım hatırlatma.** Yağ, triger, muayene zamanı gelince otomatik bildirim + randevu butonu. | MyCars, Garage Hive, Autivo (km'ye göre) | **Türkiye'ye uyarlanır:** TÜVTÜRK muayene, trafik sigortası, kasko bitiş tarihleri + km'ye göre bakım. | Hayır — öneri |
| 7 | **Online randevu.** Müşteri işi ve günü seçer, dükkân günlük kapasiteyi belirler. Google haritadaki "Randevu al" butonu. | AutoLeap, Garage Hive, AppInstitute | Müşteri uygulamasından ve dükkânın web sayfasından randevu. | Evet |
| 8 | **Otomatik yorum isteme.** Teslimden sonra "Google'da yorum yazar mısınız?" mesajı. | AutoLeap, Autoflow, Pitlane | Usta "Google yorumlarıyla bağlantı" istedi. Teslimden sonra Google yorum linki gönderilir; uygulama içi yorumlar da olur. | Evet |
| 9 | **Plaka/ruhsat okuma.** Fotoğraftan araç kaydı. | MekaDesk (6 Avrupa ülkesi), Mech Correct | Türk ruhsatı için fotoğraftan okuma (OCR). Usta özellikle istedi. | Evet |
| 10 | **Yapay zekâ ile not yazma.** Usta sesli anlatır ("ön balata bitmiş"), sistem müşteriye anlaşılır cümle yazar. | Tekmetric (Kasım 2026), AutoLeap, tekDrive | Sesli not → düzgün Türkçe açıklama. Sanayide klavye kullanmak zor, çok işe yarar. | Hayır — öneri |
| 11 | **Gün sonu özeti.** Kapanışta: kasaya ne girdi, hangi araç hazır, kim onay bekliyor, yarın kim gelecek. | Pitlane | Mevcut gün sonu ekranı + ustaya WhatsApp/bildirim özeti. | Hayır — öneri |
| 12 | **Sesli yapay zekâ resepsiyonist.** Telefonu yapay zekâ açar, randevu alır. | Tekmetric, AutoLeap, Fullbay | İleri aşama; Türkçe ve maliyet açısından şimdilik değil. | Hayır |

### Gemini ile ikinci bakış (08.12.2026)

Ham çıktı: `docs/arastirma/2026-12-08-gemini-yurtdisi-rakipler.md`. **Dikkat:** fiyatlar "tahmini", kaynakların çoğu
yalnız ana sayfa adresi; bir kısmı (ör. Karbook, GoMechanic ortaklık sayfası) doğrulanmadı. Fikir kaynağı olarak kullanılır,
rakam olarak kullanılmaz.

Yukarıdaki tabloyu doğruluyor (DVI, ertelenen iş, canlı durum, sesli not, bakım hatırlatma, Google yorumu). Yeni olanlar:
- **QR kodlu araç geçmişi:** araca yapıştırılan QR ile yapılan işler görünür (güven unsuru; alıcıya devirde işe yarar).
- **Parçacıya tek tıkla liste:** "bu aracın ön takımı lazım" mesajı WhatsApp'tan parçacıya gider.
- **Telefon rehberinden müşteri aktarma** ve **defter fotoğrafından kayıt** (eski kaydı olmayan usta için).
- **Kabulde "Mevcut hasar fotoğrafları" albümü** yeter; şema üzerinde hasar işaretleme küçük atölye için fazla.

Bizim kararlarımızla çelişenler:
- Bütün iletişimin WhatsApp API'den geçmesini öneriyor. Otomatik WhatsApp ücretli; kararımız uygulama bildirimi + elle WhatsApp (26.11.2026).
- "Dakik randevu çalışmaz" diyor. Bizim randevu zaten sabah/öğleden sonra dilimli; bu öneriyle uyumlu.
- "Küçük atölye stok tutmaz" diyor. Stok modülümüz var ama isteğe bağlı kalmalı; ustaya sorulabilir.

## Türkiye'deki rakipler

| Program | Aylık fiyat | Dikkat çeken |
|---|---|---|
| ServisDefteri (servisdefteri.tr) | 300 – 500 ₺ (KDV dahil) | Bir usta geliştirmiş; QR etiketli bakım defteri, yapay zekâ WhatsApp taslağı. **İsmi bizimkine çok yakın.** |
| Myndos | ~375 ₺ (yıllık) | Basit, ucuz |
| BatutaCar | 799 ₺ + KDV | E-fatura, lastik oteli, muayene/sigorta/kasko raporu |
| ServisData | 899 ₺ + KDV'den | Sektöre göre modüller |
| Canbus | 999 ₺ + KDV | Web + iOS + Android, müşteri onaylı teklif |
| Carzi | 1.000 – 2.500 ₺ | Plaka okuma, WhatsApp'tan PDF |
| PADOK Bulut | 1.150 ₺ + KDV | Eski masaüstü programdan veri aktarımı, e-fatura |
| Garajiz | ~2.911 ₺ + KDV | En yakın rakip: canlı durum takibi (kilit ekranı), tedarikçiden fiyat toplama, Google vitrin sayfası |
| Mekaniq | Ücretsiz başlangıç | Programı WhatsApp'tan yönetme ("34 ABC 123 ne durumda?") |

**Ortak eksik:** hepsi ustanın ekranına odaklı. Müşterinin cebinde dükkânın uygulaması, sadakat, kampanya,
acil buton, araç ilanları yok (Garajiz'in yalnız takip tarafı var).

## Ustanın beklentisinde dikkat edilmesi gerekenler

- **"Herkese ücretsiz WhatsApp" konusu.** WhatsApp'ı uygulamadan tek tek açıp göndermek ücretsiz (bugünkü demo böyle).
  Ama **yüzlerce kişiye otomatik toplu mesaj** WhatsApp Business API ister; bu mesaj başına ücretli ve Meta onayı gerekir.
  **Çözüm:** kampanyaların asıl kanalı **uygulama bildirimi** olsun (ücretsiz, sınırsız). WhatsApp'ı tek tek gönderim ve
  acil durum için kullanırız. Müşteriyi uygulamayı indirmeye teşvik etmek (usta %30 indirim dedi) bu yüzden de önemli.
- **Ayda bir kampanya kuralı.** Usta "bildirim fazla olmasın, engellerler" dedi. Sistem dükkân başına bildirim sınırı koymalı.
- **Acil buton.** Plaka + konum ustanın WhatsApp'ına gider. Uygulama içi bildirim + WhatsApp linki ile ücretsiz yapılabilir.
- **Araç ilanları ve komisyon.** Bu bir pazar yeri. Sorumluluk ve KVKK metni gerekir. İlk aşamada "ilan + talep + usta eşleştirir"
  yeterli; ödeme sistemin dışında kalır.
- **E-fatura/e-arşiv.** Türk rakiplerin çoğunda var. Dükkânlar soracak. Entegratör (ör. bir e-fatura firması) ile ileri aşamada.

## Fiyat

- Türkiye'de dükkân programları 300 – 2.900 ₺/ay. Görüşmede geçen "aylık 2–3 bin" bu aralığın üst ucu.
- O fiyatı haklı çıkaracak şey **müşteri uygulaması + sadakat + kampanya**. Sadece dükkân yönetimiyle 1.000 ₺ civarı rakiplerle yarışırız.
- Fikir: iki paket — "Defter" (dükkân yönetimi, ucuz) ve "Defter + Müşteri Uygulaması" (asıl ürün).

## Önerilen aşamalar (ilk taslak — konuşulacak)

1. **Temel:** Supabase'e geçiş, çok dükkân, yönetici/çalışan yetkileri, eski müşteri listesini içe aktarma.
2. **Müşteri uygulaması v1:** dükkâna bağlanma (QR), araçlarım, canlı durum, fotoğraflı teklif onayı, fiş, ara/WhatsApp, acil buton.
3. **Müşteriyi geri getirme:** bakım/muayene/sigorta hatırlatma, reddedilen iş takibi, kampanya bildirimi, puan/indirim, Google yorum isteği, randevu.
4. **Usta için kolaylık:** ruhsat okuma, sesli not → düzgün metin, gün sonu özeti.
5. **İleri:** araç alım-satım ilanları, e-fatura, etkinlik/bilet, transfer.

## Kaynaklar

- Karşılaştırmalar: autograff.ai/blog/auto-repair-shop-software, guideflow.com/blog/repair-shop-software, autojoy.ai/blog/2026-tekmetric-shopmonkey-autoleap-shopware, torqueflow.app/garage-software-comparison
- Yurtdışı ürünler: autoleap.com/features, shopmonkey.io/features, shop-ware.com/features, torque360.co, autoflow.com, garagehive.co.uk, tekmetric.com (Kasım 2026 duyurusu), usepitlane.com/changelog, mechcorrect.com, mekadesk.com
- Müşteri uygulamaları / sadakat: autivoapp.com, appfueled.io, mycars.io, 1stmile.com, oorooauto.com, moxiemiles.com, appinstitute.com/car-repair-apps
- Türkiye: servisdefteri.tr, garajiz.com, canbus.net.tr, padokbulut.com, carzi.com.tr, batutacar.com, servisdata.com, myndos.net, mekaniq.com.tr
