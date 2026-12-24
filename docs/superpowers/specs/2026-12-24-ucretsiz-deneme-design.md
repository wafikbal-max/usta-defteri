# 14 günlük ücretsiz deneme (kendi kendine dükkân açma)

Tarih: 24.12.2026 · Durum: onaylandı (24.12.2026)

## Amaç

Usta, kimseyi beklemeden siteden kendi dükkânını açsın ve wafmobil'i 14 gün ücretsiz kullansın.

**Hedefler**
- Tanıtım sayfasından form, hemen ardından giriş yapılmış boş dükkân.
- 14 gün dolunca dükkân kendiliğinden salt okunur olur.
- Kalan gün panelde ve telefonda görünür.

**Kapsam dışı**
- Ödeme: uygulamada ve sitede hiçbir ödeme, satın alma ya da kart ekranı yok (kullanıcı kararı); fiyat sayfası da yok.
- E-posta doğrulama ve hatırlatma e-postaları.
- Şifremi unuttum (ayrı iş, PROJE_NOTLARI "Sıradaki iş" 4).
- Mobil uygulamadan dükkân açma (yalnız web).
- Yönetici ekranı (ücretliye geçirme SQL ile).

**Bunlar olursa başarısız:** mevcut bir dükkânın kilitlenmesi; süre dolunca veri kaybı; dükkânın kendi süresini uzatabilmesi.

## Yaklaşımlar

1. Yönetici elle açar: küçük iş, her deneme yöneticiye iş çıkarır.
2. **Usta kendi açar (seçildi, kullanıcı kararı 24.12):** yöneticiye iş çıkmaz; kötüye kullanım koruması gerekir.
3. Demo talepleri ekranından onaylı açma: orta iş, onay yöneticide kalır.

## Tasarım

### Veri
- `dukkanlar.deneme_bitis timestamptz` (boş = süresiz). `sema.sql`'e `add column if not exists`. Mevcut dükkânlar boş kalır.
- `dukkan_aktif_mi` (`guvenlik.sql`): `abonelik_durumu = 'aktif' and (deneme_bitis is null or deneme_bitis > now())`.
  Mevcut yazma denetimi bunu kullandığı için süre dolunca yazma kendiliğinden durur; zamanlanmış iş yok.
  Müşteri tarafının bugünkü davranışı değişmez.
- `dukkan_korunan_alanlar`: `deneme_bitis` de korunur.
- `uyeliklerim`: `denemeBitis` döner.

### Kayıt
- Sayfa `/ucretsiz-dene` (girişsiz, web): dükkân adı, ad soyad, cep telefonu, il, e-posta, şifre (en az 8), KVKK onayı.
- Edge Function `dukkan-ac` (JWT doğrulaması kapalı; saf mantık `mantik.ts`, testli). Supabase'in herkese açık kaydı **kapalı kalır**;
  hesabı fonksiyon yönetici API'siyle açar.
- SQL `deneme.sql` (yalnız service_role): 6 haneli benzersiz kod üretir, dükkânı `deneme_bitis = now() + 14 gün` ile
  ve sahip üyeliğini (kasa yetkili) tek işlemde yazar. İşlem başarısızsa fonksiyon yeni açtığı hesabı siler.
- Başarılı kayıttan sonra sayfa aynı e-posta/şifreyle giriş yapar, usta `/`'a düşer.

### Kötüye kullanım
- Aynı IP'den saatte en çok 3 deneme (IP özeti tutulur, `demo.sql`'deki gibi).
- Aynı telefonla tek deneme. E-posta zaten kayıtlıysa reddedilir, mevcut şifreye dokunulmaz.
- Bütün site için günde en çok 20 yeni deneme dükkânı.
- Telefon kaydı `deneme_kayitlari` tablosunda; hiçbir istemci rolü erişemez.

### Arayüz
- Tanıtım sayfasında asıl düğme "14 gün ücretsiz deneyin"; demo formu ikinci seçenek olarak kalır.
- Panel ve telefon kabuğunda şerit: "Deneme: 9 gün kaldı". Bitince: "Deneme süreniz bitti. Kayıtlarınız duruyor."
  `iletisim.ts`'de WhatsApp/telefon varsa şeritte iletişim bağlantısı.
- `abonelik_pasif` hata metni deneme bitişini de kapsar.
- `/gizlilik` metnine deneme kaydında toplanan bilgiler eklenir.

### Ücretliye geçirme
`KURULUM.md`'ye: `update dukkanlar set deneme_bitis = null where kod = '…';` ve deneme dükkânlarını listeleyen sorgu.

## Kısıtlar
- Canlı veritabanı: SQL dosyalarını kullanıcı SQL Editor'den çalıştırır; fonksiyonu kullanıcı yükler.
- Dal: `tanitim-v3` üstünden `ucretsiz-deneme`.
- Canlıdan önce: `/gizlilik` sayfasındaki "Doldurulacak" alanları ve `iletisim.ts` doldurulmalı (kullanıcıda).
- `npm run typecheck`, `npm test` geçmeli; SQL kuralları PGlite testli.

## Yapana bırakılan
Şerit ve form görünümü (tema değişkenleriyle), hata metinleri, dosya bölünmesi.

## Kabul edilen risk
E-posta doğrulanmadığı için uydurma adresle deneme açılabilir; sınırlar bunu yavaşlatır, engellemez.
