# Tanıtım sayfası (wafextr.xyz) — kısa tasarım

Tarih: 13.12.2026 · Durum: kullanıcı onayladı (yaklaşım A)

## Amaç ve neden

wafextr.xyz bugün yalnız giriş ekranı gösteriyor. Adres **Usta Defteri'ni tanıtan** bir sayfa da olmalı: dükkân sahibine ne
olduğunu anlatsın, demo istemeye yönlendirsin; usta da oradan paneline girebilsin. Satış bugün yüz yüze ve WhatsApp üzerinden
yürüyor, bu yüzden bağlantı WhatsApp'ta paylaşılınca düzgün bir önizleme çıkması önemli.

## Hedefler

- Giriş yapmamış web ziyaretçisi `/` adresinde tanıtım sayfasını görür.
- Sağ üstte **Usta girişi** düğmesi giriş ekranına götürür.
- WhatsApp/sosyal paylaşım önizlemesi: başlık, açıklama, görsel (`index.html` içinde sabit meta etiketleri).

## Hedef dışı

- Fiyat bölümü (fiyat henüz belli değil).
- Ayrı statik site, panelin `/panel`'e taşınması, alt alan adı (yaklaşım B — ileride gerekirse).
- Demo talep formu / veritabanına kayıt (demo isteği WhatsApp'a gider).

## Bozulmaması gerekenler (anti-hedef)

- Giriş yapmış usta `/`'de panelini (Bugün) eskisi gibi görür.
- Android uygulaması (Capacitor) tanıtımı **hiç** göstermez; açılışı bugünkü gibi ("Müşteriyim / Ustayım").
- `/takip/…`, `/calisan-katil`, panelin bütün adresleri ve Cloudflare/Supabase ayarları değişmez.
- Oturum açık ama yüklenemediyse ("Tekrar dene / Çıkış yap") ya da uyarı varsa (hesap dükkâna bağlı değil) tanıtım değil,
  bugünkü giriş ekranı çıkar.
- Giriş yapmamış biri doğrudan panelin bir iç adresini açarsa (ör. `/is-emirleri`) giriş ekranını görür, tanıtımı değil.

## Yaklaşımlar

- **A. Uygulamanın içinde, yalnız giriş yapmamış web ziyaretçisine (seçildi).** Küçük değişiklik, takip linkleri ve APK'ya
  dokunmaz. Eksisi: Google'da düz HTML kadar iyi okunmaz, ilk açılış biraz daha ağır (tanıtım ayrı parça olarak yüklenerek azaltılır).
- **B. Ayrı düz HTML sayfası, panel `/panel`'e taşınır.** Google ve hız için en iyisi; ama panelin iç adresleri, service worker
  ve Android derlemesi değişir, risk yüksek. Google'dan müşteri gelmeye başlarsa tekrar düşünülür.

## Sayfanın içeriği (kullanıcı onayladı)

1. **Üst şerit:** Usta Defteri logosu/adı · sağda "Usta girişi".
2. **Giriş bölümü:** başlık "Dükkânınızın defteri, müşterinize kendi uygulamanız"; kısa alt metin; **Demo isteyin** (WhatsApp).
3. **Ne işe yarar** — dört kart: İş emri ve teklif · Veresiye ve kasa · Stok ve parçacı · Müşteri uygulaması
   (canlı araç durumu, randevu, hatırlatma).
4. **Farkımız:** müşteri arabasının durumunu telefondan görür — takip ekranının **örnek veriyle** görüntüsü
   (gerçek müşteri/plaka yok; plaka örneği `42 ABC 123` gibi uydurma).
5. **Nasıl başlanır** — üç adım: Görüşelim · Eski kayıtlarınızı aktaralım (Progratik vb.) · Kullanmaya başlayın.
6. **Alt bilgi:** iletişim (WhatsApp, telefon, e-posta) ve şirket adı.

Görünüm: Plaka Mavisi + Manrope, `tokens.css` değişkenleri, açık ve koyu mod, büyük dokunma alanları, kısa Türkçe metin.
Kurumsal ve sade; telefonda tek sütun, geniş ekranda kartlar yan yana.

## Kararlar (benim, düzeltilebilir)

- İletişim bilgileri ve şirket adı tek bir ayar dosyasında **yer tutucu** olarak durur; kullanıcı gerçek bilgileri verince doldurulur.
  Vergi levhasından bilgi alınmaz. Yer tutucu doluyken WhatsApp düğmesi çalışmaz ya da gizlenir (planda netleşir).
- "Tanıtım mı, giriş mi?" kararı saf bir fonksiyonda (web mi, adres `/` mi, oturum açık mı, uyarı var mı) ve testli.
- Usta girişi düğmesi `/giris` adresine gider; giriş sonrası usta Bugün'e düşer.
- Takip ekranı görüntüsü canlı bileşenden değil, sayfaya gömülü örnek bir görsel/HTML maketten gelir (veri çekmez).
- Paylaşım görseli `public/` altında tek bir PNG.

## Yapanın kararına kalan

Bileşen dosya düzeni, CSS ayrıntıları, görselin nasıl üretileceği, maketin tam içeriği.
