# Plan 4 — Talep, mesaj, randevu — Uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usta, müşterinin arıza bildirimlerini ve sorularını panelde görür, üç türden biriyle (net / yaklaşık fiyat / yalnız randevu) cevaplar, talebin altında yazışır, fotoğraf/videoya bakar, randevuları kapasiteye göre yönetir ve talebi ya da randevuyu tek dokunuşla iş emrine çevirir; müşteri uygulaması gelmeden (Plan 5) telefonla gelen talep ve randevuyu usta kendisi kaydedebilir.

**Architecture:** Veritabanı tabloları ve müşteri/usta yazma fonksiyonlarının çoğu Plan 1'de hazır (`supabase/islemler.sql`: `talep_olustur`, `talep_cevapla`, `talep_cevabini_kabul_et`, `talep_mesaj_yaz`, `talep_iptal`, `randevu_*`, `randevudan_is_emri_ac`). Bu plan eksikleri ekler: panel için okuma/sayfalama fonksiyonları, usta adına talep/randevu, talepten doğrudan iş emri, okunmamış mesaj işareti, randevu ayarları ve Storage (talep medyası). Talep ve randevu yalnız bulutta anlamlı olduğu için yeni ayrı sözleşme `TalepRepo` (`src/data/talep.ts`) yazılır; `HesapRepo` gibi demo modunda `null`dur ve ilgili menü/ekranlar gizlenir (Dexie uygulaması yazılmaz). Ekranlar `src/panel/` altında; geniş ekranda panel sayfası, dar ekranda ve Capacitor'da aynı bileşenler tek kolonda.

**Tech Stack:** React 19, Vite, TypeScript, Supabase (Postgres + RLS + Storage + Realtime), PGlite (SQL testleri), Vitest. **Yeni bağımlılık yok** (resim küçültme tarayıcının `canvas`'ıyla).

**Spec:** `docs/superpowers/specs/2026-11-26-usta-defteri-v1-tasarim.md` (§8.2 arıza bildirimi ve teklif, §8.3 genel soru, §8.4 randevu, §8.10 panel sayfaları, §8.11 usta mobil, §9 medya ve canlılık, §11 randevu kapasitesi ve net fiyat kabulü). Yol haritası: `docs/superpowers/plans/2026-11-26-yol-haritasi.md` (Plan 4 satırı). Plan 3'ün bıraktıkları: `PROJE_NOTLARI.md` → Sıradaki iş.

## Global Constraints

- Yeni dosya/fonksiyon/tablo/SQL adları **Türkçe**. Dokunulan eski dosyada o dosyanın düzeni korunur (`src/domain/types.ts`, `src/data/types.ts` İngilizce).
- Para **kuruş** tam sayı. Net/yaklaşık fiyat **KDV dahil** girilir ve gösterilir; yaklaşıkta ekranda "yaklaşık, araç görülünce netleşir" yazar (§8.2). İş kuralı `src/domain`'de ve testli; ekranda hesap yok.
- Talep durumları: `yeni → cevaplandi → (randevu_alindi | kapandi) → is_emrine_dondu`; `iptal` her an (iş emrine dönmüşse değil). Randevu durumları: `istendi → (onaylandi | baska_zaman_onerildi → onaylandi) → (geldi | gelmedi)`; `iptal`.
- Randevu: yalnız gün + **sabah / öğleden sonra**; kapasiteden yalnız **onaylanmış** randevular düşer; geçmiş gün, kapalı haftanın günü ve kapalı tarih seçilemez (`aralik_dolu_mu`, değiştirilmez).
- Medya: talep başına en çok **4 fotoğraf + 1 video (≤ 30 sn)**; fotoğraf istemcide uzun kenarı **1600 px** JPEG'e küçültülür. Bucket özel (`talep-medya`), dosya sınırı **25 MB**, yol `<dukkan_id>/<talep_id>/<uuid>.<uzantı>`. Görüntüleme imzalı adresle (**1 saat**).
- Mesaj metni 1–**2000** karakter. Talep açıklaması 1–**2000** karakter.
- Bileşen Supabase'e doğrudan dokunmaz: yalnız `repo`, `hesapRepo`, `talepRepo` ve `src/giris/`. `src/domain` veri katmanının tiplerini içe aktarmaz; ihtiyaç duyduğu alanları kendi küçük yapısal tipiyle tanımlar.
- Kapsam dışı: müşterinin talep açma, medya yükleme, cevap kabul ve randevu isteme **ekranları** (Plan 5; SQL'leri hazır), bildirimler ve randevu hatırlatması (Plan 6), ruhsat okuma (ayrı plan).
- Liste trafiği (Plan 3 kuralı): hiçbir liste tam liste indirmez; sayfa boyu **50**, `{ limit, offset }`, kararlı sıra (`guncelleme desc, id desc`); arama `tr_kucuk`. Randevu listesi tarih aralığıyla, en çok **62 gün**. Canlılık mevcut `canlilik.ts` tablolarıyla (talepler, talep_cevaplari, talep_mesajlari, randevular zaten listede); değişiklikte yalnız açık sayfa tazelenir.
- Usta yazmaları (`*_dukkan`, `talepten_is_emri_ac`, `randevu_ayarlarini_guncelle`, `talep_kapat`) abonelik pasifse `abonelik_pasif` (`dukkan_aktif_mi`). Müşterinin yazışması pasifte de açık kalır (mevcut kural, §11).
- Randevu ayarlarını yalnız **sahip** değiştirir; talep/randevu işlemlerini her aktif üye yapar (kasa yetkisi gerekmez).
- SQL çalıştırma sırası (yeni dosyalar `talep.sql`, `medya.sql`): `sema.sql → guvenlik.sql → islemler.sql → uygulama.sql → giris.sql → panel.sql → talep.sql → medya.sql → izinler.sql`. `supabase/test/ortam.mjs` `SQL_DOSYALARI` ve `supabase/KURULUM.md` aynı sırada. Dosyalar tekrar çalıştırılabilir.
- Renk/ölçü yalnız `src/styles/tokens.css`; renk anlamları: mavi ana eylem, kırmızı acil, yeşil hazır/tahsil, **amber cevap/onay bekliyor**. Her ekran açık + koyu mod; dokunma alanı en az `--tap`; metin Türkçe, kısa.
- Kişisel veri testlere, örnek dosyalara, loglara girmez.
- Her görev sonunda: `npm run typecheck`, `npm test`, `npm --prefix supabase/test test` geçer. Plan bitince Codex (CLI, salt okunur) `AGENTS.md` sırasıyla inceler.
- Commit: kullanıcı onay verdiyse görev sonunda; vermediyse adım atlanır. Çalışma dalı `plan-4-talep-randevu` (`main`'den, Plan 3 birleştikten sonra).

## Review Focus

1. **Aynı talebe iki usta aynı anda cevap verirse ya da müşteri cevabı kabul ederken usta yeni cevap yazarsa:** müşteri yalnız gördüğü cevabı kabul edebilir; yeni cevap gelince eski cevabın "Kabul et"i kalkar (en son cevap geçerli), kabul edilmiş cevap varken usta yeni cevap yazarsa kabul düşmez ama iş emrine en son **kabul edilen** net fiyat taşınır. → Task 1 testi.
2. **Talep zaten iş emrine dönmüşken** ikinci kez "İş emrine çevir" (iki sekme, iki usta): ikinci çağrı `talep_durumu_uygun_degil`, ikinci iş emri açılmaz; talebe bağlı onaylı randevu varsa o da `geldi` olur, randevudan ikinci iş emri açılamaz. → Task 1 testi.
3. **Telefonla gelen talepte müşterinin aracı başkasına devredilmişse** ya da başka dükkânın aracı/müşterisi seçilirse: `arac_size_ait_degil` / `yetki_yok`; genel soruda araç boş olabilir. → Task 1 testi.
4. **Kapasite düşürülünce** (sabah 4 → 2, o gün zaten 3 onaylı randevu var): mevcut onaylılar iptal olmaz, liste "kapasite aşıldı" uyarısı gösterir, yeni onay `aralik_dolu` alır. Kapalı tarih eklenince o güne ait onaylı randevular listede kırmızı "Bu gün kapalı" etiketi alır. → Task 2 ve Task 6 testleri.
5. **Medyada yetkisiz erişim:** başka dükkânın üyesi ya da başka müşteri bir yolun imzalı adresini isteyemez; müşteri başkasının talep klasörüne dosya yükleyemez; 5. fotoğrafın satırı `medya_siniri` alır ve yüklenen dosya Storage'dan silinir (yetim dosya kalmaz). → Task 3 testi.

---

## Dosya yapısı

| Dosya | Sorumluluk |
|---|---|
| `supabase/sema.sql` | `talepler.dukkan_okuma`, `talepler.musteri_okuma`, `talepler.kaynak` sütunları (`add column if not exists`). |
| `supabase/talep.sql` (yeni) | Panel okuma/sayfalama, usta adına talep ve randevu, talepten iş emri, okundu işareti, talep kapatma, randevu ayarları. |
| `supabase/medya.sql` (yeni) | `talep-medya` bucket'ı, `storage.objects` politikaları, medya kullanım sorgusu. |
| `supabase/islemler.sql` | Ortak yardımcı `talep_fiyatini_kaleme_tasi` (randevudan ve talepten iş emri aynı yolu kullanır). |
| `supabase/test/talep.test.mjs`, `supabase/test/medya.test.mjs` (yeni) | SQL/RLS testleri. `ortam.mjs` PGlite'ta küçük bir `storage` taslağı kurar. |
| `src/domain/talep.ts` (yeni) | Etiketler, cevap özeti metni, cevap doğrulama, randevu günü seçenekleri, okunmamış hesabı. |
| `src/lib/resimKucult.ts` (yeni) | Fotoğrafı 1600 px JPEG'e küçültme, video süresi okuma. |
| `src/data/talep.ts` (yeni) | `TalepRepo` sözleşmesi ve tipleri. |
| `src/data/supabase/talep.ts` (yeni) | `createTalepRepo(rpc, depolama, dukkanId): TalepRepo`. |
| `src/data/repo.ts`, `src/giris/oturum.ts` | `talepRepo` + `talepRepoyuAyarla`; usta girişinde ayarlanır, çıkış/demoda `null`. |
| `src/panel/Talep*.tsx`, `src/panel/Randevu*.tsx` (yeni) | Talepler, talep detayı, randevular, randevu ayarları ve formlar. |
| `src/domain/zamanCizelgesi.ts`, `src/domain/bugun.ts`, `src/giris/yetki.ts` | Zaman çizelgesi, Bugün özeti ve menüye talep/randevu. |
| `tests/talep.test.ts`, `tests/talepRepo.test.ts`, `tests/resimKucult.test.ts` (yeni) | Domain ve repo testleri. |

---

### Task 1: Talepler — panel okuma, usta adına talep, talepten iş emri

**Files:**
- Create: `supabase/talep.sql`, `supabase/test/talep.test.mjs`
- Modify: `supabase/sema.sql`, `supabase/islemler.sql` (`talep_fiyatini_kaleme_tasi`, `randevudan_is_emri_ac` onu kullanır), `supabase/izinler.sql`, `supabase/test/ortam.mjs` (`SQL_DOSYALARI`), `supabase/KURULUM.md`

**Interfaces:**
- Produces (şema): `talepler.kaynak text not null default 'musteri' check (kaynak in ('musteri','dukkan'))`, `talepler.dukkan_okuma timestamptz`, `talepler.musteri_okuma timestamptz`.
- Produces (SQL, `talep.sql`; hepsi `security definer`, üye değilse `yetki_yok`):
  - `talep_sayilari(p_dukkan uuid) returns jsonb` → `{ yeni: int, cevapBekleyen: int, okunmamis: int }`. `cevapBekleyen`: durumu `yeni` olanlar; `okunmamis`: `dukkan_okuma` boş ya da son müşteri mesajından eski olan açık talepler.
  - `talepleri_listele(p_dukkan uuid, p_sorgu jsonb) returns jsonb` — `p_sorgu`: `limit`, `offset` (`sayfa_dogrula`), `durum` (`acik` = `yeni|cevaplandi|randevu_alindi`, ya da tek durum), `arama` (müşteri adı, plaka, açıklama; `tr_kucuk`). Satır: `{ talep, musteri: {id, ad, telefon}, arac: {id, plaka, marka, model} | null, sonMesaj: {metin, gonderenTur, olusturma} | null, okunmamis: boolean, medyaSayisi: int }`. Sıra `guncelleme desc, id desc`.
  - `talep_detay(p_talep uuid) returns jsonb` → `{ talep, musteri, arac, cevaplar[] (eskiden yeniye), mesajlar[] (eskiden yeniye), medya[] {id, tur, yol}, randevular[] }`. Çağıran üyeyse `dukkan_okuma = now()` yazmaz (okuma ayrı fonksiyon).
  - `talep_okundu(p_talep uuid) returns void` — üye: `dukkan_okuma = now()`; talebin müşterisi: `musteri_okuma = now()`.
  - `talep_ac_dukkan(p_dukkan uuid, p_musteri uuid, p_arac uuid, p_tur text, p_aciklama text) returns uuid` — `kaynak = 'dukkan'`; müşteri bu dükkânın aktif kaydı değilse `yetki_yok`; `p_arac` müşterinin **şu anki** aracı değilse `arac_size_ait_degil`; açıklama 1–2000 değilse `gecersiz_bilgi`; pasifte `abonelik_pasif`.
  - `talep_kapat(p_talep uuid) returns void` — yalnız `cevaplandi|randevu_alindi` → `kapandi`, değilse `talep_durumu_uygun_degil`.
  - `talepten_is_emri_ac(p_talep uuid, p_km int default null) returns uuid` — talep `tur='ariza'` ve durumu `yeni|cevaplandi|randevu_alindi` değilse `talep_durumu_uygun_degil` (talep satırı `for update`); aracın güncel sahibi talebin müşterisi değilse `arac_sahibi_degisti`; iş emri `randevudan_is_emri_ac` ile aynı alanlarla açılır (şikâyet = açıklama, `kabul` durum geçmişi, km); `talep_fiyatini_kaleme_tasi`; talebe bağlı `onaylandi` randevu varsa `geldi` + `is_emri_id`; talep `is_emrine_dondu`.
- Produces (`islemler.sql`): `talep_fiyatini_kaleme_tasi(p_talep uuid, p_is_emri uuid) returns void` — en son **kabul edilmiş** `net` cevabın tutarını KDV %20 dahil kabul ederek bugünkü formülle (`round(tutar * 100.0 / 120)`) tek onaylı işçilik kalemi yazar; kabul edilmiş net yoksa hiçbir şey yazmaz. `randevudan_is_emri_ac` kendi içindeki aynı kodu bununla değiştirir (davranış aynı).
- `talep_mesaj_yaz` ve `talep_olustur` 2000 karakter sınırı alır (`gecersiz_bilgi`); `talep_cevapla` yeni cevapla, kabul edilmemiş eski cevapları geçersiz saymak için ek sütun gerekmez: istemci "geçerli cevap = en son cevap" kuralını kullanır, `talep_cevabini_kabul_et` en son cevap değilse `cevap_eskidi` fırlatır.

- [ ] **Step 1:** `supabase/test/talep.test.mjs` yaz (mevcut `randevu.test.mjs` düzeninde `o.olarak`, `hata`):
  - `talep_ac_dukkan` çalışanA ile m1'in arac1'ine → id döner, `kaynak='dukkan'`; m1'in devredilmiş aracıyla → `arac_size_ait_degil`; B dükkânının müşterisiyle → `yetki_yok`; `genel_soru` + araç `null` → başarılı; 2001 karakter → `gecersiz_bilgi`.
  - `talepleri_listele(A, {limit:2, offset:0})` ve `{limit:2, offset:2}` aynı `guncelleme`li 3 talepte kesişmez; `arama: 'İSTANBUL'` "istanbul" geçen açıklamayı bulur; B üyesi → `yetki_yok`; müşteri hesabı → `yetki_yok`.
  - Müşteri mesaj yazınca `talep_sayilari(A).okunmamis` 1; üye `talep_okundu` sonrası 0.
  - Usta iki cevap yazar (net 100000, sonra net 120000); müşteri ilk cevabı kabul etmeye çalışır → `cevap_eskidi`; ikinciyi kabul eder → başarılı.
  - `talepten_is_emri_ac`: kabul edilmiş net 120000 → iş emrinde tek işçilik kalemi `birim_fiyat = 100000`, talep `is_emrine_dondu`; ikinci çağrı → `talep_durumu_uygun_degil`; talebe bağlı onaylı randevu `geldi` olur ve `randevudan_is_emri_ac` → `randevu_durumu_uygun_degil`; araç devredildiyse → `arac_sahibi_degisti`; `genel_soru` talebi → `talep_durumu_uygun_degil`.
  - Pasif dükkânda `talep_ac_dukkan` ve `talepten_is_emri_ac` → `abonelik_pasif`; müşteri mesajı pasifte de yazılır.
  - `randevudan_is_emri_ac` mevcut testleri değişmeden geçer.
- [ ] **Step 2:** Çalıştır: `npm --prefix supabase/test test` → yeni testler FAIL.
- [ ] **Step 3:** Şema sütunlarını, `talep.sql`'i, ortak yardımcıyı, sınırları yaz; `ortam.mjs` ve `KURULUM.md`'yi sekiz/dokuz dosya sırasıyla güncelle.
- [ ] **Step 4:** Çalıştır: `npm --prefix supabase/test test` → geçer.
- [ ] **Step 5: Commit** — `Talep: panel listesi ve detayı, usta adına talep, talepten iş emri, okunmamış işareti`

---

### Task 2: Randevular — liste, usta adına randevu, randevu ayarları

**Files:**
- Modify: `supabase/talep.sql`, `supabase/test/talep.test.mjs`

**Interfaces:**
- Produces (SQL):
  - `randevulari_listele(p_dukkan uuid, p_baslangic date, p_bitis date) returns jsonb` — aralık 62 günden uzunsa `gecersiz_bilgi`. Satır: `{ randevu, musteri: {id, ad, telefon}, arac: {id, plaka, marka, model}, talep: {id, aciklama} | null, gunKapali: boolean, kapasiteAsildi: boolean }`. Sıra `gun, aralik desc ('sabah' önce), olusturma`. `kapasiteAsildi`: o gün+aralıkta onaylı sayı > kapasite (kapasite sonradan düşürüldüyse).
  - `randevu_sayilari(p_dukkan uuid) returns jsonb` → `{ bekleyenIstek: int, bugun: int }` (`istendi` sayısı; `bugun_istanbul()` günündeki `onaylandi`).
  - `randevu_olustur_dukkan(p_dukkan uuid, p_musteri uuid, p_arac uuid, p_gun date, p_aralik text, p_talep uuid default null, p_not text default null) returns uuid` — doğrudan `onaylandi`; dükkân ayar satırı kilitlenir (`randevu_uye_kilitle` deseni); `aralik_dolu_mu` → `aralik_dolu`; araç müşterinin şu anki aracı değilse `arac_size_ait_degil`; talep verilirse aynı müşterinin olmalı ve `randevu_alindi` olur; pasifte `abonelik_pasif`.
  - `randevu_ayarlari(p_dukkan uuid) returns jsonb` → `{ sabahKapasite, ogleKapasite, kapaliGunler: int[], kapaliTarihler: string[] }` (üye okur).
  - `randevu_ayarlarini_guncelle(p_dukkan uuid, p_bilgi jsonb) returns void` — yalnız sahip (`yetki_yok`); kapasite 0–50, hafta günü 0–6, tarih geçerli; geçmiş tarihler kaydedilirken atılır. Mevcut onaylı randevulara dokunmaz.

- [ ] **Step 1:** `talep.test.mjs`'e ekle: `randevu_olustur_dukkan` kapasite 2 iken üçüncüde `aralik_dolu`; Pazar → `aralik_dolu` (kapalı gün); devredilmiş araç → `arac_size_ait_degil`; `randevulari_listele(A, G, G+70)` → `gecersiz_bilgi`; sahip kapasiteyi 1'e düşürünce o günün iki onaylı randevusu iptal olmaz ve satırlarda `kapasiteAsildi: true`; kapalı tarihe eklenen günün randevusu `gunKapali: true`; çalışan `randevu_ayarlarini_guncelle` → `yetki_yok`; kapasite 51 → `gecersiz_bilgi`; `randevu_sayilari.bekleyenIstek` müşteri isteğinden sonra 1, onaydan sonra 0; B üyesi hiçbirini çağıramaz.
- [ ] **Step 2:** Çalıştır → FAIL. SQL'i yaz. Çalıştır: `npm --prefix supabase/test test` → geçer.
- [ ] **Step 3: Commit** — `Randevu: tarih aralığıyla liste, usta adına randevu, kapasite ve kapalı gün ayarları`

---

### Task 3: Talep medyası — Storage ve imzalı adres

**Files:**
- Create: `supabase/medya.sql`, `supabase/test/medya.test.mjs`, `src/lib/resimKucult.ts`, `tests/resimKucult.test.ts`
- Modify: `supabase/test/ortam.mjs` (storage taslağı), `supabase/islemler.sql` (`talep_medya_ekle` yolu doğrular), `supabase/KURULUM.md`

**Interfaces:**
- `medya.sql`: `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('talep-medya', 'talep-medya', false, 26214400, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm']) on conflict (id) do update …`. `storage.objects` politikaları (`bucket_id = 'talep-medya'`):
  - select: `dukkan_uyesi_mi(klasor[1]::uuid) or talep_benim_mi(klasor[2]::uuid)` (`klasor = storage.foldername(name)`).
  - insert: `talep_benim_mi(klasor[2]::uuid)` ve talebin `dukkan_id` = `klasor[1]` (müşteri yükler) **ya da** `dukkan_uyesi_mi(klasor[1]::uuid)` (usta telefonla gelen talebe ekler).
  - delete: yükleyen (`owner = auth.uid()`) ya da üye. update politikası yok.
- `talep_medya_ekle(p_talep, p_tur, p_yol)`: yol `<dukkan_id>/<talep_id>/` ile başlamıyorsa `gecersiz_bilgi`; üye de çağırabilir (talep kendi dükkânındaysa). Sınır kontrolü aynı (`medya_siniri`).
- `medya_kullanimi(p_dukkan uuid) returns jsonb` → `{ bayt: bigint, dosya: int }` (`storage.objects.metadata->>'size'`, klasör = dükkân); yalnız sahip.
- PGlite taslağı (`ortam.mjs`, yalnız testte): `create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text, owner uuid, metadata jsonb); create function storage.foldername(name text) returns text[] … string_to_array(name, '/') eksi son öğe`. RLS `storage.objects` üzerinde açılır (gerçek Supabase'deki gibi).
- `src/lib/resimKucult.ts`: `function hedefBoyut(genislik: number, yukseklik: number, enUzun = 1600): { genislik: number; yukseklik: number }` (oranı korur, büyütmez, tam sayıya yuvarlar); `async function fotografiKucult(dosya: File): Promise<Blob>` (canvas, `image/jpeg`, kalite 0.82); `async function videoSuresi(dosya: File): Promise<number>` (saniye, `<video>` metadata).

- [ ] **Step 1:** `tests/resimKucult.test.ts`: `hedefBoyut(4000, 3000)` → `{1600, 1200}`; `hedefBoyut(3000, 4000)` → `{1200, 1600}`; `hedefBoyut(800, 600)` → aynı; `hedefBoyut(1601, 1)` → `{1600, 1}`.
- [ ] **Step 2:** `supabase/test/medya.test.mjs`: m1 kendi talep klasörüne `storage.objects` insert edebilir, m2 m1'in klasörüne edemez; B üyesi A klasörünü select edemez; A üyesi edebilir; `talep_medya_ekle` yanlış klasör yoluyla → `gecersiz_bilgi`; 5. fotoğraf → `medya_siniri`; çalışanA `medya_kullanimi` → `yetki_yok`, sahip → toplam bayt doğru.
- [ ] **Step 3:** Çalıştır → FAIL. Yaz. Çalıştır: `npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 4: Commit** — `Medya: talep fotoğraf/video Storage bucket'ı, klasör politikaları, küçültme yardımcıları`

---

### Task 4: TalepRepo sözleşmesi, domain kuralları ve Supabase uygulaması

**Files:**
- Create: `src/domain/talep.ts`, `src/data/talep.ts`, `src/data/supabase/talep.ts`, `tests/talep.test.ts`, `tests/talepRepo.test.ts`
- Modify: `src/data/repo.ts`, `src/giris/oturum.ts`, `src/data/supabase/rpc.ts` (hata anahtarları → Türkçe metin)

**Interfaces:**
- `src/domain/talep.ts`:
  - `type TalepDurumu = 'yeni' | 'cevaplandi' | 'randevu_alindi' | 'kapandi' | 'is_emrine_dondu' | 'iptal'`; `TALEP_DURUM_ETIKETLERI` (Yeni, Cevaplandı, Randevu alındı, Kapandı, İş emrine döndü, İptal).
  - `type CevapTuru = 'net' | 'yaklasik' | 'randevu'`; `type Aralik = 'sabah' | 'ogle'`; `ARALIK_ETIKETLERI` (Sabah, Öğleden sonra).
  - `type RandevuDurumu = 'istendi' | 'onaylandi' | 'baska_zaman_onerildi' | 'geldi' | 'gelmedi' | 'iptal'`; `RANDEVU_DURUM_ETIKETLERI` (İstendi, Onaylandı, Başka zaman önerildi, Geldi, Gelmedi, İptal).
  - `function cevapOzeti(c: { tur: CevapTuru; tutar?: Kurus; altTutar?: Kurus; ustTutar?: Kurus }): string` — net: `"4.500 ₺ (KDV dahil)"`; yaklaşık: `"Yaklaşık 4.000 – 6.000 ₺ (KDV dahil; araç görülünce netleşir)"`; randevu: `"Fiyat araç görüldükten sonra verilecek"`. SQL `talep_cevabini_kabul_et` metniyle aynı ifadeler.
  - `function cevapGirdisiniDogrula(g: CevapGirdisi): CevapGirdisi` — `RepoError`: net'te tutar yok/≤0 → `'Fiyatı yazın.'`; yaklaşıkta alt ≥ üst → `'Alt fiyat üst fiyattan küçük olmalı.'`; önerilen gün varsa aralık zorunlu → `'Sabah mı öğleden sonra mı, seçin.'`; not > 2000 → `'Not çok uzun.'`.
  - `function gecerliCevap<T extends { olusturma: string }>(cevaplar: T[]): T | null` (en son cevap).
  - `function gunSecenekleri(doluluk: { gun: string; aralik: Aralik; dolu: boolean }[]): { gun: string; sabah: boolean; ogle: boolean }[]` (`true` = seçilebilir; ikisi de dolu günler listede kalır, ikisi de `false`).
- `src/data/talep.ts` (tipler SQL çıktısıyla birebir, camelCase): `Talep`, `TalepCevabi`, `TalepMesaji`, `TalepMedyasi { id; tur: 'foto' | 'video'; yol: string }`, `TalepSatiri`, `TalepDetayi`, `Randevu`, `RandevuSatiri`, `RandevuAyarlari`, `CevapGirdisi { tur; tutar?; altTutar?; ustTutar?; not?; onerilenGun?; onerilenAralik? }` ve:
  ```ts
  export interface TalepRepo {
    // usta
    talepSayilari(): Promise<{ yeni: number; cevapBekleyen: number; okunmamis: number }>;
    talepleriListele(q: { limit: number; offset: number; durum?: TalepDurumu | 'acik'; arama?: string }): Promise<TalepSatiri[]>;
    talepDetayi(talepId: string): Promise<TalepDetayi | null>;
    talepOkundu(talepId: string): Promise<void>;
    talepCevapla(talepId: string, g: CevapGirdisi): Promise<void>;
    talepMesajYaz(talepId: string, metin: string): Promise<void>;
    talepKapat(talepId: string): Promise<void>;
    talepIptal(talepId: string): Promise<void>;
    talepAcDukkan(g: { musteriId: string; aracId: string | null; tur: 'ariza' | 'genel_soru'; aciklama: string }): Promise<string>;
    talepIsEmrineCevir(talepId: string, km?: number): Promise<string>; // iş emri id
    medyaAdresleri(yollar: string[]): Promise<Record<string, string>>; // imzalı, 1 saat
    medyaYukle(talepId: string, dosya: File): Promise<void>; // foto küçültülür; video ≤30 sn yoksa RepoError
    randevuSayilari(): Promise<{ bekleyenIstek: number; bugun: number }>;
    randevulariListele(baslangic: string, bitis: string): Promise<RandevuSatiri[]>;
    randevuDoluluk(baslangic: string, bitis: string): Promise<{ gun: string; aralik: Aralik; dolu: boolean }[]>;
    randevuOnayla(id: string): Promise<void>;
    randevuBaskaZamanOner(id: string, gun: string, aralik: Aralik): Promise<void>;
    randevuGelmedi(id: string): Promise<void>;
    randevuIptal(id: string): Promise<void>;
    randevudanIsEmriAc(id: string, km?: number): Promise<string>;
    randevuOlusturDukkan(g: { musteriId: string; aracId: string; gun: string; aralik: Aralik; talepId?: string; not?: string }): Promise<string>;
    randevuAyarlari(): Promise<RandevuAyarlari>;
    randevuAyarlariniGuncelle(a: RandevuAyarlari): Promise<void>;
    medyaKullanimi(): Promise<{ bayt: number; dosya: number }>;
  }
  ```
  Müşteri tarafı metotları (`talepOlustur`, `cevabiKabulEt`, `randevuIste`, `oneriyiKabulEt`) Plan 5'te ayrı `MusteriRepo`'ya girer; bu plan eklemez.
- `createTalepRepo(rpc: RpcIstemcisi, depolama: DepolamaIstemcisi, dukkanId: string): TalepRepo`. `DepolamaIstemcisi` = `{ yukle(yol: string, veri: Blob, tur: string): Promise<void>; sil(yol: string): Promise<void>; imzaliAdresler(yollar: string[], saniye: number): Promise<Record<string, string>> }` (supabase-js `storage.from('talep-medya')` sarmalayıcısı `src/data/supabase/talep.ts` içinde; testte sahte).
- `medyaYukle` sırası: yol üret → Storage'a yükle → `talep_medya_ekle`; RPC hata verirse yüklenen dosyayı `sil` (yetim dosya kalmaz) ve hatayı ilet.
- `repo.ts`: `export let talepRepo: TalepRepo | null = null; export function talepRepoyuAyarla(r: TalepRepo | null): void` — `oturum.ts` usta girişinde `hesapRepo` ile aynı yerde ayarlar, çıkışta `null`.
- `rpc.ts` yeni anahtarlar: `talep_durumu_uygun_degil` → "Bu talep için bu işlem artık yapılamaz.", `cevap_eskidi` → "Dükkân yeni bir cevap yazdı; lütfen onu inceleyin.", `aralik_dolu` → "Bu gün ve saat aralığı dolu.", `medya_siniri` → "En çok 4 fotoğraf ve 1 video eklenebilir.", `arac_sahibi_degisti` (mevcutsa dokunma).

- [ ] **Step 1:** `tests/talep.test.ts`: `cevapOzeti` üç tür için yukarıdaki metinler (450000 → "4.500 ₺ (KDV dahil)"); `cevapGirdisiniDogrula` dört hata metni; `gecerliCevap` en yeni olanı döner, boş dizide `null`; `gunSecenekleri` bir günün sabahı dolu öğlesi boşsa `{sabah:false, ogle:true}`.
- [ ] **Step 2:** `tests/talepRepo.test.ts` (PGlite, mevcut `hesapRepo.test.ts`'teki `pgliteRpc` ile; depolama sahte): usta adına talep → `talepleriListele({durum:'acik'})`'te görünür → `talepCevapla` net → `talepDetayi.cevaplar` 1 → `talepIsEmrineCevir` iş emri id döner; `medyaYukle` beşinci fotoğrafta `RepoError('En çok 4 fotoğraf ve 1 video eklenebilir.')` ve sahte depolamada `sil` çağrılmış; `randevuOlusturDukkan` dolu aralıkta `RepoError('Bu gün ve saat aralığı dolu.')`.
- [ ] **Step 3:** Çalıştır: `npx.cmd vitest run tests/talep.test.ts tests/talepRepo.test.ts` → FAIL.
- [ ] **Step 4:** Domain, sözleşme, Supabase uygulaması, `repo.ts` ve `oturum.ts` bağlantısını yaz.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test` → geçer.
- [ ] **Step 6: Commit** — `Talep: TalepRepo sözleşmesi, cevap kuralları ve Supabase uygulaması`

---

### Task 5: Talepler ekranı ve talep detayı

**Files:**
- Create: `src/panel/TaleplerSayfasi.tsx`, `src/panel/TalepDetaySayfasi.tsx`, `src/panel/TalepCevapFormu.tsx`, `src/panel/TalepMesajlari.tsx`, `src/panel/TelefonTalebiSheet.tsx`, `tests/talepEkran.test.tsx`
- Modify: `src/App.tsx` (`/talepler`, `/talep/:id`), `src/panel/panel.module.css`

**Interfaces:**
- Consumes: `talepRepo` (Task 4), `useSayfali` (Plan 3), `useQuery`, `BottomSheet`, `Plate`, `MoneyInput`, `parseMoney`, `cevapOzeti`, `gecerliCevap`, `gunSecenekleri`.
- `TaleplerSayfasi`: süzgeç (Açık · Yeni · Cevaplandı · Randevu alındı · Kapandı · İş emrine döndü · İptal), arama, satırlar (plaka görseli ya da "Genel soru", müşteri adı, açıklamanın ilk satırı, son mesaj, okunmamışsa mavi nokta, medya sayısı simgesi, durum etiketi — `yeni` amber), "Daha fazla göster", üstte "Telefonla gelen talep" düğmesi → `TelefonTalebiSheet` (müşteri ara/seç — mevcut `musteri_ozetleri` araması, aracını seç ya da "Genel soru", açıklama).
- `TalepDetaySayfasi` (açılınca `talepOkundu`): üstte talep kartı (araç, müşteri adı + "Ara" / "WhatsApp" bağlantıları, açıklama, tarih, kaynak "Telefonla kaydedildi" ise etiket); medya ızgarası (imzalı adreslerle küçük resimler, dokununca tam ekran; video `<video controls>`); cevaplar (en sonuncusu "Geçerli cevap", kabul edildiyse yeşil "Müşteri kabul etti — {tarih}" ve `kabul_metni`); `TalepCevapFormu` (üç sekme: Net fiyat · Yaklaşık fiyat · Yalnız randevu; not; isteğe bağlı önerilen gün — `randevuDoluluk`'tan 14 günlük `gunSecenekleri`, dolu aralık seçilemez); mesajlaşma (`TalepMesajlari`: baloncuklar, dükkân sağda mavi, müşteri solda; alt kutu + "Gönder"; Enter gönderir, Shift+Enter satır); eylemler: "İş emrine çevir" (arıza talebinde; km sorar; sonra `/is-emri/:id`), "Randevu ver" (Task 6'daki `RandevuFormu`, talep bağlı), "Kapat", "İptal et" (onay penceresi). İş emrine dönmüş talepte formlar gizlenir, "İş emrini aç" bağlantısı görünür.
- Durum kuralları ekranda hesaplanmaz: hangi düğmenin görüneceği `src/domain/talep.ts`'e `function talepEylemleri(t: { tur; durum }): { cevapla: boolean; isEmrineCevir: boolean; kapat: boolean; iptal: boolean }` olarak eklenir ve test edilir (`is_emrine_dondu` ve `iptal`'de hepsi `false`; `genel_soru`'da `isEmrineCevir` `false`; `kapat` yalnız `cevaplandi|randevu_alindi`).

- [ ] **Step 1:** `tests/talep.test.ts`'e `talepEylemleri` testleri; `tests/talepEkran.test.tsx` (`@testing-library/react`, sahte `talepRepo`): yaklaşık sekmesinde alt 6000 üst 4000 girilince "Alt fiyat üst fiyattan küçük olmalı." görünür ve `talepCevapla` çağrılmaz; mesaj kutusu boşken "Gönder" pasif; iş emrine dönmüş talepte "Cevap yaz" ve "İş emrine çevir" yok.
- [ ] **Step 2:** Çalıştır → FAIL. Ekranları ve `talepEylemleri`'ni yaz.
- [ ] **Step 3:** Çalıştır: `npm run typecheck && npm test` → geçer.
- [ ] **Step 4:** Tarayıcıda (canlı ya da yerel Supabase, gerçek kişisel veri olmadan) 1280 px ve 400 px'te; açık ve koyu modda talep listesi + detay ekran görüntüsü.
- [ ] **Step 5: Commit** — `Talep: talepler listesi, detay, üç tür cevap, mesajlaşma, medya ve iş emrine çevirme`

---

### Task 6: Randevular ekranı ve randevu ayarları

**Files:**
- Create: `src/panel/RandevularSayfasi.tsx`, `src/panel/RandevuFormu.tsx`, `src/panel/RandevuAyarlariSayfasi.tsx`, `tests/randevu.test.ts`
- Modify: `src/domain/talep.ts`, `src/App.tsx` (`/randevular`, `/ayarlar/randevu`), `src/screens/settings/SettingsScreen.tsx` (sahipte "Randevu ayarları" bağlantısı ve "Fotoğraf/video alanı: {MB} / 1024 MB" satırı — `medyaKullanimi`; %80'i geçince amber)

**Interfaces:**
- Consumes: `talepRepo` (Task 4), `gunSecenekleri`, `useYetki`.
- `src/domain/talep.ts`'e: `function haftaAraligi(gun: string): { baslangic: string; bitis: string }` (Pazartesi–Pazar, yerel gün anahtarı — `src/lib/date.ts` `addDays`); `function randevulariGrupla<T extends { randevu: { gun: string; aralik: Aralik } }>(r: T[]): { gun: string; sabah: T[]; ogle: T[] }[]`; `function randevuEylemleri(d: RandevuDurumu, gunGecti: boolean): { onayla: boolean; oner: boolean; geldi: boolean; gelmedi: boolean; iptal: boolean }` (`istendi`: onayla+öner+iptal; `onaylandi`: geldi+gelmedi+öner+iptal, `gunGecti` değilse `gelmedi` yok; `baska_zaman_onerildi`: iptal; diğerleri hiçbiri).
- `RandevularSayfasi`: üstte "Bekleyen istekler ({n})" listesi (onayla / başka zaman öner — `RandevuFormu` öneri modunda), altta Gün · Hafta görünümü (‹ › ile kaydırma), her gün sabah/öğle sütunu; kartta plaka, müşteri, talep açıklaması, durum; `kapasiteAsildi` amber "Kapasite aşıldı", `gunKapali` kırmızı "Bu gün kapalı"; "Geldi" → km sor → `randevudanIsEmriAc` → `/is-emri/:id`; "Yeni randevu" → `RandevuFormu` (müşteri + araç seç, gün/aralık `gunSecenekleri` ile, not).
- `RandevuAyarlariSayfasi` (yalnız sahip; değilse "Bu ayarı dükkân sahibi değiştirir."): sabah/öğle kapasite (sayı, 0–50), kapalı haftanın günleri (7 düğme), kapalı tarihler (ekle/çıkar), "Kaydet".

- [ ] **Step 1:** `tests/randevu.test.ts`: `haftaAraligi('2026-12-03')` (Perşembe) → `{ '2026-11-30', '2026-12-06' }`; `randevulariGrupla` sabahları öğleden önce, günleri artan sırayla verir; `randevuEylemleri('onaylandi', false).gelmedi === false`, `('onaylandi', true).gelmedi === true`, `('geldi', true)` hepsi `false`.
- [ ] **Step 2:** Çalıştır → FAIL. Domain fonksiyonlarını ve ekranları yaz.
- [ ] **Step 3:** Çalıştır: `npm run typecheck && npm test` → geçer. Tarayıcıda gün ve hafta görünümü, açık/koyu, 1280 ve 400 px.
- [ ] **Step 4: Commit** — `Randevu: günlük/haftalık randevu ekranı, istek onayı ve öneri, geldi → iş emri, kapasite ayarları`

---

### Task 7: Menü, mobil sekmeler, Bugün ve zaman çizelgesi

**Files:**
- Modify: `src/giris/yetki.ts` (menü), `src/panel/PanelKabugu.tsx` (rozetler), `src/App.tsx` (rozet sorguları), `src/ui/Layout.tsx` + `src/screens/workOrders/WorkOrdersScreen.tsx` (mobil alt sekmeler), `src/domain/bugun.ts`, `src/panel/BugunSayfasi.tsx`, `src/domain/zamanCizelgesi.ts`, `supabase/panel.sql` (`musteri_detay` talep/randevu döner), `src/data/supabase/aracMusteri.ts`, `tests/yetki.test.ts`, `tests/bugun.test.ts`, `tests/zamanCizelgesi.test.ts`, `supabase/test/talep.test.mjs`

**Interfaces:**
- `panelMenusu(y)`: Bugün'den sonra **Talepler** `/talepler` (`esles: ['/talepler','/talep']`) ve **Randevular** `/randevular`; ikisi de `y.demo` iken yok. Rozetler: Talepler = `yeni + okunmamis` (`talepSayilari`), Randevular = `bekleyenIstek`, İş emirleri = mevcut onay bekleyen. Sayaç sorguları tek `useQuery` ile, canlılık değişiminde tazelenir (liste değil sayaç).
- Mobil (dar ekran, bulut oturumu): "İş Emirleri" sekmesinin üstüne Dükkan'daki gibi alt sekmeler: **İş emirleri · Talepler · Randevular** (rozetli); demo modunda alt sekme çubuğu çizilmez. Alt sekme rozeti toplamı ana sekme rozetinde.
- `BugunOzeti`'ne (domain): `yeniTalepler: number`, `okunmamisTalepler: number`, `bugununRandevulari: BugunRandevusu[]`, `bekleyenRandevuIstekleri: number`; `type BugunRandevusu = { id: string; gun: string; aralik: 'sabah' | 'ogle'; plaka: string; musteriAdi: string }` (ekran `RandevuSatiri`'ni buna çevirir); `bugunOzeti(acik, simdi, ek?: { talep?: { yeni: number; okunmamis: number }; randevu?: { bekleyenIstek: number; liste: BugunRandevusu[] } })` — `ek` yoksa yeni alanlar 0 / boş (demo). `BugunSayfasi` üstte "Yeni talepler" ve "Bugünün randevuları" kartları (amber/mavi), tıklayınca ilgili sayfa.
- `ZamanHam`'a `requests: { id; createdAt; tur; aciklama; durum; kaynak }[]`, `requestAnswers: { requestId; createdAt; tur; ozet: string; acceptedAt: string | null }[]`, `appointments: { id; createdAt; gun; aralik; durum }[]`; `TURLER`'e `'talep'`, `'talep_cevabi'`, `'cevap_kabul'`, `'randevu'` eklenir (`mesaj`'dan önce). Başlıklar: "Talep açıldı" (+ "telefonla" kaynakta), "Dükkân cevap verdi — {cevapOzeti}", "Müşteri fiyatı kabul etti", "Randevu: {gün} {aralık} — {durum etiketi}". `musteri_detay` bu üç diziyi döner (mesaj metinleri dönmez; yalnız sayılar zaman çizelgesine girmez).

- [ ] **Step 1:** `tests/yetki.test.ts`: sahip (demo değil) menüsünde Talepler 2., Randevular 3. sırada; demo menüsünde ikisi yok. `tests/bugun.test.ts`: `ek` yokken `yeniTalepler === 0`; bugünün ve yarının randevusu verilince `bugununRandevulari` yalnız bugünü içerir. `tests/zamanCizelgesi.test.ts`: talep + net cevap + kabul + randevu ham verisi → dört yeni olay doğru başlıklarla, aynı anda olanlarda `talep` önce. `talep.test.mjs`: `musteri_detay` talep/randevu dizilerini döner, B üyesi çağıramaz, dönen JSON'da `metin` anahtarı geçmez.
- [ ] **Step 2:** Çalıştır → FAIL. Yaz.
- [ ] **Step 3:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 4:** Tarayıcıda: panel menüsü rozetleri (yeni talep açılınca sayfa yenilenmeden artar), mobilde alt sekmeler, Bugün kartları; demo modunda (`usta-defteri-demo`, port 5174) Talepler/Randevular hiçbir yerde görünmez.
- [ ] **Step 5:** `PROJE_NOTLARI.md` → Kararlar: "Usta telefonla gelen talep ve randevuyu kendisi kaydeder (`kaynak='dukkan'`)"; "Talepte geçerli cevap en son cevaptır; eski cevap kabul edilemez"; "Talep/randevu yalnız bulutta (`TalepRepo`), demoda gizli". Sıradaki iş → canlıya alma: `talep.sql` ve `medya.sql`'i SQL Editor'de sırayla çalıştır (KURULUM.md).
- [ ] **Step 6: Commit** — `Talep ve randevu: menü ve rozetler, mobil alt sekmeler, Bugün kartları, müşteri zaman çizelgesi`
