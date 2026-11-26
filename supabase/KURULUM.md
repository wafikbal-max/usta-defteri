# Veritabanı kurulumu

Usta Defteri'nin Supabase veritabanı altı SQL dosyasından oluşur. Hepsi tekrar çalıştırılabilir; bir dosyayı değiştirdikten sonra **altısını sırayla** yeniden çalıştırmak güvenlidir.

## Supabase SQL Editor'de sıra

1. `sema.sql` — tablolar
2. `guvenlik.sql` — yetki kuralları (RLS), pasif abonelik denetimi, realtime
3. `islemler.sql` — iş fonksiyonları (davet, talep, randevu, teklif, acil, kampanya…)
4. `uygulama.sql` — uygulamanın kullandığı okuma/yazma fonksiyonları
5. `giris.sql` — giriş: üyeliklerim, davet kontrolü, oturum kapatma
6. `izinler.sql` — en son: girişsiz erişimi kapatır, yalnız takip sayfasını açar

Her dosyanın tamamını SQL Editor'e yapıştırıp **Run** de. Hata çıkarsa sonrakine geçme.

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

Supabase **Edge Functions → Deploy a new function** ile `davet-kullan` adında fonksiyon aç; `supabase/functions/davet-kullan/` içindeki **iki dosyayı** (`index.ts`, `mantik.ts`) yükle. Fonksiyon ayarlarında **Enforce JWT verification kapalı** olmalı (müşterinin henüz hesabı yok). `SUPABASE_URL`, `SUPABASE_ANON_KEY` ve `SUPABASE_SERVICE_ROLE_KEY` Supabase'in kendi ortam değişkenleridir; elle anahtar girilmez.

## Bilgisayarda test

Canlı veritabanına dokunmaz, geçici bir Postgres (PGlite) kullanır:

```
npm --prefix supabase/test install
npm --prefix supabase/test test
```

Her rol (sahip, çalışan, kasa yetkilisi, başka dükkân, müşteri, girişsiz) için görebilir/göremez testleri çalışır.
