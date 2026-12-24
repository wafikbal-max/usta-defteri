# Veritabanı kurulumu

Usta Defteri'nin Supabase veritabanı on dört SQL dosyasından oluşur. Hepsi tekrar çalıştırılabilir; bir dosyayı değiştirdikten sonra **hepsini sırayla** yeniden çalıştırmak güvenlidir.

## Supabase SQL Editor'de sıra

1. `sema.sql` — tablolar
2. `guvenlik.sql` — yetki kuralları (RLS), pasif abonelik denetimi, kaydın dükkânı değiştirilemez kuralı, realtime
3. `islemler.sql` — iş fonksiyonları (davet, talep, randevu, teklif, acil, kampanya…)
4. `uygulama.sql` — uygulamanın kullandığı okuma/yazma fonksiyonları
5. `giris.sql` — giriş: üyeliklerim, davet kontrolü, oturum kapatma
6. `panel.sql` — web paneli: sayfalı listeler, sayaçlar, müşteri detayı, çalışanlar, davetler
7. `talep.sql` — talepler ve randevular (panel listesi, usta adına talep/randevu, talepten iş emri, randevu ayarları)
8. `medya.sql` — talep fotoğraf/videoları: `talep-medya` Storage bucket'ı (özel, 25 MB) ve klasör erişim kuralları
9. `kayit.sql` — müşterinin dükkân koduyla kendi kendine kaydı, ustanın onay listesi ve reddetme
10. `aktarim.sql` — eski programdan (Progratik) müşteri ve araç aktarımı (yalnız dükkân sahibi)
11. `bakim.sql` — bakım kayıtları, yaklaşan muayene/sigorta/kasko/bakım listesi, hatırlatma kaydı
12. `demo.sql` — tanıtım sayfasından gelen demo talepleri (yalnız platform yöneticisi görür)
13. `deneme.sql` — 14 günlük ücretsiz deneme: kendi kendine dükkân açma (yalnız `dukkan-ac` fonksiyonu çağırır)
14. `izinler.sql` — en son: girişsiz erişimi kapatır, yalnız takip sayfasını açar

Her dosyanın tamamını SQL Editor'e yapıştırıp **Run** de. Hata çıkarsa sonrakine geçme.

**Güncellemede de hepsi sırayla çalıştırılır** (yalnız değişen dosya değil). Örneğin `izinler.sql`, `islemler.sql`'deki
yeni fonksiyonları kısıtlar; `islemler.sql` çalışmadan yalnız `uygulama.sql`, `giris.sql`, `izinler.sql` çalıştırılırsa
`izinler.sql` hata verip geri alınır. Sunucu-içi yardımcı fonksiyonlar tanımlandıkları dosyada hemen kapatılır; arada
geçen sürede de istemciye açık kalmazlar.

Kurulumdan sonra kontrol (girişsiz kullanıcı yalnız takip sayfasının iki fonksiyonunu çağırabilmeli):

```sql
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') order by 1;
-- Beklenen: takip_goruntule, takip_teklif_karari
```

## Authentication ayarı: herkese açık kayıt KAPALI

Supabase **Authentication → Sign In / Providers → "Allow new users to sign up"** kapatılır. Açık kalırsa publishable
anahtarı olan herkes bir müşterinin iç adresini (`m90…@musteri.usta-defteri.invalid`) önceden kaydedip işgal edebilir.
Kapalıyken de müşteri hesapları `davet-kullan`, çalışan hesapları `calisan-katil` Edge Function'ında (yönetici API'si) açılır;
dükkân sahibi hesabı panelden eklenir.

## İlk dükkân ve sahibi

Önce dükkân sahibi Supabase **Authentication → Users** bölümünden e-postasıyla kullanıcı olarak eklenir (şifreyi sahip kendisi belirler; şifre SQL'e yazılmaz). Sonra SQL Editor'de:

```sql
-- 1) Dükkân (kod: 6 büyük harf/rakam, QR ve kendi kendine kayıt için)
insert into dukkanlar (ad, kod, telefon, il, ilce)
values ('Ömer Usta Oto Servis', 'OMERUS', '90XXXXXXXXXX', 'Konya', 'Meram')
returning id;

-- 2) Sahibi bağla (e-postayı Authentication'daki kullanıcınınkiyle değiştir)
insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur)
select d.id, u.id, 'sahip', true
from dukkanlar d, auth.users u
where d.kod = 'OMERUS' and u.email = 'sahip@ornek.com';
```

## Müşteri girişi: `davet-kullan` Edge Function

Supabase **Edge Functions → Deploy a new function** ile `davet-kullan` adında fonksiyon aç; `supabase/functions/davet-kullan/` içindeki **iki dosyayı** (`index.ts`, `mantik.ts`) yükle. Fonksiyon ayarlarında **Enforce JWT verification kapalı** olmalı (müşterinin henüz hesabı yok). `SUPABASE_URL`, `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS` (yoksa eski `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_ANON_KEY`) Supabase'in kendi ortam değişkenleridir; elle anahtar girilmez.

## Çalışan girişi: `calisan-katil` Edge Function

Aynı yolla `calisan-katil` adında ikinci bir fonksiyon aç; `supabase/functions/calisan-katil/` içindeki **iki dosyayı**
(`index.ts`, `mantik.ts`) yükle; **Enforce JWT verification kapalı**. Sahip, panelde **Ayarlar → Çalışanlar → Çalışan davet et**
ile ad + e-posta girer, 6 haneli kod üretir; çalışan `/calisan-katil` sayfasında e-posta + kod + şifreyle katılır.
Bu e-postayla zaten hesap varsa şifre değişmez, mevcut şifre istenir. Kod 7 gün geçerli, tek kullanımlık.

Kurulumdan sonra kontrol (giriş yapmış kullanıcı çalışan davet kodunu doğrudan kullanamamalı):

```sql
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname like 'calisan_davet_%'
   and has_function_privilege('authenticated', p.oid, 'execute') order by 1;
-- Beklenen: calisan_davet_et (calisan_davet_kontrol / calisan_davet_kullan listede OLMAMALI)
```

## Demo talepleri: `demo-talebi` Edge Function

Aynı yolla `demo-talebi` adında bir fonksiyon aç; `supabase/functions/demo-talebi/` içindeki **iki dosyayı** (`index.ts`, `mantik.ts`)
yükle; **Enforce JWT verification kapalı** (ziyaretçinin hesabı yok). Önce `demo.sql` ve `izinler.sql` çalışmış olmalı.

Yeni talep e-postayla haber verilsin istenirse **Edge Functions → Secrets**'a iki değer eklenir (koda ya da `.env`'e yazılmaz):

- `RESEND_API_KEY` — resend.com hesabından alınan anahtar (yalnız gönderme yetkili)
- `DEMO_BILDIRIM_EPOSTA` — haberin gideceği adres. Gönderen `onboarding@resend.dev` olduğu için Resend yalnız **Resend hesabının
  kendi e-postasına** gönderir; başka adres için Resend'de alan adı doğrulanıp `index.ts`'deki `from` değiştirilir.

İkisi de yoksa ya da e-posta gitmezse talep yine kaydedilir ve panelde **Demo talepleri**nde görünür. Bu ekranı yalnız
`platform_yoneticileri` tablosundaki hesap görür; panele girebilmesi için hesabın en az bir dükkâna üye olması da gerekir.
Talepler 12 ay sonra kendiliğinden silinir. Biri verisinin silinmesini isterse SQL Editor'de:
`delete from demo_talepleri where telefon = '905XXXXXXXXX';`

## Müşteri daveti: QR için uygulama linki

Panel müşteriye davet kodunu WhatsApp ile gönderir. Uygulamanın indirme linki `.env.local` dosyasında
`VITE_UYGULAMA_LINKI=` olarak verilirse mesaja "Uygulamayı indirin" satırı ve davet penceresine QR eklenir; boşsa ikisi de çıkmaz.

## İşgal edilmiş numara

Müşteri "Bu numarayla hesabınız var" der ama hiç hesap açmadıysa (numara başkası tarafından alınmışsa):

1. Platform yöneticisi müşterinin kimliğini ve telefonun ona ait olduğunu doğrular.
2. Supabase **Authentication → Users**'ta `m<telefon>@musteri.usta-defteri.invalid` kullanıcısını siler
   (ör. `m905XXXXXXXXX@…`). O hesaba bağlı müşteri kayıtlarının `hesap_id`'si kendiliğinden boşalır (`on delete set null`).
3. Dükkân müşteriye yeni davet kodu üretir; müşteri "İlk giriş"ten kendi şifresiyle hesabını açar.

## Bilgisayarda test

Canlı veritabanına dokunmaz, geçici bir Postgres (PGlite) kullanır:

```
npm --prefix supabase/test install
npm --prefix supabase/test test
```

Her rol (sahip, çalışan, kasa yetkilisi, başka dükkân, müşteri, girişsiz) için görebilir/göremez testleri çalışır.
İlk çalıştırmadan önce `npm --prefix supabase/test install` gerekir (PGlite yalnız `supabase/test` içine kurulur).

## Ücretsiz deneme: `dukkan-ac` Edge Function

`dukkan-ac` adında fonksiyon aç; `supabase/functions/dukkan-ac/` içindeki **iki dosyayı** (`index.ts`, `mantik.ts`) yükle;
**Enforce JWT verification kapalı**. Herkese açık kayıt **kapalı kalır** (hesabı fonksiyon açar).
Sıra: önce bütün SQL dosyaları, sonra fonksiyon, en son web sitesi.

Ödeyen dükkânı süresiz yapmak (SQL Editor):

```sql
update dukkanlar set deneme_bitis = null where kod = 'ABC123';
```

Deneme dükkânları:

```sql
select ad, kod, telefon, deneme_bitis from dukkanlar where deneme_bitis is not null order by deneme_bitis;
```

Deneme dükkânında günde en çok 10 müşteri daveti üretilebilir; ücretliye geçince sınır kalkar.

Biri deneme verisinin silinmesini isterse (SQL Editor), sonra **Authentication → Users**'tan hesabını sil:

```sql
delete from dukkanlar where id in (select acilan_dukkan from deneme_kayitlari where telefon = '905XXXXXXXXX');
delete from deneme_kayitlari where telefon = '905XXXXXXXXX';
```
