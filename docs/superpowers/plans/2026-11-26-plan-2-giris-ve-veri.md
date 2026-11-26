# Plan 2 — Giriş ve Supabase veri katmanı — Uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mevcut ekranlar Supabase'deki canlı veriyle çalışır; usta e-posta + şifreyle, müşteri telefon + davet koduyla (Edge Function) girer; arayüz Manrope yazı tipine geçer.

**Architecture:** `createSupabaseRepo` mevcut `Repo` sözleşmesini (`src/data/types.ts`) uygular ve veritabanına **yalnız RPC** (SQL fonksiyonu) ile konuşur. Her yazma tek bir SQL fonksiyonudur, yani tek işlemdir (atomik). Okumalar ekranın ihtiyacı olan ham kayıtları tek çağrıda döner; toplam, bakiye, kâr, fiş gibi hesaplar Dexie repo'da olduğu gibi `src/domain` fonksiyonlarıyla TypeScript'te yapılır. Yalnız liste ekranlarındaki toplamlar (bakiye, stok miktarı, alacak) SQL'de toplanır, tam liste indirilmez. Repo bir `RpcIstemcisi` portuna bağlıdır: canlıda supabase-js, testte PGlite. Böylece Dexie repo'nun mevcut testleri, aynı sözleşme olarak Supabase repo'ya da koşar.

**Tech Stack:** React 19, Vite, TypeScript, `@supabase/supabase-js` 2.x, Supabase Postgres + RLS + Realtime + Edge Functions (Deno), PGlite 0.5.16 (testler), Vitest, `@fontsource-variable/manrope`.

**Spec:** `docs/superpowers/specs/2026-11-26-usta-defteri-v1-tasarim.md` (§5, §8.1, §9). Yol haritası: `docs/superpowers/plans/2026-11-26-yol-haritasi.md` (Plan 2 satırı). Plan 1 kararları: commit `5f56bf8`.

## Global Constraints

- Yeni kod **Türkçe** isimli (SQL fonksiyonları, yeni dosya/fonksiyon/değişken). Dokunulan eski İngilizce dosyada o dosyanın düzeni korunur. `Repo` arayüzünün metot adları değişmez.
- Para her yerde **kuruş** (`bigint` / tam sayı). Toplam ve bakiye saklanmaz.
- Bileşen Supabase'e doğrudan dokunmaz; yalnız `repo` ve `src/giris/` üzerinden.
- `anon` hiçbir tabloya erişemez. Yeni fonksiyonlar `izinler.sql`'de ayrıca kısıtlanır: yalnız sunucuya ait olanlar `authenticated`'dan geri alınır.
- `service_role` anahtarı yalnız Edge Function ortamında (Supabase'in kendi ortam değişkeni). Koda, `.env*`'e, git'e girmez.
- İstemcide yalnız proje URL'i ve **publishable (anon) anahtar** bulunur: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. Değerleri kullanıcı `.env.local`'e yazar; ajan `.env*` okumaz.
- Canlı veritabanı değişikliği: SQL dosyası → kullanıcı SQL Editor'de çalıştırır. Dosyalar tekrar çalıştırılabilir (`create or replace`, `if not exists`).
- SQL çalıştırma sırası: `sema.sql → guvenlik.sql → islemler.sql → uygulama.sql → giris.sql → izinler.sql` (`supabase/test/ortam.mjs` `SQL_DOSYALARI` ve `KURULUM.md` aynı sırada).
- Gün sınırı **Europe/Istanbul** (`bugun_istanbul()` mevcut). Kasa günü, gün sonu ve tarih filtreleri buna göre.
- Veri trafiği: Realtime abonelikleri **dükkân filtreli** (`dukkan_id=eq.<id>`). Emniyet tazelemesi bağlıyken 5 dk, kopukken 30 sn, sekme arka plandayken durur.
- Davet kodu denemesi: **telefon başına 15 dakikada en çok 5 deneme**; aşınca `cok_deneme` (HTTP 429).
- Mevcut 132 uygulama testi ve 229 SQL testi geçmeye devam eder. Her görev sonunda `npm run typecheck`, `npm test`, `npm --prefix supabase/test test`.
- Yeni bağımlılık yalnız: `@supabase/supabase-js` (canlı veri), `@fontsource-variable/manrope` (yazı tipi dosyası uygulamayla gelir; Google'a istek gitmez, çevrimdışı/PWA'da çalışır).
- Commit: kullanıcı istemeden yapılmaz. Görev sonlarındaki "Commit" adımı, kullanıcı commit'e onay verdiyse uygulanır; yoksa atlanır ve deftere yazılır.

## Review Focus

1. **Kasa yetkisi olmayan çalışan** iş emri detayı ve araç sayfasını açınca maliyet tabloları RLS'le gizli kalır. Ekran çökmemeli: alış fiyatı boş gelir, kâr "bilinmiyor" olur. Kasa sayfası açıkça "Kasa yetkiniz yok." der. → Task 3 ve Task 6 testleri.
2. **İstanbul gece yarısı:** 23:30'da (UTC 20:30) alınan tahsilat aynı günün kasasında, 00:30'da (UTC önceki gün 21:30) alınan ertesi günde görünmeli. → Task 6 testi.
3. **Pasif abonelik ve süresi dolan oturum:** SQL hatası (`abonelik_pasif`, JWT süresi dolmuş, ağ yok) kullanıcıya Türkçe ve anlaşılır gelmeli, ham İngilizce hata görünmemeli. → Task 1 hata eşleme testi.
4. **Davet kodu kaba kuvvet ve hesap kurtarma:** 6. deneme engellenmeli. Aynı telefon yeni davetle tekrar gelirse yeni hesap açılmamalı; mevcut hesabın şifresi yenilenmeli, eski oturumlar kapanmalı. → Task 9 testleri.
5. **Teslimde bekleyen teklif ve ödeme fazlası:** Bekleyen teklif varken teslim reddedilmeli. Teslimdeki tahsilat borçtan büyük olabilir (müşteri eski borcunu da öder), ama sıfır ya da eksi olamaz. Teslim, borç ve tahsilatın hepsi yazılmalı ya da hiçbiri yazılmamalı. → Task 3 testleri.

---

## Dosya yapısı

| Dosya | Sorumluluk |
|---|---|
| `supabase/uygulama.sql` (yeni) | `Repo` sözleşmesinin SQL fonksiyonları: okuma görünümleri + atomik yazmalar. JSON anahtarları TypeScript tipleriyle aynı (camelCase). |
| `supabase/giris.sql` (yeni) | Giriş: `uyeliklerim`, `musteri_kayitlarim`, davet deneme sınırı, `davet_kontrol`, oturum kapatma. |
| `supabase/izinler.sql` | Yeni sunucu-içi fonksiyonların geri alınması; `takip_teklif_karari` anon'a açılır. |
| `supabase/test/*.test.mjs` | SQL/RLS testleri (yeni: `uygulama.test.mjs`, `giris.test.mjs`). |
| `supabase/functions/davet-kullan/mantik.ts` (yeni) | Davet kullanma akışı, saf fonksiyon, bağımlılıklar dışarıdan verilir (Vitest ile test edilir). |
| `supabase/functions/davet-kullan/index.ts` (yeni) | Deno giriş noktası: `mantik.ts`'e gerçek Supabase admin istemcisini bağlar. |
| `src/data/supabase/rpc.ts` (yeni) | `RpcIstemcisi` portu, supabase-js uyarlayıcısı, SQL hata anahtarı → Türkçe `RepoError`. |
| `src/data/supabase/supabaseRepo.ts` (yeni) | `createSupabaseRepo(rpc, dukkanId, canlilik?)` — `Repo`'yu bölümleri birleştirerek kurar. |
| `src/data/supabase/{aracMusteri,isEmri,kalemTeklif,cariMesaj,stokKasa}.ts` (yeni) | Repo bölümleri (Dexie'deki dosya bölünmesinin karşılığı). |
| `src/data/supabase/canlilik.ts` (yeni) | Realtime aboneliği + emniyet tazelemesi zamanlayıcısı. |
| `src/data/ortak/dogrulama.ts` (yeni) | Dexie'deki kalem/tutar doğrulamaları buraya taşınır; iki repo da kullanır. |
| `src/data/repo.ts` | Canlı bağlama: `repo` değiştirilebilir canlı bağ (`export let repo`) + `repoyuAyarla(r)`. Ortam değişkeni yoksa Dexie (demo). |
| `src/giris/{istemci,oturum,GirisEkrani,MusteriGirisi,DukkanSec,MusteriBekleme}.ts(x)` (yeni) | Supabase istemcisi, oturum durumu, usta/müşteri giriş ekranları, dükkân seçimi, müşteri geçici ana ekranı. |
| `tests/sozlesme/*.ts` (yeni) | Dexie repo testlerinden çıkarılan ortak sözleşme: `xSozlesmesi(fabrika)` fonksiyonları. |
| `tests/destek/pgliteRepo.ts` (yeni) | PGlite ortamı + `pgliteRpc` + `yeniDukkanRepo()` fabrikası. |
| `tests/supabaseRepo.test.ts` (yeni) | Sözleşmeyi Supabase repo'ya koşar. |

`src/data/types.ts` sözleşmesine tek ekleme yapılır: `deliverWorkOrder` (Task 3).

---

### Task 1: RPC portu, test düzeni ve ortak sözleşme

**Files:**
- Create: `src/data/supabase/rpc.ts`, `tests/destek/pgliteRepo.ts`, `tests/sozlesme/{aracMusteri,isEmri,kalemTeklif,cariMesaj,stokKasa,takip}.ts`, `tests/supabaseRepo.test.ts`, `tests/rpc.test.ts`, `supabase/uygulama.sql`, `supabase/giris.sql` (ikisi de başlık yorumuyla boş başlar)
- Modify: `tests/repo.test.ts`, `tests/stage2-repo.test.ts`, `tests/stage3.test.ts` (gövdeler sözleşme dosyalarına taşınır), `supabase/test/ortam.mjs` (`SQL_DOSYALARI` sırası), `supabase/KURULUM.md`, `package.json` (`@supabase/supabase-js`)

**Interfaces:**
- Produces:
  - `interface RpcIstemcisi { cagir<T>(fonksiyon: string, argumanlar?: Record<string, unknown>): Promise<T> }`
  - `function supabaseRpc(client: SupabaseClient): RpcIstemcisi`
  - `function sqlHatasiniCevir(mesaj: string): RepoError` — bilinen anahtarlar: `yetki_yok` → "Bu işlem için yetkiniz yok.", `abonelik_pasif` → "Aboneliğiniz pasif. Kayıtları görebilirsiniz ama değiştiremezsiniz.", `is_emri_kilitli` → "Teslim edilmiş iş emri değiştirilemez.", `kasa_yetkisi_yok` → "Kasa yetkiniz yok.", JWT süresi dolmuş (`JWT expired`) → "Oturumunuzun süresi doldu. Yeniden giriş yapın.", ağ hatası (`Failed to fetch`/`NetworkError`) → "Bağlantı yok. İnternet gelince tekrar deneyin.". Bilinmeyen anahtar → "Beklenmeyen bir hata oluştu." (ham mesaj `console.error`'a, kullanıcıya değil). Sonraki görevler kendi anahtarlarını bu tabloya ekler; metinler Dexie repo'daki `RepoError` metinleriyle aynı olur.
  - `tests/destek/pgliteRepo.ts`: `ortamKur(): Promise<Ortam>` (dosya başına bir kez, `supabase/test/ortam.mjs` `kur()`), `pgliteRpc(o: Ortam, kullaniciId: string): RpcIstemcisi` (`o.olarak` ile `select fn(...)`; `{hata}` dönerse `sqlHatasiniCevir` ile fırlatır), `yeniDukkanRepo(o, secenek?: { kasaGorur?: boolean; rol?: 'sahip' | 'calisan' }): Promise<{ repo: Repo; dukkanId: string; kullaniciId: string }>` (her çağrıda yeni auth kullanıcısı + dükkân + üyelik).
  - Sözleşme dosyaları: `export function aracMusteriSozlesmesi(yeni: () => Promise<Repo>): void` (diğerleri aynı biçimde: `isEmriSozlesmesi`, `kalemTeklifSozlesmesi`, `cariMesajSozlesmesi`, `stokKasaSozlesmesi`, `takipSozlesmesi`).

- [ ] **Step 1:** `npm install @supabase/supabase-js` (2.x). Neden: canlı veri ve giriş için resmi istemci.
- [ ] **Step 2:** `tests/repo.test.ts`, `tests/stage2-repo.test.ts`, `tests/stage3.test.ts` içindeki `describe` bloklarını konu başına sözleşme dosyalarına taşı. Dexie test dosyaları yalnız fabrika verir: `aracMusteriSozlesmesi(async () => createDexieRepo(\`test-${++n}\`))`. Dexie'ye özgü testler (ilk açılışta `ensureShop`, `loadSeed`, `resetAll`, şema geçişi) Dexie dosyasında kalır. Test sayısı değişmez.
- [ ] **Step 3:** Çalıştır: `npm test` → 132/132 geçer (yalnız yer değiştirdi).
- [ ] **Step 4:** `tests/rpc.test.ts` yaz: her bilinen anahtar için `sqlHatasiniCevir('ERROR: abonelik_pasif')` gibi bir çağrının beklenen Türkçe metni verdiğini; bilinmeyen anahtarın "Beklenmeyen bir hata oluştu." verdiğini ve ham mesajın sonuçta geçmediğini doğrula.
- [ ] **Step 5:** Çalıştır: `npx.cmd vitest run tests/rpc.test.ts` → FAIL (`rpc.ts` yok).
- [ ] **Step 6:** `src/data/supabase/rpc.ts`'i yaz. `supabaseRpc`, `client.rpc(fonksiyon, argumanlar)` çağırır; `error` varsa `sqlHatasiniCevir(error.message)` fırlatır. Anahtar, mesajın içinde kelime olarak aranır (Postgres `raise exception 'x'` → mesaj `x`).
- [ ] **Step 7:** `supabase/uygulama.sql` ve `supabase/giris.sql`'i başlık yorumuyla oluştur. `ortam.mjs` `SQL_DOSYALARI` ve `KURULUM.md` sırasını Global Constraints'teki sıraya getir. `tests/destek/pgliteRepo.ts`'i yaz. `tests/supabaseRepo.test.ts` şimdilik yalnız `yeniDukkanRepo` ile ortam kurulduğunu doğrulayan bir test içerir; sözleşmeler sonraki görevlerde buraya eklenir.
- [ ] **Step 8:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → hepsi geçer.
- [ ] **Step 9: Commit** — `Veri: Supabase RPC portu, PGlite test düzeni ve ortak repo sözleşmesi`

---

### Task 2: Dükkân, araç ve müşteri

**Files:**
- Modify: `supabase/uygulama.sql`, `src/data/supabase/rpc.ts` (hata anahtarları)
- Create: `src/data/supabase/aracMusteri.ts`, `src/data/supabase/supabaseRepo.ts`, `supabase/test/uygulama.test.mjs`
- Test: `tests/supabaseRepo.test.ts` (`aracMusteriSozlesmesi` eklenir)

**Interfaces:**
- Consumes: `RpcIstemcisi`, `sqlHatasiniCevir` (Task 1)
- Produces (SQL, hepsi `security definer`, ilk satırda `dukkan_uyesi_mi` kontrolü, `jsonb` döner):
  - Yardımcılar: `iso(timestamptz) returns text` (`YYYY-MM-DDTHH24:MI:SS.MSZ`, UTC); `j_dukkan(dukkanlar)`, `j_musteri(musteriler)`, `j_arac(araclar)` (`ownerHistory` `arac_sahiplikleri`nden). TypeScript'te `?` ile işaretli alanlar `null` ise anahtar hiç yazılmaz (`jsonb_strip_nulls` yalnız bu alanlara); `X | null` alanlar `null` olarak kalır.
  - `dukkan_getir(p_dukkan uuid)` → `Shop` (`nextWorkOrderNo` = `is_emri_sayaci + 1`; yıl değiştiyse 1)
  - `dukkan_guncelle(p_dukkan uuid, p_bilgi jsonb)` → void (yalnız `ShopPatch` alanları)
  - `araclari_listele(p_dukkan uuid, p_arama text)` → `VehicleSummary[]` (bakiye SQL'de toplanır: borç − ödeme)
  - `arac_plakayla(p_dukkan uuid, p_plaka text)` → `Vehicle | null`
  - `arac_detay(p_arac uuid)` → `{ vehicle, owner, ownerHistory: {customer, from, to}[], workOrders: {workOrder, vehicle, customer, items, hasPendingQuote}[], ownerBalance }`. `items` ham kalemlerdir; `totals` TypeScript'te `approvedTotals` ile hesaplanır.
  - `arac_olustur(p_dukkan uuid, p_bilgi jsonb)` → `Vehicle` (`owner.create` ise müşteri de aynı işlemde açılır; açık sahiplik dönemi yazılır)
  - `arac_guncelle(p_arac uuid, p_bilgi jsonb)`, `sahip_degistir(p_arac uuid, p_sahip jsonb)`, `musterileri_listele(p_dukkan uuid)` → `Customer[]`, `musteri_guncelle(p_musteri uuid, p_bilgi jsonb)`
  - Alan eşlemesi: `Customer.whatsappConsent` ↔ `musteriler.telefon_whatsapp`; `Shop.taxOffice/taxNo` ↔ `vergi_dairesi/vergi_no`.
- Produces (TS): `function createSupabaseRepo(rpc: RpcIstemcisi, dukkanId: string, canlilik?: Canlilik): Repo`. Bu görevde araç/müşteri/dükkân metotları gerçek; diğerleri `RepoError('Henüz hazır değil.')` fırlatır ve sonraki görevlerde dolar. `subscribe` yerel dinleyici kümesidir; her başarılı yazma RPC'sinden sonra `notify()` çağrılır (Dexie `write` ile aynı).
- Plaka ve telefon normalleştirme TypeScript'te yapılır (`src/lib/plate`, `src/lib/phone`), Dexie'deki gibi. SQL `check` kısıtları ikinci kapıdır.

- [ ] **Step 1:** `supabase/test/uygulama.test.mjs`'e RLS testleri yaz: A dükkânı üyesi `araclari_listele(B)`, `arac_detay(B aracı)`, `musteri_guncelle(B müşterisi)` çağıramaz (`yetki_yok`); müşteri hesabı bu fonksiyonları çağıramaz; aynı plaka ikinci kez `arac_olustur` → hata; `arac_olustur` müşteri + sahiplik dönemini birlikte yazar.
- [ ] **Step 2:** Çalıştır: `npm --prefix supabase/test test` → yeni testler FAIL.
- [ ] **Step 3:** SQL fonksiyonlarını yaz.
- [ ] **Step 4:** `tests/supabaseRepo.test.ts`'e `aracMusteriSozlesmesi(async () => (await yeniDukkanRepo(o)).repo)` ekle. Çalıştır → FAIL.
- [ ] **Step 5:** `aracMusteri.ts` ve `supabaseRepo.ts`'i yaz. Dexie'deki hata metinleri `sqlHatasiniCevir` tablosuna eklenir (ör. aynı plaka → Dexie'deki metnin aynısı).
- [ ] **Step 6:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → hepsi geçer.
- [ ] **Step 7: Commit** — `Veri: Supabase repo — dükkân, araç ve müşteri`

---

### Task 3: İş emri ve atomik teslim

**Files:**
- Modify: `supabase/uygulama.sql`, `src/data/types.ts` (`deliverWorkOrder`), `src/data/dexie/workOrderRepo.ts` (`deliverWorkOrder`), `src/screens/workOrders/WorkOrderDetailScreen.tsx` (teslim onayı ödeme alanıyla), `src/data/supabase/supabaseRepo.ts`
- Create: `src/data/supabase/isEmri.ts`
- Test: `tests/sozlesme/isEmri.ts` (yeni teslim testleri iki repoya da koşar), `supabase/test/uygulama.test.mjs`

**Interfaces:**
- Consumes: Task 2 yardımcıları (`iso`, `j_*`), `sonraki_is_emri_no` (Plan 1, yalnız fonksiyon içinden çağrılır)
- Produces (sözleşme): `deliverWorkOrder(workOrderId: ID, payment?: { amount: Kurus; method: PaymentMethod }): Promise<void>` — teslim durumu + durum geçmişi + onaylı kalem toplamı kadar borç (toplam 0 ise borç yok) + varsa tahsilat ve kasa girişi **tek işlemde**. `setWorkOrderStatus(id, 'teslim')` bunu ödemesiz çağırır.
- Produces (SQL):
  - `j_is_emri(is_emirleri)` → `WorkOrder`
  - `is_emri_ac(p_arac uuid, p_sikayet text, p_km int)` → `WorkOrder` (numara `sonraki_is_emri_no` ile sunucuda; `musteri_id` = aracın o anki açık sahiplik dönemi; `kabul` durum geçmişi yazılır; `km` aracın km'sini büyütür)
  - `acik_is_emirleri(p_dukkan uuid)` → `{workOrder, vehicle, customer, items, hasPendingQuote}[]` (teslim edilmemişler)
  - `is_emri_detay(p_is_emri uuid)` → `{shop, workOrder, vehicle, customer, items, quotes, ledger, approvals, trackingToken, stockNames, supplierNames, movements, customerBalance}`. `items[].purchasePrice/supplierId` `kalem_maliyetleri`nden gelir; kasa yetkisi yoksa bu alanlar ve `movements` boş kalır (hata yok).
  - `is_emri_durum(p_is_emri uuid, p_durum text)` → void (`teslim` burada reddedilir: `teslim_icin_teslim_et`; geçiş kuralları Dexie `setWorkOrderStatus` ile aynı)
  - `sikayet_guncelle(p_is_emri uuid, p_sikayet text)`
  - `is_emri_teslim_et(p_is_emri uuid, p_tutar bigint default null, p_yontem text default null)` → void. Bekleyen teklif varsa `bekleyen_teklif_var`. Zaten teslimse `is_emri_kilitli`. `p_tutar` verildiyse > 0 olmalı (`tutar_gecersiz`), `p_yontem` `nakit|kart|havale` olmalı. Tahsilat `tahsilat_kaydet` ile aynı biçimde (cari `odeme` + kasa `giris`/`tahsilat`) yazılır. Takip linkinin `son_kullanma`'sı teslim + 30 gün olur.
- TS: `isEmri.ts`, `WorkOrderDetail`'i Dexie'deki gibi domain fonksiyonlarıyla kurar (`approvedTotals`, `totals`, `customerBalance`, `workOrderProfit`). Maliyet bilgisi gelmeyen kalemde kâr hesabı Dexie'nin "alış fiyatı bilinmiyor" davranışını kullanır.

- [ ] **Step 1:** Sözleşmeye (`tests/sozlesme/isEmri.ts`) teslim testlerini ekle: `deliverWorkOrder` ödemesiz → borç = onaylı toplam, kasa girişi yok; `{ amount: 50000, method: 'nakit' }` ile → borç + ödeme + nakit kasa girişi, bakiye = toplam − 50000; bekleyen teklif varken → `RepoError('Önce bekleyen teklif için müşterinin cevabını işleyin.')` ve hiçbir kayıt yazılmaz; `amount: 0` → `RepoError` ve hiçbir kayıt yazılmaz; teslimden sonra `updateComplaint` → `'Teslim edilmiş iş emri değiştirilemez.'`.
- [ ] **Step 2:** Çalıştır: `npm test` → yeni testler iki repoda da FAIL.
- [ ] **Step 3:** `types.ts`'e `deliverWorkOrder`'ı ekle; Dexie'de mevcut teslim kodunu ve `addPayment`'ı tek `rw` işleminde birleştirerek uygula.
- [ ] **Step 4:** `uygulama.test.mjs`'e ekle: B üyesi A'nın iş emrini teslim edemez; kasa yetkisiz çalışanın `is_emri_detay` çağrısı başarılı ama `items[].purchasePrice` yok; iki ardışık `is_emri_ac` farklı numara verir; üye `is_emirleri`'ne doğrudan `insert` yapamaz (numara yalnız sunucuda üretilsin diye `before insert` tetikleyicisi: `current_user = 'authenticated'` ise `dogrudan_is_emri_yok`; `is_emri_ac` ve `randevudan_is_emri_ac` `security definer` olduğu için etkilenmez). Plan 1 testlerinden doğrudan ekleme yapan varsa `o.q` (yönetici) ile ekleyecek şekilde düzeltilir.
- [ ] **Step 5:** SQL fonksiyonlarını ve tetikleyiciyi yaz; `isEmri.ts`'i yaz; `supabaseRepo.test.ts`'e `isEmriSozlesmesi` ekle.
- [ ] **Step 6:** `WorkOrderDetailScreen` teslim onayına "Şimdi alınan ödeme (isteğe bağlı)" tutar alanı + yöntem seçimi ekle (mevcut `PaymentSheet` alanları yeniden kullanılır); onay `repo.deliverWorkOrder` çağırır.
- [ ] **Step 7:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → hepsi geçer.
- [ ] **Step 8: Commit** — `İş emri: sunucuda numara ve tek işlemde teslim + borç + tahsilat`

---

### Task 4: Kalemler, teklif ve takip bağlantısı

**Files:**
- Create: `src/data/ortak/dogrulama.ts`, `src/data/supabase/kalemTeklif.ts`
- Modify: `src/data/dexie/workOrderRepo.ts` (doğrulamaları `dogrulama.ts`'ten alır), `supabase/uygulama.sql`, `supabase/izinler.sql`, `src/data/supabase/supabaseRepo.ts`
- Test: `tests/supabaseRepo.test.ts` (`kalemTeklifSozlesmesi`, `takipSozlesmesi`), `supabase/test/uygulama.test.mjs`

**Interfaces:**
- Produces (TS): `dogrulama.ts` → `kalemGirdisiniDogrula(i: NewItemInput | ItemPatch): void`, `tutariDogrula(tutar: number, ne?: string, sifirOlur?: boolean): void` (Dexie'deki `assertAmount` ve kalem doğrulamasının taşınmış hali, metinler aynı).
- Produces (SQL):
  - `kalem_ekle(p_bilgi jsonb)` → `WorkOrderItem`. Stoktansa stok hareketi (`is_emri`, −adet, birim maliyet = stok kartının alış fiyatı). Dışarıdansa `kalem_maliyetleri` + `purchasePayment` `kasa` ise kasa `cikis`/`parca_alis`, `borc` ise parçacı `borc` — hepsi aynı işlemde. Maliyet yazan dallar `kasa_gorebilir_mi` ister; yetkisiz çalışan dışarıdan alış fiyatlı kalem eklerse `kasa_yetkisi_yok`.
  - `kalem_guncelle(p_kalem uuid, p_bilgi jsonb)`, `kalem_sil(p_kalem uuid)` (stok farkı ters hareketle; bekleyen teklifteki kalem → `kalem_teklifte`)
  - `teklif_olustur(p_is_emri uuid, p_kalemler uuid[])` → `Quote` (kalemler `onayli=false`, iş emri `onay_bekliyor` + durum geçmişi)
  - `teklif_karari_usta(p_teklif uuid, p_karar text, p_kullanici_bilgisi text)` → void (onay metni `consentFor` ile aynı metin; SQL'de `tl_bicim` kullanılır; reddedilen stok kalemleri stoğa `iade`)
  - `takip_linki_iptal(p_is_emri uuid)`; bağlantı üretimi mevcut `takip_linki_olustur` (Plan 1)
  - `takip_teklif_karari(p_token text, p_teklif uuid, p_karar text, p_kullanici_bilgisi text)` → `ApprovalRecord` (anon'a açık; token geçerli ve teklif o iş emrinin bekleyen teklifi olmalı; `karar_yolu = 'musteri_link'`)
  - `takip_goruntule` (Plan 1) `PublicWorkOrderView`'ın ihtiyaç duyduğu alanları dönmüyorsa genişletilir (maliyet ve müşteri telefonu yine dönmez). TS tarafı `buildPublicView` / `buildTimeline` ile görünümü kurar.
- `getReceipt` için yeni SQL yok: `is_emri_detay` + `buildReceipt` (domain).

- [ ] **Step 1:** `dogrulama.ts`'e taşı; Dexie onu kullansın. Çalıştır: `npm test` → 132 + önceki görevlerin testleri geçer.
- [ ] **Step 2:** `uygulama.test.mjs`'e yaz: stoktan kalem ekle → stok miktarı düşer, `kalem_sil` → geri gelir; dışarıdan + `kasa` → kasa çıkışı; dışarıdan + `borc` → parçacı borcu; kasa yetkisiz çalışan dışarıdan alış fiyatlı kalem ekleyemez; teslim edilmiş iş emrine kalem eklenemez; anon `takip_teklif_karari` yanlış token → hata, doğru token → onay kaydı; başka iş emrinin teklifi o token'la onaylanamaz; anon `kalem_ekle` çağıramaz.
- [ ] **Step 3:** Çalıştır → FAIL. SQL'i yaz; `izinler.sql`'e `grant execute on function takip_teklif_karari(text, uuid, text, text) to anon;` ekle. Çalıştır → geçer.
- [ ] **Step 4:** `supabaseRepo.test.ts`'e `kalemTeklifSozlesmesi` ve `takipSozlesmesi` ekle. Çalıştır → FAIL. `kalemTeklif.ts`'i yaz. Çalıştır → geçer.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test`.
- [ ] **Step 6: Commit** — `Veri: Supabase repo — kalemler, teklif ve takip bağlantısı`

---

### Task 5: Cari, borçlular ve mesaj şablonları

**Files:**
- Create: `src/data/supabase/cariMesaj.ts`
- Modify: `supabase/uygulama.sql`, `src/data/supabase/supabaseRepo.ts`
- Test: `tests/supabaseRepo.test.ts` (`cariMesajSozlesmesi`), `supabase/test/uygulama.test.mjs`

**Interfaces:**
- Produces (SQL):
  - `addPayment` → mevcut `tahsilat_kaydet` (Plan 1); dönen kimlikle `cari_kaydi(p_cari uuid)` → `LedgerEntry`
  - `odeme_sil(p_cari uuid)` → void (yalnız `odeme` türü; bağlı kasa girişi FK `on delete cascade` ile gider; `kasa_gorebilir_mi` şart → `kasa_yetkisi_yok`)
  - `musteri_cari(p_musteri uuid)` → `LedgerEntry[]` (bakiye ve ortalama tahsil süresi TS'de `customerBalance` / `averageCollectionDays`)
  - `borclular(p_dukkan uuid)` → `{customer, balance, vehicles, ledger}[]` (yalnız bakiyesi > 0 olanlar; `ledger` yalnız bu müşterilerin)
  - `sablonlari_listele(p_dukkan uuid)`, `sablon_guncelle(p_dukkan uuid, p_anahtar text, p_bilgi jsonb)`, `mesaj_kaydet(p_bilgi jsonb)` → `MessageLog`
  - Dükkân açılınca 6 varsayılan şablon: `dukkan_ayari_ac` tetikleyicisinin yanına `varsayilan_sablonlari_ekle` (`after insert on dukkanlar`). Metinler `src/data/defaultTemplates.ts` ile birebir aynı.

- [ ] **Step 1:** `uygulama.test.mjs`'e yaz: yeni dükkânda 6 şablon ve anahtarları `defaultTemplates.ts`'tekilerle aynı (test dosyası TS'i okuyup anahtarları ayıklar); kasa yetkisiz çalışan `odeme_sil` yapamaz, sahip yapar ve kasa girişi de silinir; `borclular` B dükkânının müşterisini döndürmez.
- [ ] **Step 2:** Çalıştır → FAIL. SQL'i yaz → geçer.
- [ ] **Step 3:** `cariMesajSozlesmesi`'ni ekle → FAIL; `cariMesaj.ts`'i yaz → geçer.
- [ ] **Step 4:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test`.
- [ ] **Step 5: Commit** — `Veri: Supabase repo — cari, borçlular ve mesaj şablonları`

---

### Task 6: Stok, parçacı ve kasa

**Files:**
- Create: `src/data/supabase/stokKasa.ts`
- Modify: `supabase/uygulama.sql`, `src/data/supabase/supabaseRepo.ts`
- Test: `tests/supabaseRepo.test.ts` (`stokKasaSozlesmesi`), `supabase/test/uygulama.test.mjs`

**Interfaces:**
- Produces (SQL; maliyet ve kasa içerenler `kasa_gorebilir_mi` ister, yoksa `kasa_yetkisi_yok`):
  - `stok_listele(p_dukkan uuid, p_arama text)` → `{item, qty}[]` (miktar `stok_miktarlari`'ndan; `level` TS'de `stockLevel`). Kasa yetkisiz üye listeyi görür, `item.purchasePrice` 0 gelir.
  - `stok_detay(p_stok uuid)` → `{item, qty, movements: StockMovementView[]}`
  - `stok_karti_kaydet(p_dukkan uuid, p_bilgi jsonb, p_id uuid default null)` → `StockItem` (alış fiyatı `stok_maliyetleri`'ne)
  - `stok_alisi(p_bilgi jsonb)` → `StockMovement` (giriş + `kasa` ise kasa çıkışı / `borc` ise parçacı borcu; kartın alış fiyatı güncellenir)
  - `stok_sayim(p_stok uuid, p_sayilan numeric, p_not text)`
  - `parcacilari_listele(p_dukkan uuid)` → `{supplier, balance}[]`; `parcaci_detay(p_parcaci uuid)` → `{supplier, balance, entries}` (etiket metni TS'de, Dexie ile aynı); `parcaci_kaydet(p_dukkan uuid, p_bilgi jsonb, p_id uuid default null)`; `parcaci_odeme(p_parcaci uuid, p_tutar bigint, p_yontem text, p_tarih timestamptz default now())`
  - `kasa_gunu(p_dukkan uuid, p_gun date)` → `{entries: {entry, workOrderNo, deletable}[], dayClose, closes, receivables, supplierDebt, criticalStock}` (gün `p_gun`'ün İstanbul saatine göre 00:00–24:00 aralığı; `summary` ve `expectedCash` TS'de `summarizeDay` / `expectedCash`)
  - `gider_ekle(p_dukkan uuid, p_bilgi jsonb)` → `CashEntry`; `kasa_kaydi_sil(p_kasa uuid)` (bağlı kaydı olan → `kasa_kaydi_bagli`); `gun_sonu_kapat(p_dukkan uuid, p_gun date, p_sayilan bigint, p_not text)` → `DayClose` (beklenen nakit SQL'de hesaplanır, istemciden alınmaz; kapalı güne yeniden kapanış → `gun_kapali`); `gun_kapali_mi(p_dukkan uuid, p_gun date)` → boolean

- [ ] **Step 1:** `uygulama.test.mjs`'e yaz: İstanbul 23:30 (`2026-11-26T20:30:00Z`) tahsilatı `kasa_gunu('2026-11-26')`'da, 00:30 (`2026-11-26T21:30:00Z`) tahsilatı `kasa_gunu('2026-11-27')`'de; kasa yetkisiz çalışan `kasa_gunu`, `stok_alisi`, `parcaci_odeme` çağıramaz; `gun_sonu_kapat` beklenen nakdi kendisi hesaplar (aynı gün nakit giriş 10000 − nakit çıkış 3000 → beklenen 7000); B dükkânının stok kartına A üyesi alış yazamaz.
- [ ] **Step 2:** Çalıştır → FAIL. SQL'i yaz → geçer.
- [ ] **Step 3:** `stokKasaSozlesmesi`'ni ekle → FAIL; `stokKasa.ts`'i yaz → geçer. Kasa yetkisiz çalışan için sözleşme dışı bir test ekle: `yeniDukkanRepo(o, { rol: 'calisan', kasaGorur: false })` ile `getCashDay` → `RepoError('Kasa yetkiniz yok.')`, `getWorkOrderDetail` çökmez.
- [ ] **Step 4:** `loadSeed` ve `resetAll` Supabase repo'da `RepoError('Canlı veride örnek veri yüklenemez ve silme yapılamaz.')` fırlatır. Artık hiçbir metot "Henüz hazır değil." fırlatmamalı: `grep -n "Henüz hazır değil" src/data/supabase` boş çıkmalı.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test`.
- [ ] **Step 6: Commit** — `Veri: Supabase repo — stok, parçacı ve kasa`

---

### Task 7: Canlılık (Realtime + seyrek emniyet tazelemesi)

**Files:**
- Create: `src/data/supabase/canlilik.ts`, `tests/canlilik.test.ts`
- Modify: `src/data/supabase/supabaseRepo.ts`

**Interfaces:**
- Produces:
  - `interface Canlilik { baslat(degisti: () => void): () => void }`
  - `interface Zamanlayici { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout; gorunurMu(): boolean; gorunurlukDegisince(f: () => void): () => void }` (varsayılanı `window`/`document`; testte sahte)
  - `function supabaseCanlilik(client: SupabaseClient, dukkanId: string, zaman?: Zamanlayici): Canlilik` — tek kanal `dukkan-<id>`; Plan 1'de yayına eklenen tablolar (`is_emirleri`, `is_emri_durum_gecmisi`, `teklifler`, `talepler`, `talep_cevaplari`, `talep_mesajlari`, `randevular`, `acil_cagrilar`) için `postgres_changes`, her birinde `filter: 'dukkan_id=eq.' + dukkanId`. `bildirim_kayitlari` bu kanala girmez (kullanıcıya özel, Plan 6).
  - Olaylar 300 ms toplanıp tek `degisti()` çağrılır.
  - `function tazelemeAraligi(durum: { bagli: boolean; gorunur: boolean }): number | null` → bağlı + görünür: 300000; kopuk + görünür: 30000; görünmez: `null` (bekle). Görünür olunca hemen bir kez `degisti()`.
  - `createSupabaseRepo`, `canlilik` verilmişse ilk `subscribe` çağrısında `baslat`ı çalıştırır, son dinleyici gidince durdurur.
- Neden filtre: Plan 1 kararı (I4) — realtime `DELETE` olaylarında RLS yok; filtre başka dükkânın olay kimliklerini almayı da engeller.

- [ ] **Step 1:** `tests/canlilik.test.ts` yaz (sahte zamanlayıcı + sahte kanal): `tazelemeAraligi` üç durumda 300000 / 30000 / null; 5 olay 300 ms içinde → 1 `degisti`; kanala verilen her abonelik `filter`'ı `dukkan_id=eq.<id>` içerir; son abonelik kalkınca kanal kapanır.
- [ ] **Step 2:** Çalıştır → FAIL. `canlilik.ts`'i yaz → geçer.
- [ ] **Step 3:** Çalıştır: `npm run typecheck && npm test`.
- [ ] **Step 4: Commit** — `Veri: dükkâna göre süzülen canlı güncelleme ve seyrek emniyet tazelemesi`

---

### Task 8: Usta girişi, oturum ve dükkân seçimi

**Files:**
- Create: `src/giris/istemci.ts`, `src/giris/oturum.ts`, `src/giris/GirisEkrani.tsx`, `src/giris/DukkanSec.tsx`, `src/giris/giris.module.css`, `tests/oturum.test.ts`, `.env.example`
- Modify: `src/data/repo.ts`, `src/App.tsx`, `supabase/giris.sql`, `src/screens/settings/SettingsScreen.tsx` ("Çıkış yap" düğmesi), `supabase/test/giris.test.mjs` (yeni)

**Interfaces:**
- Produces (SQL, `giris.sql`):
  - `uyeliklerim()` → `Uyelik[]`, `type Uyelik = { dukkanId: string; dukkanAdi: string; rol: 'sahip' | 'calisan'; kasaGorur: boolean }` (yalnız `aktif = true` üyelikler)
  - `musteri_kayitlarim()` → `MusteriKaydi[]`, `type MusteriKaydi = { musteriId: string; dukkanId: string; dukkanAdi: string; kayitDurumu: 'aktif' | 'onay_bekliyor' }` (`benim_musteri_kayitlarim` + `bekleyen_kayitlarim`). İki tip `src/giris/oturum.ts`'te tanımlanır.
- Produces (TS):
  - `istemci.ts`: `export const supabase: SupabaseClient | null` — `VITE_SUPABASE_URL` ve `VITE_SUPABASE_PUBLISHABLE_KEY` varsa kurulur, yoksa `null` (demo: Dexie). `auth: { persistSession: true, autoRefreshToken: true }`.
  - `repo.ts`: `export let repo: Repo` (başlangıçta Dexie) ve `export function repoyuAyarla(r: Repo): void`. ES modülü canlı bağı sayesinde bileşenler değişmeden yeni repo'yu görür; ekranlar yalnız giriş tamamlanınca çizilir.
  - `oturum.ts`: `type OturumDurumu = { tur: 'yukleniyor' } | { tur: 'demo' } | { tur: 'girissiz' } | { tur: 'dukkan_sec'; uyelikler: Uyelik[] } | { tur: 'usta'; uyelik: Uyelik } | { tur: 'musteri'; kayitlar: MusteriKaydi[] }`; `function oturumDurumunuBelirle(uyelikler: Uyelik[], kayitlar: MusteriKaydi[], seciliDukkan: string | null): OturumDurumu` (saf: üyelik varsa usta — birden çoksa ve seçim yoksa `dukkan_sec`; üyelik yok, müşteri kaydı varsa `musteri`; ikisi de yoksa `girissiz` + "Bu hesap bir dükkâna bağlı değil." uyarısı); `useOturum(): OturumDurumu & { cikis(): Promise<void>; dukkanSec(id: string): void }`. Seçili dükkân `localStorage`'da (`usta-defteri:dukkan`).
  - Usta olarak girince `repoyuAyarla(createSupabaseRepo(supabaseRpc(supabase), uyelik.dukkanId, supabaseCanlilik(supabase, uyelik.dukkanId)))`.
  - `App.tsx`: `/takip/:token` girişsiz kalır (Supabase varsa `takip_goruntule` anon ile çalışır). Diğer yollar `useOturum` durumuna göre: `demo` → bugünkü uygulama; `girissiz` → `GirisEkrani`; `dukkan_sec` → `DukkanSec`; `usta` → bugünkü kabuk; `musteri` → Task 9 ekranı.
  - `GirisEkrani`: Capacitor'da (`Capacitor.isNativePlatform()`) önce iki büyük düğme "Müşteriyim" / "Ustayım"; web'de doğrudan usta girişi + altta "Müşteri misiniz? Uygulamayı indirin" metni. Usta formu: e-posta, şifre, "Giriş yap". Hatalar Türkçe: yanlış bilgi → "E-posta ya da şifre yanlış."; ağ → "Bağlantı yok."
- `.env.example`: `VITE_SUPABASE_URL=` ve `VITE_SUPABASE_PUBLISHABLE_KEY=` (boş; değerleri kullanıcı `.env.local`'e yazar).

- [ ] **Step 1:** `supabase/test/giris.test.mjs` yaz: sahip `uyeliklerim()` → kendi dükkânı; pasif (`aktif=false`) üyelik dönmez; bağlı müşteri `musteri_kayitlarim()` → kendi kaydı, başka müşterininki yok; anon ikisini de çağıramaz.
- [ ] **Step 2:** Çalıştır → FAIL. `giris.sql`'e yaz → geçer.
- [ ] **Step 3:** `tests/oturum.test.ts` yaz: `oturumDurumunuBelirle` için tek üyelik → `usta`; iki üyelik + seçim yok → `dukkan_sec`; iki üyelik + geçerli seçim → `usta` (seçilen); seçim artık üye olunmayan dükkânsa → `dukkan_sec`; üyelik yok + müşteri kaydı → `musteri`; ikisi de yok → `girissiz`.
- [ ] **Step 4:** Çalıştır → FAIL. `oturum.ts`, `istemci.ts`, `repo.ts` değişikliği, ekranlar ve `App.tsx` yönlendirmesini yaz. Renkler/ölçüler yalnız `tokens.css` değişkenleri; düğmeler `--tap` yüksekliğinde; açık ve koyu modda çalışır.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test`. Ortam değişkeni olmadan `npm run dev` ile açıp uygulamanın bugünkü gibi (demo) çalıştığını tarayıcı panelinde doğrula.
- [ ] **Step 6: Commit** — `Giriş: usta e-posta + şifre girişi, oturum ve dükkân seçimi`

---

### Task 9: Müşteri girişi — davet kodu (Edge Function) ve deneme sınırı

**Files:**
- Create: `supabase/functions/davet-kullan/mantik.ts`, `supabase/functions/davet-kullan/index.ts`, `tests/davetKullan.test.ts`, `src/giris/MusteriGirisi.tsx`, `src/giris/MusteriBekleme.tsx`
- Modify: `supabase/giris.sql`, `supabase/izinler.sql`, `supabase/test/ortam.mjs` (`auth.sessions` / `auth.refresh_tokens` taslak tabloları), `supabase/test/giris.test.mjs`, `tsconfig.json` (`supabase/functions` derlemeye girmez; Deno kendi derler), `src/App.tsx`

**Interfaces:**
- Produces (SQL, `giris.sql`; üçü de yalnız `service_role`, `izinler.sql`'de `authenticated`'dan geri alınır):
  - Tablo `davet_denemeleri (id bigint generated always as identity primary key, telefon text not null, zaman timestamptz not null default now())` + `(telefon, zaman)` indeksi; RLS açık, politika yok.
  - `davet_denemesi_kaydet(p_telefon text) returns int` — denemeyi yazar, son 15 dakikadaki deneme sayısını döner; 24 saatten eski satırları siler.
  - `davet_kontrol(p_telefon text, p_kod text) returns boolean` — kodu **tüketmeden** geçerli mi bakar (`davet_kullan` ile aynı eşleşme kuralı).
  - `hesap_oturumlarini_kapat(p_kullanici uuid) returns void` — `auth.refresh_tokens` ve `auth.sessions`'tan o kullanıcının satırlarını siler.
- Produces (TS):
  - `musteriEpostasi(telefon: string): string` → `` `m${telefon}@musteri.usta-defteri.invalid` `` (telefon `90XXXXXXXXXX`). Müşterinin gerçek e-postası olmadığı için Supabase hesabı bu iç adresle açılır; kullanıcı bunu hiç görmez. `mantik.ts`'ten dışa açılır, istemci de kullanır.
  - `interface DavetBagimliliklari { denemeKaydet(tel: string): Promise<number>; kodGecerliMi(tel: string, kod: string): Promise<boolean>; kullaniciBul(eposta: string): Promise<{ id: string } | null>; kullaniciAc(eposta: string, sifre: string): Promise<{ id: string }>; sifreYenile(id: string, sifre: string): Promise<void>; oturumlariKapat(id: string): Promise<void>; davetiKullan(tel: string, kod: string, kullaniciId: string): Promise<string> }`
  - `async function davetKullan(girdi: { telefon: string; kod: string; sifre: string }, b: DavetBagimliliklari): Promise<{ durum: number; govde: { eposta?: string; hata?: string } }>`. Sıra: telefonu normalleştir (`90` + 10 hane, değilse 400 `telefon_gecersiz`); kod 6 rakam değilse 400 `davet_gecersiz`; şifre en az 8 karakter değilse 400 `sifre_kisa`; `denemeKaydet` > 5 → 429 `cok_deneme`; `kodGecerliMi` false → 400 `davet_gecersiz`; hesap varsa `sifreYenile` + `oturumlariKapat`, yoksa `kullaniciAc` (`email_confirm: true`); `davetiKullan` (Plan 1 `davet_kullan`); 200 `{ eposta }`.
  - `index.ts`: `Deno.serve`; CORS başlıkları; `createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))` ile bağımlılıkları kurar; yalnız `POST`. Fonksiyon JWT istemez (`verify_jwt = false`; müşterinin henüz hesabı yok). Gövde dışında bilgi loglanmaz; telefon ve kod log'a yazılmaz.
  - `MusteriGirisi.tsx`: iki sekme. "İlk giriş": telefon, 6 haneli davet kodu, yeni şifre (2 kez) → `supabase.functions.invoke('davet-kullan')` → `signInWithPassword({ email, password })`. "Giriş": telefon + şifre → `signInWithPassword({ email: musteriEpostasi(tel), password })`. Hata metinleri: `davet_gecersiz` → "Kod ya da telefon yanlış. Ustanızdan yeni kod isteyin.", `cok_deneme` → "Çok fazla deneme yapıldı. 15 dakika sonra tekrar deneyin.", `sifre_kisa` → "Şifre en az 8 karakter olmalı."
  - `MusteriBekleme.tsx`: müşteri ana ekranının yer tutucusu (Plan 5'te gerçeği yazılacak): "Hoş geldiniz" + bağlı dükkân adları + "Müşteri ekranları yakında burada." + "Çıkış yap".

- [ ] **Step 1:** `tests/davetKullan.test.ts` yaz (sahte bağımlılıklar): 6. denemede 429 ve `kodGecerliMi` hiç çağrılmaz; yanlış kod → 400 ve hesap açılmaz/şifre değişmez; hesap yokken doğru kod → `kullaniciAc` + `davetiKullan` → 200 `{ eposta: 'm905550000010@musteri.usta-defteri.invalid' }`; hesap varken → `sifreYenile` + `oturumlariKapat`, `kullaniciAc` çağrılmaz; `'0555 000 00 10'` → `905550000010`'a normalleşir; 7 karakterlik şifre → 400 `sifre_kisa`.
- [ ] **Step 2:** Çalıştır → FAIL. `mantik.ts`'i yaz → geçer.
- [ ] **Step 3:** `giris.test.mjs`'e yaz: `davet_denemesi_kaydet` aynı telefonla 6. çağrıda 6 döner, farklı telefon 1; `davet_kontrol` doğru kodda true döner ve kod yine kullanılabilir kalır; `authenticated` bu üç fonksiyonu çağıramaz; `hesap_oturumlarini_kapat` yalnız o kullanıcının oturum satırlarını siler.
- [ ] **Step 4:** Çalıştır → FAIL. SQL'i ve `ortam.mjs` taslak tablolarını yaz → geçer.
- [ ] **Step 5:** `index.ts`'i, `MusteriGirisi.tsx`'i, `MusteriBekleme.tsx`'i yaz; `App.tsx`'te `musteri` durumunu `MusteriBekleme`'ye bağla.
- [ ] **Step 6:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test`.
- [ ] **Step 7: Commit** — `Giriş: müşteri telefon + davet kodu (Edge Function, telefon başına deneme sınırı)`

---

### Task 10: Manrope yazı tipi

**Files:**
- Modify: `package.json` (`@fontsource-variable/manrope`), `src/main.tsx`, `src/styles/tokens.css`, `src/ui/Plate.module.css` (gerekirse)

**Interfaces:**
- `--font-body` ve `--font-display` → `'Manrope Variable', system-ui, -apple-system, 'Segoe UI', sans-serif`. Plaka görseli dar yazıyla kalır: `Plate.module.css` `'Barlow Condensed'` kullanır (yerel `@font-face`, `public/fonts/BarlowCondensed-Bold.ttf`). PDF servis fişi Barlow ile kalır (`src/pdf/receiptPdf.ts` değişmez).

- [ ] **Step 1:** `npm install @fontsource-variable/manrope`; `main.tsx`'e `import '@fontsource-variable/manrope';`.
- [ ] **Step 2:** `tokens.css` değişkenlerini güncelle; plaka için gerekli `@font-face`'i ekle.
- [ ] **Step 3:** `npm run build` geçer; `dist/` içinde Manrope `woff2` dosyası bulunur (`ls dist/assets | grep -i manrope`).
- [ ] **Step 4:** `npm run dev` ile tarayıcı panelinde açık ve koyu modda araç listesi, iş emri detayı ve plaka görselinin ekran görüntüsünü al; Türkçe karakterlerin (ğ ş ı İ ç ö ü) Manrope ile çıktığını `getComputedStyle(document.body).fontFamily` ile doğrula.
- [ ] **Step 5: Commit** — `Görünüm: Manrope yazı tipi (plaka ve PDF fişi dar yazıyla kalır)`

---

### Task 11: Canlıya kurulum ve uçtan uca doğrulama (kullanıcıyla)

**Files:**
- Modify: `supabase/KURULUM.md` (Edge Function, ortam değişkenleri, ilk dükkân), `PROJE_NOTLARI.md` (Canlı ortam, Sıradaki iş)

**Adımlar (canlı değişiklikleri kullanıcı yapar; ajan yönlendirir ve doğrular):**
- [ ] **Step 1:** Codex incelemesi (CLI, salt okunur, AGENTS.md sırası). Bulguları tek tek değerlendir; katılınanları testle düzelt.
- [ ] **Step 2:** Kullanıcı SQL Editor'de altı dosyanın **hepsini** sırayla çalıştırır: `sema.sql`, `guvenlik.sql`, `islemler.sql`, `uygulama.sql`, `giris.sql`, `izinler.sql` (panoya ajan kopyalar; `islemler.sql` ve `guvenlik.sql` de değişti, yalnız son üçü çalışırsa `izinler.sql` geri alınır). Ajan salt okunur kontrol sorgusuyla doğrular: yeni fonksiyonlar var; `anon` yalnız `takip_goruntule` ve `takip_teklif_karari`'yı çağırabilir (sorgu `KURULUM.md`'de); `davet_denemeleri`'nde RLS açık.
- [ ] **Step 2b:** Kullanıcı Authentication → Sign In / Providers → **"Allow new users to sign up" KAPALI** yapar (müşteri iç e-posta adresi işgal edilemesin; Edge Function yönetici API'siyle kapalıyken de hesap açar).
- [ ] **Step 3:** Kullanıcı Edge Function'ı yayınlar: Supabase paneli → Edge Functions → "Deploy a new function" → ad `davet-kullan` → `mantik.ts` + `index.ts` içeriği; "Verify JWT" kapalı. (Alternatif: `npx.cmd supabase login` + `npx.cmd supabase functions deploy davet-kullan --project-ref waibcuudgmjtzetdvvcu --no-verify-jwt`.) `service_role` anahtarı elle girilmez; Supabase fonksiyona kendisi verir.
- [ ] **Step 4:** Kullanıcı panelden (Settings → API Keys) proje URL'ini ve publishable anahtarı kopyalayıp proje kökünde `.env.local` oluşturur. Ajan dosyayı okumaz.
- [ ] **Step 5:** İlk dükkân: kullanıcı Authentication → Users → "Add user" ile Ömer Usta'nın e-postasını ekler (şifreyi kullanıcı belirler); ajan `KURULUM.md`'deki dükkân + sahip SQL'ini panoya kopyalar (gerçek telefon numarası dosyaya yazılmaz, kullanıcı SQL Editor'de kendisi yazar).
- [ ] **Step 6:** Uçtan uca (tarayıcı paneli, `npm run dev`): usta girişi → araç ekle → iş emri aç (numara `2026-0001`) → kalem ekle → teklif → onay → teslim + ödeme → kasada görünür; ikinci sekmede aynı iş emrinin durumu canlı güncellenir; takip linki girişsiz açılır. Müşteri: panelde test müşterisine davet üret (SQL Editor: `select davet_olustur(...)`), müşteri girişi ekranında kodu kullan → `MusteriBekleme` görünür; 6 yanlış denemede "Çok fazla deneme" çıkar. Test kayıtları sonunda kullanıcı onayıyla silinir.
- [ ] **Step 7:** `PROJE_NOTLARI.md` → Canlı ortam (fonksiyon yayınlandı, ilk dükkân açıldı) ve Sıradaki iş (Plan 3: web paneli) güncellenir.
- [ ] **Step 8: Commit** — `Kurulum: Plan 2 canlıya alındı (Edge Function, ilk dükkân, giriş doğrulandı)`
