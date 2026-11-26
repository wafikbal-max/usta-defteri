# Plan 1 — Veritabanı temeli

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usta Defteri'nin bütün Supabase tablolarını, satır güvenliğini (RLS) ve kritik SQL fonksiyonlarını yazmak; her rolün neyi görüp neyi göremeyeceğini bilgisayarda (PGlite) test etmek.

**Architecture:** Üç SQL dosyası sırayla çalışır: `sema.sql` (tablolar) → `guvenlik.sql` (yardımcı fonksiyonlar + RLS) → `islemler.sql` (SECURITY DEFINER iş fonksiyonları). Hepsi tekrar çalıştırılabilir (`if not exists`, `create or replace`, `drop policy if exists`). Testler WAFEX'teki gibi PGlite'ta Supabase'i taklit eder (`auth.uid()`, roller), canlı veritabanına dokunmaz.

**Tech Stack:** Postgres 17 (Supabase), PGlite 0.5.16 + pgcrypto, Node (ES modül test betikleri).

**Spec:** `docs/superpowers/specs/2026-11-26-usta-defteri-v1-tasarim.md` (§5, §7, §8, §9, §11, §12). Yol haritası: `2026-11-26-yol-haritasi.md`.

## Global Constraints

- Bütün yeni adlar **Türkçe** ve `snake_case` (tablo, sütun, fonksiyon). Türkçe karakter kullanılmaz (`dukkan`, `musteri`, `cagri`).
- Para: **kuruş** cinsinden `bigint`, her zaman ≥ 0. Oranlar tam sayı yüzde (`kdv_orani int`, 20 = %20).
- Tarih-saat `timestamptz`; "gün" ve "ay" hesapları **Europe/Istanbul** saatine göre.
- Her iş tablosunda `dukkan_id uuid not null references dukkanlar`. Kimlikler `uuid default gen_random_uuid()`.
- `anon` hiçbir tabloya doğrudan erişemez (`revoke all ... from anon`). Anon yalnız `takip_goruntule(token)` fonksiyonunu çağırabilir.
- Her tabloda RLS açık. Müşteri **hiçbir tabloya doğrudan yazamaz**; müşteri yazmaları yalnız `islemler.sql` fonksiyonlarıyla.
- Toplamlar ve bakiyeler saklanmaz; kayıtlardan hesaplanır (mevcut kural, `README.md`).
- SQL dosyaları iki kez üst üste çalıştırılınca hata vermemeli (testte iki kez çalıştırılır).
- Testler: `npm --prefix supabase/test test`. Mevcut `npm test` (132 Vitest testi) de geçmeye devam eder.

## Review Focus

1. **Araç el değiştirdi:** eski sahip yeni sahibin iş emrini/talebini görmemeli, yeni sahip eskisininkini görmemeli. → Task 3 ve Task 5'e test.
2. **Aynı müşteri iki dükkânda:** bir hesap iki dükkâna bağlıysa, A dükkânının üyesi B'deki kaydı görmemeli; müşteri ikisini de görmeli. → Task 4'e test.
3. **Çalışan maliyet görmemeli:** kasa yetkisi olmayan çalışan, alış fiyatını hiçbir yoldan (kalem, stok kartı, stok hareketi, kasa) okuyamamalı. → Task 5'e test.
4. **Kampanya ay sınırı ay dönümünde:** 30 Kasım 23:30 ile 1 Aralık 00:30 (İstanbul) ayrı aylar sayılmalı. → Task 8'e test.
5. **Abonelik pasifken** usta yazamamalı ama müşteri acil çağrı ve mesaj gönderebilmeli. → Task 9'a test.

---

## Dosya yapısı

| Dosya | Sorumluluk |
|---|---|
| `supabase/sema.sql` | Bütün tablolar, kısıtlar, indeksler. İş kuralı yok. |
| `supabase/guvenlik.sql` | Yetki yardımcı fonksiyonları + bütün RLS politikaları + `grant/revoke` + realtime yayını. |
| `supabase/islemler.sql` | SECURITY DEFINER iş fonksiyonları (davet, talep, randevu, teklif kararı, acil, kampanya, tahsilat, takip linki). |
| `supabase/KURULUM.md` | SQL Editor'de çalıştırma sırası (kullanıcı için kısa). |
| `supabase/test/package.json` | PGlite bağımlılığı, `test` betiği. |
| `supabase/test/ortam.mjs` | Supabase taklidi, SQL dosyalarını yükleme, `olarak(rol, kullanici, sql)` yardımcıları, sonuç sayacı. |
| `supabase/test/*.test.mjs` | Her görev kendi test dosyasını ekler (aşağıda). |

---

### Task 1: Test ortamı ve şema iskeleti

**Files:**
- Create: `supabase/test/package.json`, `supabase/test/ortam.mjs`, `supabase/test/calistir.mjs`, `supabase/test/iskelet.test.mjs`
- Create: `supabase/sema.sql`, `supabase/guvenlik.sql`, `supabase/islemler.sql` (yalnız başlık yorumu)
- Modify: `package.json` (kök) → `"test:sql": "npm --prefix supabase/test test"`
- Modify: `.gitignore` → `supabase/test/node_modules`

**Interfaces:**
- Produces (`ortam.mjs`):
  - `export async function kur(): Promise<Ortam>` — PGlite + pgcrypto açar, WAFEX `guvenlik.test.mjs:14-38`'deki taklidi kurar (roller `anon/authenticated/service_role`, `auth.users`, `auth.uid()`, `auth.jwt()`, `create publication supabase_realtime`), sonra `sema.sql → guvenlik.sql → islemler.sql`'i **iki kez** çalıştırır.
  - `Ortam = { q(sql, params?), olarak(kullaniciId | null, sql, params?) → {rows}|{hata}, anon(sql, params?), servis(sql, params?), kullaniciEkle(id, email?), sonuc(ad, ok, ek?), bitir() }`
    `olarak(id, …)` → `authenticated` rolü + `{"sub": id, "role": "authenticated"}` claim'i. `bitir()` HATA sayısı > 0 ise `process.exit(1)`.
  - `calistir.mjs`: `supabase/test/` içindeki bütün `*.test.mjs` dosyalarını sırayla çalıştırır; biri başarısızsa çıkış kodu 1.

- [ ] **Step 1:** `iskelet.test.mjs` yaz: `kur()` hatasız biter; `select 1` döner; `anon` rolüyle `select current_user` = `anon`.
- [ ] **Step 2:** `npm --prefix supabase/test install && npm --prefix supabase/test test` → `ortam.mjs` yokken FAIL.
- [ ] **Step 3:** `ortam.mjs`, `calistir.mjs`, üç boş SQL dosyası, `package.json` (`@electric-sql/pglite` **0.5.16**, `"test": "node calistir.mjs"`).
- [ ] **Step 4:** Test → PASS. `npm test` (kök) → 132 test PASS.
- [ ] **Step 5:** Commit: `Veritabanı: PGlite test ortamı ve SQL dosya iskeleti`

---

### Task 2: Dükkânlar, üyelik, yetki yardımcıları

**Files:**
- Modify: `supabase/sema.sql`, `supabase/guvenlik.sql`
- Test: `supabase/test/yetki.test.mjs`

**Interfaces:**
- Tablolar:
  - `dukkanlar(id, ad, kod text unique not null /* 6 harf, QR/kendi kaydı için */, telefon, adres, il, ilce, vergi_dairesi, vergi_no, abonelik_durumu text check in ('aktif','pasif') default 'aktif', is_emri_sayaci int, is_emri_yili int, olusturma, guncelleme)`
  - `dukkan_ayarlari(dukkan_id pk, randevu_sabah_kapasite int default 4, randevu_ogle_kapasite int default 4, kapali_gunler int[] default '{0}' /* 0=Pazar */, kapali_tarihler date[] default '{}', bildirim_durumlari text[] default '{onay_bekliyor,hazir}')`
  - `dukkan_uyeleri(dukkan_id, kullanici_id → auth.users, rol text check in ('sahip','calisan'), kasa_gorur bool default false, aktif bool default true, pk(dukkan_id, kullanici_id))`
  - `platform_yoneticileri(kullanici_id pk → auth.users)`
- Fonksiyonlar (`guvenlik.sql`, `security definer`, `stable`, `set search_path = public`):
  - `uye_oldugum_dukkanlar() returns setof uuid` — aktif üyelikler
  - `dukkan_uyesi_mi(p_dukkan uuid) returns bool`
  - `dukkan_sahibi_mi(p_dukkan uuid) returns bool`
  - `kasa_gorebilir_mi(p_dukkan uuid) returns bool` — sahip **veya** `kasa_gorur = true`
  - `dukkan_aktif_mi(p_dukkan uuid) returns bool`
  - `platform_yoneticisi_mi() returns bool`
- RLS: `dukkanlar` select → üye veya bağlı müşteri (Task 4'te eklenir) veya platform yöneticisi; update → sahip; insert/delete → yalnız platform yöneticisi. `dukkan_uyeleri` select → aynı dükkânın üyeleri; insert/update/delete → sahip (sahip kendi satırını silemez). `dukkan_ayarlari` select → üye; update → sahip.

- [ ] **Step 1:** Testler (`yetki.test.mjs`), iki dükkân (A, B), kullanıcılar: `sahipA`, `calisanA` (kasa_gorur=false), `kasaciA` (kasa_gorur=true), `sahipB`, `yabanci`:
  - `sahipA` → `select from dukkanlar` yalnız A
  - `yabanci` → 0 satır; `anon` → hata ya da 0 satır
  - `calisanA` → `update dukkanlar set ad=…` 0 satır etkiler
  - `kasa_gorebilir_mi(A)`: sahipA=true, kasaciA=true, calisanA=false, sahipB=false
  - `calisanA` → `insert into dukkan_uyeleri` hata/0; `sahipA` → çalışan ekleyebilir
  - `sahipA` kendi sahiplik satırını silemez
- [ ] **Step 2:** `npm --prefix supabase/test test` → FAIL (tablolar yok)
- [ ] **Step 3:** Tablolar + fonksiyonlar + politikalar
- [ ] **Step 4:** Test → PASS
- [ ] **Step 5:** Commit: `Veritabanı: dükkân, üyelik ve yetki kuralları`

---

### Task 3: Müşteriler, araçlar, sahiplik dönemleri

**Files:**
- Modify: `supabase/sema.sql`, `supabase/guvenlik.sql`
- Test: `supabase/test/musteri-arac.test.mjs`

**Interfaces:**
- Tablolar:
  - `musteriler(id, dukkan_id, ad, telefon text not null /* 90XXXXXXXXXX */, telefon_whatsapp bool default true, telefon2, adres, il, ilce, tur text check in ('bireysel','firma'), unvan, vergi_dairesi, vergi_no, dogum_gunu date, kaynak text check in ('tavsiye','google','sosyal_medya','yoldan','diger'), kaynak_not, not_metni, kvkk_onay_tarihi timestamptz, kampanya_izin_tarihi timestamptz, kayit_durumu text check in ('aktif','onay_bekliyor') default 'aktif', hesap_id uuid null → auth.users, olusturma, guncelleme, unique(dukkan_id, telefon))`
  - `araclar(id, dukkan_id, plaka text not null /* normalize: "34ABC123" */, marka, model, yil int, yakit, vites, motor_hacmi, sasi_no, motor_no, km int, renk, ruhsat_foto_yolu, muayene_bitis date, sigorta_bitis date, kasko_bitis date, not_metni, guncel_sahip_id → musteriler, olusturma, guncelleme, unique(dukkan_id, plaka))`
  - `arac_sahiplikleri(id, dukkan_id, arac_id, musteri_id, baslangic timestamptz, bitis timestamptz null)` — açık dönem en fazla bir tane (`unique (arac_id) where bitis is null`)
- Fonksiyonlar (`guvenlik.sql`):
  - `benim_musteri_kayitlarim() returns setof uuid` — `musteriler.id` where `hesap_id = auth.uid()` and `kayit_durumu = 'aktif'`
  - `arac_benim_mi(p_arac uuid) returns bool` — araç için kendime ait (geçmiş ya da açık) bir sahiplik dönemi var mı
- RLS: üyeler kendi dükkânının müşterilerini/araçlarını tam yönetir (select/insert/update; delete yalnız sahip). Müşteri: kendi `musteriler` satırını görür; `araclar` → `arac_benim_mi(id)`; `arac_sahiplikleri` → yalnız kendi dönemleri.
- Bağlı müşterinin dükkânı görmesi: `dukkanlar` select politikasına `id in (select dukkan_id from musteriler where id in (select benim_musteri_kayitlarim()))` eklenir.

- [ ] **Step 1:** Testler:
  - `calisanA` A'ya müşteri + araç ekler; `sahipB` bunları göremez
  - aynı dükkânda aynı telefon/plaka ikinci kez → unique hatası; farklı dükkânda aynı plaka → izinli
  - müşteri hesabı `m1` (hesap_id bağlı) yalnız kendi `musteriler` satırını ve kendi aracını görür; `m2`'nin aracını göremez
  - `m1` → `insert into araclar` / `update musteriler` hata ya da 0 satır (müşteri doğrudan yazamaz)
  - **Review Focus 1:** araç `m1`'den `m2`'ye geçer (m1 dönemi kapanır, m2 açılır) → ikisi de aracı görür (kendi dönemleri için); dönem kısıtı ikinci açık dönemi reddeder
  - `kayit_durumu='onay_bekliyor'` olan kayıt `benim_musteri_kayitlarim()`'a girmez
  - `m1` A dükkânının `dukkanlar` satırını görür, B'yi görmez
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Tablolar + fonksiyonlar + politikalar
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit: `Veritabanı: müşteri, araç ve sahiplik dönemleri`

---

### Task 4: Davet kodu, müşteri hesabı bağlama, kendi kendine kayıt

**Files:**
- Modify: `supabase/sema.sql`, `supabase/islemler.sql`, `supabase/guvenlik.sql`
- Test: `supabase/test/davet.test.mjs`

**Interfaces:**
- Tablo: `davetler(id, dukkan_id, musteri_id, kod_ozeti text /* sha256(kod) — kodun kendisi saklanmaz */, son_kullanma timestamptz /* +7 gün */, kullanildi timestamptz null, olusturan uuid)` — RLS: yalnız üyeler select; müşteri ve anon göremez.
- Fonksiyonlar (`islemler.sql`):
  - `davet_olustur(p_musteri uuid) returns text` — üye çağırır; 6 haneli rastgele sayı kodu döner, özetini yazar; aynı müşterinin eski kullanılmamış davetlerini geçersiz kılar.
  - `davet_kullan(p_telefon text, p_kod text, p_kullanici uuid) returns uuid /* musteri_id */` — **yalnız `service_role`** (Plan 2'deki Edge Function çağırır). Kod+telefon eşleşir, süresi geçmemiş ve kullanılmamışsa `musteriler.hesap_id = p_kullanici`, davet kullanıldı. Aksi halde `raise exception 'davet_gecersiz'`. Aynı müşterinin önceki `hesap_id`'si değişir (şifre unutma / numara değişimi akışı).
  - `kendi_kaydini_olustur(p_dukkan_kodu text, p_ad text, p_telefon text, p_plaka text, p_marka text, p_model text) returns uuid` — `authenticated` çağırır; `kayit_durumu='onay_bekliyor'`, `hesap_id = auth.uid()` ile yeni müşteri + araç. Aynı telefon dükkânda zaten varsa **yine yeni bekleyen kayıt** açar (otomatik birleştirme yok, tasarım §11).
  - `kaydi_onayla(p_bekleyen uuid, p_birlestir uuid default null) returns uuid` — üye çağırır. `p_birlestir` null → kayıt aktifleşir. Dolu → bekleyen kaydın `hesap_id`'si mevcut kayda geçer, bekleyen kayıt ve aracı silinir (araç mevcut kayıtta yoksa taşınır).
- Bekleyen kaydın sahibi yalnız kendi bekleyen kaydını ve talep oluşturmayı görür (Task 6'da): `bekleyen_kayitlarim() returns setof uuid`.

- [ ] **Step 1:** Testler:
  - `davet_olustur` 6 haneli kod döner; `davetler` tablosunda kodun kendisi yok
  - `davet_kullan` doğru kodla bağlar; **yanlış kod / yanlış telefon / süresi geçmiş / ikinci kullanım** → `davet_gecersiz`
  - `authenticated` kullanıcı `davet_kullan` çağıramaz (izin hatası)
  - yeni davet eskisini geçersiz kılar
  - **Review Focus 2:** aynı hesap A ve B dükkânlarındaki iki müşteri kaydına bağlanır → müşteri iki dükkânı da görür; `sahipA` B'deki kaydı göremez
  - `kendi_kaydini_olustur` bilinen telefonla → yeni bekleyen kayıt; eski kaydın geçmişi bu hesaba görünmez
  - `kaydi_onayla(bekleyen, mevcut)` sonrası hesap mevcut kaydın verisini görür, bekleyen kayıt yok
  - yanlış dükkân kodu → `dukkan_bulunamadi`
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Uygula
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit: `Veritabanı: davet kodu, hesap bağlama ve kendi kendine kayıt`

---

### Task 5: Defter tabloları (iş emri, teklif, cari, stok, parçacı, kasa) ve maliyet gizliliği

Mevcut `src/domain/types.ts` modelinin Türkçe karşılığı. Alanlar oradaki yorumlarla aynı anlamda; adlar Türkçe.

**Files:**
- Modify: `supabase/sema.sql`, `supabase/guvenlik.sql`, `supabase/islemler.sql`
- Test: `supabase/test/defter.test.mjs`

**Interfaces:**
- Tablolar (eşleme: `WorkOrder→is_emirleri`, `WorkOrderItem→is_emri_kalemleri`, `Quote→teklifler`, `ApprovalRecord→onay_kayitlari`, `WorkOrderStatusLog→is_emri_durum_gecmisi`, `LedgerEntry→cari_hareketler`, `StockItem→stok_kartlari`, `StockMovement→stok_hareketleri`, `Supplier→parcacilar`, `SupplierEntry→parcaci_hareketleri`, `CashEntry→kasa_hareketleri`, `DayClose→gun_sonlari`, `MessageTemplate→mesaj_sablonlari`, `MessageLog→mesaj_kayitlari`, `TrackingLink→takip_linkleri`)
  - `is_emirleri(id, dukkan_id, no text, arac_id, musteri_id /* açıldığı andaki sahip */, durum text check in ('kabul','serviste','onay_bekliyor','hazir','teslim'), sikayet, km, hazir_tarihi, teslim_tarihi, …)`
  - `is_emri_kalemleri(id, dukkan_id, is_emri_id, tur text check in ('parca','iscilik'), aciklama, adet numeric, birim_fiyat bigint /* KDV hariç */, kdv_orani int, onayli bool, kaynak text null check in ('stok','disaridan'), stok_karti_id null, …)`
  - `teklifler(id, dukkan_id, is_emri_id, kalem_idler uuid[], durum text check in ('bekliyor','onaylandi','reddedildi'), gonderim, karar_tarihi, karar_yolu text check in ('usta','musteri_link','musteri_uygulama'))`
  - `onay_kayitlari(id, dukkan_id, teklif_id, is_emri_id, karar_yolu, karar text, karar_tarihi, kullanici_bilgisi text, onay_metni text)`
  - `takip_linkleri(id, dukkan_id, token text unique, is_emri_id, son_kullanma timestamptz null, iptal timestamptz null)`
  - **Maliyet ayrı tablolarda** (RLS satır bazlı olduğu için sütun gizlenemez):
    - `stok_kartlari` alış fiyatı **içermez**; `stok_maliyetleri(stok_karti_id pk, dukkan_id, alis_fiyati bigint)`
    - `is_emri_kalemleri` alış fiyatı **içermez**; `kalem_maliyetleri(kalem_id pk, dukkan_id, alis_fiyati bigint, parcaci_id)`
- RLS:
  - Üyeler: `is_emirleri, is_emri_kalemleri, teklifler, is_emri_durum_gecmisi, cari_hareketler (select/insert), stok_kartlari, parcacilar, mesaj_sablonlari, mesaj_kayitlari, takip_linkleri` tam.
  - Yalnız `kasa_gorebilir_mi`: `stok_maliyetleri, kalem_maliyetleri, stok_hareketleri, parcaci_hareketleri, kasa_hareketleri, gun_sonlari`; `cari_hareketler` **delete/update**.
  - Müşteri (select): `is_emirleri` where `musteri_id in benim_musteri_kayitlarim()`; aynı iş emrinin `is_emri_kalemleri, teklifler, onay_kayitlari, is_emri_durum_gecmisi`; kendi `cari_hareketler`'i.
- Fonksiyonlar:
  - `stok_miktarlari(p_dukkan uuid) returns table(stok_karti_id uuid, miktar numeric)` — üye çağırır; maliyetsiz miktar (çalışanın stok görmesi için).
  - `tahsilat_kaydet(p_musteri uuid, p_tutar bigint, p_yontem text, p_is_emri uuid default null, p_not text default null) returns uuid` — üye çağırır; aynı işlemde `cari_hareketler(odeme)` + `kasa_hareketleri(giris, tahsilat)` yazar. Tutar > 0.
  - `takip_goruntule(p_token text) returns jsonb` — **anon** çağırabilir; link aktifse (iptal yok, süresi geçmemiş) dükkân adı/telefonu, plaka, iş emri no, durum çizelgesi, bekleyen teklif kalemleri (satış fiyatları); yoksa `null`. Maliyet ve müşteri telefonu **dönmez**.

- [ ] **Step 1:** Testler:
  - **Review Focus 3:** `calisanA` → `stok_maliyetleri, kalem_maliyetleri, stok_hareketleri, kasa_hareketleri, gun_sonlari, parcaci_hareketleri` 0 satır; `stok_miktarlari(A)` miktarı döner; `kasaciA` maliyetleri görür
  - `calisanA` `tahsilat_kaydet` ile ödeme alır → cari + kasa kaydı oluşur; `calisanA` `delete from cari_hareketler` 0 satır; `kasaciA` silebilir
  - `m1` yalnız kendi iş emirlerini, kalemlerini (alış fiyatı olmadan) ve bakiyesini görür; `m2`'ninkini göremez
  - **Review Focus 1:** araç m1'den m2'ye geçtikten sonra açılan iş emrini m1 göremez; eski iş emrini m2 göremez
  - `anon` → `select from is_emirleri` hata/0; `takip_goruntule(gecerli)` jsonb döner ve içinde `alis`/`telefon` anahtarı yok; iptal edilmiş/süresi geçmiş token → `null`
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Uygula
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit: `Veritabanı: defter tabloları ve maliyet gizliliği`

---

### Task 6: Talepler, cevaplar, mesajlar

**Files:**
- Modify: `supabase/sema.sql`, `supabase/guvenlik.sql`, `supabase/islemler.sql`
- Test: `supabase/test/talep.test.mjs`

**Interfaces:**
- Tablolar:
  - `talepler(id, dukkan_id, musteri_id, arac_id null, tur text check in ('ariza','genel_soru'), aciklama text not null, durum text check in ('yeni','cevaplandi','randevu_alindi','kapandi','is_emrine_dondu','iptal') default 'yeni', is_emri_id null, olusturma, guncelleme)`
  - `talep_cevaplari(id, dukkan_id, talep_id, tur text check in ('net','yaklasik','randevu'), tutar bigint null, alt_tutar bigint null, ust_tutar bigint null, not_metni, onerilen_gun date null, onerilen_aralik text null check in ('sabah','ogle'), cevaplayan uuid, olusturma, kabul_tarihi timestamptz null, kabul_metni text null)` — `net` → `tutar` dolu; `yaklasik` → `alt_tutar < ust_tutar` dolu; `randevu` → tutarlar boş (check kısıtı)
  - `talep_mesajlari(id, dukkan_id, talep_id, gonderen_tur text check in ('musteri','dukkan'), gonderen uuid, metin text not null, olusturma)`
  - `talep_medyalari(id, dukkan_id, talep_id, tur text check in ('foto','video'), yol text /* Storage yolu: <dukkan_id>/<talep_id>/<dosya> */, olusturma)` — talep başına en fazla 4 foto + 1 video (fonksiyonda)
- Fonksiyonlar:
  - `talep_olustur(p_dukkan uuid, p_arac uuid, p_tur text, p_aciklama text) returns uuid` — aktif müşteri **veya bekleyen kaydın sahibi**; araç `arac_benim_mi` olmalı (`genel_soru` için null olabilir).
  - `talep_medya_ekle(p_talep uuid, p_tur text, p_yol text) returns uuid` — talebin müşterisi; sınır aşılırsa `medya_siniri`.
  - `talep_cevapla(p_talep uuid, p_tur text, p_tutar bigint, p_alt bigint, p_ust bigint, p_not text, p_gun date, p_aralik text) returns uuid` — üye; talep `cevaplandi` olur.
  - `talep_cevabini_kabul_et(p_cevap uuid) returns void` — talebin müşterisi; `kabul_tarihi` + sunucunun ürettiği `kabul_metni` (plaka, açıklama, tutar ya da aralık, "yaklaşık" ibaresi) yazılır.
  - `talep_mesaj_yaz(p_talep uuid, p_metin text) returns uuid` — müşteri ya da üye; `gonderen_tur` çağırana göre sunucuda belirlenir.
  - `talep_iptal(p_talep uuid) returns void` — müşteri ya da üye; `is_emrine_dondu` olan iptal edilemez.
- RLS (select): üyeler kendi dükkânı; müşteri kendi talepleri (`musteri_id in benim_musteri_kayitlarim() or in bekleyen_kayitlarim()`). Doğrudan insert/update kimseye açık değil (yalnız fonksiyonlar).

- [ ] **Step 1:** Testler:
  - `m1` kendi aracı için talep açar; `m2`'nin aracıyla açamaz (`arac_size_ait_degil`)
  - bekleyen kayıt sahibi talep açabilir, iş emri göremez
  - `net` cevap tutarsız → hata; `yaklasik` alt ≥ üst → hata; `randevu` tutarlı → hata
  - `talep_cevabini_kabul_et` sonrası `kabul_metni` içinde plaka ve tutar var; `yaklasik` ise metinde "yaklaşık"
  - mesajı müşteri yazınca `gonderen_tur='musteri'`, üye yazınca `'dukkan'`
  - 5. foto → `medya_siniri`; 2. video → `medya_siniri`
  - `sahipB` A'nın taleplerini göremez; `m1` → `insert into talepler` doğrudan → hata
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Uygula
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit: `Veritabanı: talep, cevap ve mesajlaşma`

---

### Task 7: Randevular, kapasite, randevudan iş emri

**Files:**
- Modify: `supabase/sema.sql`, `supabase/guvenlik.sql`, `supabase/islemler.sql`
- Test: `supabase/test/randevu.test.mjs`

**Interfaces:**
- Tablo: `randevular(id, dukkan_id, musteri_id, arac_id, talep_id null, gun date, aralik text check in ('sabah','ogle'), durum text check in ('istendi','onaylandi','baska_zaman_onerildi','geldi','gelmedi','iptal'), onerilen_gun date null, onerilen_aralik text null, not_metni, is_emri_id null, olusturma, guncelleme)`
- Fonksiyonlar:
  - `randevu_doluluk(p_dukkan uuid, p_baslangic date, p_bitis date) returns table(gun date, aralik text, dolu bool)` — müşteri ve üye; **yalnız `onaylandi`** sayılır (tasarım §11); kapalı gün/tarih → dolu.
  - `randevu_iste(p_dukkan uuid, p_arac uuid, p_gun date, p_aralik text, p_talep uuid default null, p_not text default null) returns uuid` — müşteri; geçmiş gün, kapalı gün ya da dolu aralık → `aralik_uygun_degil`. Talep varsa talep `randevu_alindi`.
  - `randevu_onayla(p_randevu uuid) returns void` — üye; onay anında aralık dolduysa `aralik_dolu` (usta başka zaman önerir).
  - `randevu_baska_zaman_oner(p_randevu uuid, p_gun date, p_aralik text) returns void` — üye.
  - `randevu_oneriyi_kabul_et(p_randevu uuid) returns void` — müşteri; öneri gün/aralığa geçer, `onaylandi` (dolu ise `aralik_dolu`).
  - `randevu_iptal(p_randevu uuid) returns void` — müşteri ya da üye.
  - `randevu_gelmedi(p_randevu uuid) returns void` — üye.
  - `randevudan_is_emri_ac(p_randevu uuid, p_km int default null) returns uuid` — üye; `geldi` + yeni `is_emirleri` (durum `kabul`, şikâyet = talep açıklaması ya da randevu notu, `musteri_id` = aracın o anki sahibi, `no` = dükkân sayacı "YYYY-NNNN", yıl dönünce 1). Bağlı talepte **kabul edilmiş `net` cevap** varsa tutarı onaylı bir işçilik kalemi olarak eklenir (KDV dahil tutardan, %20 KDV varsayımıyla KDV hariç birim fiyat); talep `is_emrine_dondu`.
- RLS (select): üyeler kendi dükkânı; müşteri kendi randevuları.

- [ ] **Step 1:** Testler:
  - sabah kapasitesi 2: iki randevu onaylanınca `randevu_doluluk` sabah dolu; üçüncü `randevu_iste` → `aralik_uygun_degil`
  - bekleyen (`istendi`) randevular kapasiteyi doldurmaz
  - Pazar (kapalı gün) ve geçmiş tarih → `aralik_uygun_degil`
  - öneri akışı: öner → müşteri kabul → `onaylandi`, gün/aralık önerilene geçti
  - `randevudan_is_emri_ac`: iş emri no `2026-0001`, ikinci `2026-0002`; kabul edilmiş net 2.400 ₺ (240000 kuruş) → kalem KDV hariç 200000, `kdv_orani` 20, `onayli` true
  - başka dükkânın üyesi onaylayamaz; `m2`, `m1`'in randevusunu iptal edemez
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Uygula
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit: `Veritabanı: randevu, kapasite ve randevudan iş emri`

---

### Task 8: Teklif kararı (müşteri), acil çağrı, kampanya, bildirim cihazları

**Files:**
- Modify: `supabase/sema.sql`, `supabase/guvenlik.sql`, `supabase/islemler.sql`
- Test: `supabase/test/musteri-islemleri.test.mjs`

**Interfaces:**
- Tablolar:
  - `acil_cagrilar(id, dukkan_id, musteri_id, arac_id null, enlem numeric null, boylam numeric null, not_metni, durum text check in ('acik','ilgileniliyor','kapandi'), ilgilenen uuid null, olusturma, guncelleme)`
  - `kampanyalar(id, dukkan_id, baslik text not null, metin text not null, gorsel_yolu null, gonderen uuid, gonderim timestamptz, hedef_sayisi int)`
  - `bildirim_cihazlari(id, kullanici_id, token text unique, platform text check in ('android','ios','web'), son_gorulme)`
  - `bildirim_kayitlari(id, dukkan_id, kullanici_id, tur text, baslik, metin, ilgili_id uuid null, olusturma, okundu timestamptz null)`
  - `platform_ayarlari(id int pk check (id = 1), aylik_kampanya_siniri int default 1)`
- Fonksiyonlar:
  - `teklif_karari_ver(p_teklif uuid, p_onaylanan_kalemler uuid[]) returns void` — teklifin müşterisi; teklif `bekliyor` değilse `teklif_kapali`. Listedeki kalemler `onayli=true`, diğerleri reddedilmiş (`onayli=false` kalır, kayıtta durur). `onay_kayitlari`'na sunucunun ürettiği metin (iş emri no, plaka, her kalem onay/ret, onaylanan toplam), `karar_yolu='musteri_uygulama'`. En az bir kalem onaylandıysa teklif `onaylandi`, hiçbiri değilse `reddedildi`.
  - `acil_cagri_olustur(p_dukkan uuid, p_arac uuid, p_enlem numeric, p_boylam numeric, p_not text) returns uuid` — aktif müşteri; aynı müşterinin **açık** çağrısı varsa yenisini açmaz, mevcut id'yi döner.
  - `acil_cagri_ilgilen(p_cagri uuid) returns void`, `acil_cagri_kapat(p_cagri uuid) returns void` — üye.
  - `kampanya_gonder(p_baslik text, p_metin text, p_gorsel text default null) returns int` — `kasa_gorebilir_mi` (sahip ya da izinli); aynı dükkânın **İstanbul takvim ayında** gönderilmiş kampanya sayısı ≥ sınır → `kampanya_siniri`. Hedef = `kampanya_izin_tarihi` dolu ve `hesap_id` dolu müşteriler; her hedef için `bildirim_kayitlari` satırı; hedef sayısını döner. (Gerçek FCM gönderimi Plan 6.)
  - `bildirim_cihazi_kaydet(p_token text, p_platform text) returns void` — authenticated; token başka kullanıcıdaysa bu kullanıcıya geçer.
  - `kampanya_zamani() returns timestamptz` — `now()` döner; testler ay dönümünü denemek için bunu `create or replace` ile sabitler. `kampanya_gonder` bunu kullanır.
  - `bilgilerimi_guncelle(p_musteri uuid, p_bilgi jsonb) returns void` — kaydın sahibi müşteri; yalnız `telefon2, adres, il, ilce, dogum_gunu, kampanya_izni (bool → kampanya_izin_tarihi now()/null)` anahtarları işlenir, diğerleri yok sayılır (tasarım §8.8).
  - `arac_bilgilerimi_guncelle(p_arac uuid, p_bilgi jsonb) returns uuid` — açık sahiplik dönemi çağıranda olmalı; yalnız `km (yalnız artış), renk, muayene_bitis, sigorta_bitis, kasko_bitis` işlenir. `plaka, sasi_no, motor_no` gelirse güncellenmez; `genel_soru` türünde talep açılır ("Plaka/şasi değişikliği isteği: …") ve **o talebin id'si** döner; bu anahtarlar yoksa `null` döner.
- RLS (select): `acil_cagrilar` üyeler + kendi çağrısı (müşteri); `kampanyalar` üyeler + bağlı müşteriler (kendi dükkânı); `bildirim_kayitlari` yalnız `kullanici_id = auth.uid()`; `bildirim_cihazlari` yalnız kendi.

- [ ] **Step 1:** Testler:
  - `teklif_karari_ver(t, [k1])` (k1, k2 teklifte) → k1 onaylı, k2 onaysız ve duruyor; teklif `onaylandi`; onay kaydı metninde "reddedildi" ve iş emri no var; ikinci çağrı → `teklif_kapali`; `m2` çağıramaz
  - açık acil çağrı varken ikinci `acil_cagri_olustur` aynı id'yi döner; `sahipB` A'nın çağrısını göremez
  - `calisanA` `kampanya_gonder` → yetki hatası; `sahipA` gönderir, hedef sayısı yalnız izinli+hesaplı müşteriler
  - **Review Focus 4:** `gonderim = '2026-11-30 23:30+03'` kayıtlıyken ikinci gönderim aynı ay → `kampanya_siniri`; `'2026-12-01 00:30+03'` saatiyle (test için zaman parametresi: fonksiyon `now()` yerine `kampanya_zamani()` yardımcı fonksiyonunu kullanır, test bunu `create or replace` ile sabitler) → izinli
  - `m1` başka kullanıcının `bildirim_kayitlari`'nı göremez
  - `bilgilerimi_guncelle(m1, {"adres":"X","ad":"Hacker"})` → adres değişir, ad değişmez; `kampanya_izni:false` → `kampanya_izin_tarihi` null
  - `arac_bilgilerimi_guncelle(arac, {"km": 90000})` km düşüşünü reddeder (`km_azalamaz`); `{"plaka":"34XYZ1"}` plakayı değiştirmez, `genel_soru` talebi açar ve id döner
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Uygula
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit: `Veritabanı: teklif kararı, acil çağrı, kampanya ve bildirim kayıtları`

---

### Task 9: Pasif abonelik, realtime, kurulum notu

**Files:**
- Modify: `supabase/guvenlik.sql`, `supabase/islemler.sql`
- Create: `supabase/KURULUM.md`
- Test: `supabase/test/abonelik.test.mjs`

**Interfaces:**
- Pasif abonelik (tasarım §11): üyelerin **bütün insert/update/delete** politikalarına ve üye çağırdığı yazma fonksiyonlarına `dukkan_aktif_mi(dukkan_id)` şartı (fonksiyonlarda `raise exception 'abonelik_pasif'`). Müşteri fonksiyonları (`talep_olustur`, `talep_mesaj_yaz`, `acil_cagri_olustur`, `teklif_karari_ver`, `randevu_iptal`) etkilenmez. `kampanya_gonder` pasifte reddedilir. Okuma her zaman açık.
- Realtime: `supabase_realtime` yayınına `is_emirleri, is_emri_durum_gecmisi, teklifler, talepler, talep_cevaplari, talep_mesajlari, randevular, acil_cagrilar, bildirim_kayitlari` eklenir (tekrar çalışınca hata vermeyecek şekilde).
- `KURULUM.md`: SQL Editor'de sıra `sema.sql → guvenlik.sql → islemler.sql`; ilk dükkânı ve sahibini açma örneği (yer tutucu e-posta ile, **parola yok**); testin nasıl çalıştırılacağı.

- [ ] **Step 1:** Testler:
  - **Review Focus 5:** A pasif → `sahipA` müşteri ekleyemez / iş emri güncelleyemez / `talep_cevapla` → `abonelik_pasif`; okuma çalışır; `m1` `acil_cagri_olustur` ve `talep_mesaj_yaz` yapabilir; `kampanya_gonder` → `abonelik_pasif`
  - B aktif kaldığı için `sahipB` yazabilir
  - `pg_publication_tables` listesinde yukarıdaki 9 tablo var
- [ ] **Step 2:** FAIL
- [ ] **Step 3:** Uygula
- [ ] **Step 4:** PASS — ardından bütün testler: `npm --prefix supabase/test test` ve `npm test` → hepsi PASS
- [ ] **Step 5:** Codex incelemesi: `codex exec -s read-only -C . -o <scratchpad>/codex-plan1.md "AGENTS.md'deki 'Codex inceleme yaparken' sırasıyla supabase/ klasöründeki değişiklikleri incele (git diff). Türkçe yaz, dosya değiştirme."` Bulguları tek tek değerlendir, katılınanları düzelt (her düzeltme testle).
- [ ] **Step 6:** Commit: `Veritabanı: pasif abonelik, realtime yayını ve kurulum notu`
