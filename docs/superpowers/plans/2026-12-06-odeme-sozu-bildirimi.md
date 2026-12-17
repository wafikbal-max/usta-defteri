# Ödeme sözü ve bildirimi — uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Müşterinin verdiği ödeme sözü kaydedilir; günü gelince uygulama + panelde dokunulana kadar kalan şerit, sabah 09:00'da telefona bildirim.

**Architecture:** Yeni `odeme_sozleri` tablosu (Dexie'de `odemeSozleri`), durum kuralı `src/domain/odemeSozu.ts`'te saf fonksiyon (SQL aynısını yapar). Şerit `Kabuk`'ta (uygulama + panel ortak). Telefon: `@capacitor/push-notifications` + `bildirim_cihazlari` + Edge Function `odeme-sozu-bildir` (Firebase HTTP v1), `pg_cron` + `pg_net` ile her sabah.

**Tech Stack:** React 19 + Vite + TS, Dexie, Supabase (Postgres RPC, Edge Function/Deno), Capacitor 8 Android, Vitest, PGlite.

**Spec:** `docs/superpowers/specs/2026-12-06-odeme-sozu-bildirimi-design.md`

## Ön koşul (başlamadan)

Çalışma klasöründe commit edilmemiş "kendi kaydol" işi var (`supabase/kayit.sql`, `islemler.sql`, `giris.sql`, `izinler.sql`,
`MusteriFormu.tsx` …). `supabase/test/ortam.mjs` listesinde `kayit.sql` yok; bu yüzden `tests/supabaseRepo.test.ts` kurulumda düşüyor.
Kullanıcıya sor: o iş önce bitirilip commit'lensin mi? Bitmeden bu planın SQL testleri, `ortam.mjs`'e geçici `'kayit.sql'`
(izinler'den önce) eklenerek koşulur ve o satır commit'lenmez. Bu planın commit'lerine yalnız bu planın dosyaları/hunk'ları girer.

## Global Constraints

- Yeni kod Türkçe isimli; dokunulan eski dosyada o dosyanın düzeni (`AGENTS.md`).
- Para kuruş tam sayı; bakiye ve "tutuldu" saklanmaz, hesaplanır.
- Renkler `tokens.css` değişkenleriyle; şerit amber; açık + koyu mod.
- Dokunma alanı en az `--tap` (44px). Metinler kısa Türkçe.
- Gün = İstanbul günü (`istanbul_gunu()` SQL'de, `dayKey()` istemcide).
- Söz ekleme/düzenleme/silme ve Veresiye'deki söz etiketi: dükkân üyesi (`dukkan_uyesi_mi`, Veresiye ile aynı).
  Uyarı listesi, "görüldü" ve telefon bildirimi: yalnız `kasa_gorebilir_mi` (sahip + kasa yetkili çalışan).
- Bir müşterinin en çok **bir açık sözü** (iptal değil, tutulmamış). Yeni söz açık eskisini `iptal` eder.
- Söz başına en çok bir telefon bildirimi (`bildirim_gonderildi`); dükkân + kullanıcı başına sabah tek bildirim.
- Gizli anahtarlar (Firebase hizmet hesabı, cron sırrı) yalnız Supabase Secrets / Vault'ta. `android/app/google-services.json` `.gitignore`'da.
- Yeni bağımlılık yalnız `@capacitor/push-notifications` (Capacitor 8 ile uyumlu sürüm).
- Uyarı sorgusu: açılışta, sekme/uygulama ön plana gelince, 15 dakikada bir. Realtime yok.
- Şema değişikliği: Dexie v4 + `migrateV3toV4` + `tests/migration.test.ts`'e test. SQL: `create table if not exists`, tekrar çalıştırılabilir.
- Her görev sonunda `npm run typecheck` ve ilgili testler geçer.

## Review Focus

1. Söz günü **geçmiş** (usta birkaç gün uygulamayı açmadı) → şerit yine çıkar ("3 gün önce ödeme günüydü").
2. Müşteri **kısmi ödeme** yaptı, söz tutarı boş → söz açık kalır (bakiye > 0); tutar doluysa söz sonrası ödemeler ≥ tutar → tutuldu.
3. **Söz eklendikten önceki** ödemeler sözü tutulmuş saymaz (yalnız `olusturma`'dan sonraki ödemeler).
4. **Ödeme silinirse** (deletePayment) tutulmuş söz yeniden açılır (durum hesaplandığı için kendiliğinden) ve günü geçmişse şerit geri gelir
   yalnız `goruldu` boşsa.
5. Kasa yetkisi **sonradan kaldırılan** çalışanın kayıtlı telefonu bildirim almaz (gönderimde yetki yeniden denetlenir).

Her biri aşağıdaki ilgili görevde test olarak yer alır.

---

### Task 1: Domain — söz durumu ve hızlı tarihler

**Files:**
- Create: `src/domain/odemeSozu.ts`
- Modify: `src/domain/types.ts` (tip ekle)
- Test: `tests/odemeSozu.test.ts`

**Interfaces:**
- Produces (types.ts):
  ```ts
  export interface OdemeSozu extends Base { customerId: ID; sozTarihi: string /* gün anahtarı */; tutar?: Kurus; not: string;
    olusturan?: ID; goruldu?: ISODate; goren?: ID; iptal?: ISODate; bildirimGonderildi?: ISODate }
  export type OdemeSozuDurumu = 'bekliyor' | 'gunu_geldi' | 'tutuldu' | 'iptal';
  ```
- Produces (odemeSozu.ts):
  `odemeSozuDurumu(soz: OdemeSozu, cari: Pick<LedgerEntry,'kind'|'amount'|'date'>[], bugun: string): OdemeSozuDurumu`
  `gecenGun(soz: OdemeSozu, bugun: string): number` (bugün 0, dün 1, gelecek negatif)
  `hizliSozTarihleri(bugun: string): { etiket: 'Yarın' | '1 hafta' | 'Ay sonu'; gun: string }[]`

- [ ] **Step 1: Testleri yaz** — `tests/odemeSozu.test.ts`:
  - `iptal dolu → 'iptal'` (öncelik: iptal > tutuldu > gün).
  - tutar yok, bakiye 0 (borç 1000, ödeme 1000) → `'tutuldu'`.
  - tutar yok, kısmi ödeme (borç 1000, söz sonrası ödeme 400) → bugün < sozTarihi `'bekliyor'`, bugün ≥ `'gunu_geldi'`.
  - tutar 500, söz sonrası ödemeler 300 + 200 → `'tutuldu'`; ödeme sözden **önce** (date < olusturma) ise sayılmaz → `'gunu_geldi'`.
  - `gecenGun({sozTarihi:'2026-12-03'}, '2026-12-06') === 3`.
  - `hizliSozTarihleri('2026-12-06')` → `[{Yarın,'2026-12-07'},{'1 hafta','2026-12-13'},{'Ay sonu','2026-12-31'}]`; `'2026-12-31'` için Ay sonu = `'2027-01-31'` (ay sonundaysa sonraki ayın sonu).
- [ ] **Step 2:** `npx.cmd vitest run tests/odemeSozu.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** Fonksiyonları yaz. Bakiye `customerBalance` (`domain/ledger.ts`) ile.
- [ ] **Step 4:** Test → PASS; `npm run typecheck`.
- [ ] **Step 5:** Commit `Veresiye: ödeme sözü durum kuralı (domain)`.

### Task 2: Repo sözleşmesi + Dexie

**Files:**
- Modify: `src/data/types.ts`, `src/data/dexie/db.ts` (v4, `odemeSozleri: 'id, customerId, sozTarihi'`), `src/data/dexie/dexieRepo.ts`
- Create: `src/data/dexie/odemeSozuRepo.ts`, `tests/sozlesme/odemeSozu.ts`
- Modify: `tests/stage2-repo.test.ts`, `tests/supabaseRepo.test.ts` (sözleşmeyi çağır), `tests/migration.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces (Repo'ya):
  ```ts
  odemeSozuKaydet(input: { customerId: ID; sozTarihi: string; tutar?: Kurus; not: string }): Promise<OdemeSozu>;
  odemeSozuSil(sozId: ID): Promise<void>;               // iptal'i doldurur, satır silinmez
  acikOdemeSozu(customerId: ID): Promise<{ soz: OdemeSozu; durum: OdemeSozuDurumu } | null>;
  odemeSozuUyarilari(): Promise<OdemeSozuUyarisi[]>;   // yalnız gunu_geldi + goruldu boş; sozTarihi artan
  odemeSozuGoruldu(sozIdleri: ID[]): Promise<void>;
  export interface OdemeSozuUyarisi { soz: OdemeSozu; musteriAdi: string; bakiye: Kurus; gecenGun: number }
  ```
  `Debtor`'a `soz?: { sozTarihi: string; durum: OdemeSozuDurumu }` (açık söz varsa).
- Hata metinleri: tarih hatalı → `'Tarih hatalı.'`; geçmiş tarih → `'Söz tarihi bugünden önce olamaz.'`; tutar ≤ 0 → mevcut `'Tutar sıfırdan büyük olmalı.'`.

- [ ] **Step 1: Sözleşme testleri** (`odemeSozuSozlesmesi(yeni)`, Dexie ve Supabase ortak):
  - kaydet → `acikOdemeSozu` döner, durum `'bekliyor'`; ikinci kayıt öncekini iptal eder (açık tek).
  - sozTarihi = bugün, borç var → `odemeSozuUyarilari()` 1 kayıt (musteriAdi, bakiye, gecenGun 0); `odemeSozuGoruldu` → 0 kayıt.
  - müşteri tamamını öder → uyarı yok, `acikOdemeSozu` null; ödeme silinince (`deletePayment`) söz yeniden açık. (Review 4)
  - `listDebtors()` satırında `soz.sozTarihi`.
  - geçmiş tarih ve `'2026-13-40'` reddedilir.
  - Geçmiş günlü söz testi: Dexie'de doğrudan, Supabase'de SQL ile `soz_tarihi` geriye çekilerek (`tests/destek`'teki yardımcıyla) → `gecenGun 3`. (Review 1)
- [ ] **Step 2:** Migration testi: v3 veritabanı açılır, v4'e yükselince `odemeSozleri` boş tablo, eski veriler aynı.
- [ ] **Step 3:** Testler FAIL.
- [ ] **Step 4:** Dexie: `db.ts` v4 + `migrateV3toV4` (no-op), `odemeSozuRepo.ts` (`write`/`rw` ile; `listDebtors` `ledgerRepo.ts`'te söz eklenir).
- [ ] **Step 5:** Supabase tarafı henüz yok: `tests/supabaseRepo.test.ts`'te çağrıyı Task 3'te ekle (bu görevde yalnız `stage2-repo`). Dexie testleri PASS, typecheck geçer (Supabase repo'da metotlar Task 3'e kadar `throw new RepoError('Henüz yok')` değil — Task 2 ve 3 birlikte typecheck'ten geçsin diye Supabase bölüm dosyası iskeleti bu görevde oluşturulur: `src/data/supabase/odemeSozu.ts`, metotlar RPC çağırır).
- [ ] **Step 6:** Commit `Veresiye: ödeme sözü repo sözleşmesi ve cihaz içi kayıt`.

### Task 3: SQL — tablo, yetki, fonksiyonlar

**Files:**
- Modify: `supabase/sema.sql` (tablo `odeme_sozleri`), `supabase/guvenlik.sql` (RLS), `supabase/uygulama.sql` (fonksiyonlar, `borclular`'a `soz`), `supabase/izinler.sql` (iç yardımcı revoke'ları)
- Modify: `src/data/supabase/odemeSozu.ts`, `src/data/supabase/supabaseRepo.ts`, `src/data/supabase/rpc.ts` (hata anahtarları), `src/data/supabase/cariMesaj.ts` (`listDebtors` söz alanı)
- Create: `supabase/test/odeme-sozu.test.mjs` (+ `calistir.mjs` listesine)
- Modify: `tests/supabaseRepo.test.ts` (sözleşme çağrısı)

**Interfaces:**
- Tablo: spec'teki alanlar (`dukkan_id, musteri_id, soz_tarihi date, tutar bigint null check (tutar > 0), not_metni text not null default '', olusturan uuid, olusturma, goruldu, goren, iptal, bildirim_gonderildi`), indeks `(dukkan_id, soz_tarihi) where iptal is null`, kısmi benzersiz indeks `(musteri_id) where iptal is null` **yok** (tutulmuş söz açık sayılmaz; tekliği fonksiyon sağlar).
- RLS: tablo istemciye kapalı (politika yok → yalnız security definer fonksiyonlar). `ayni_dukkan_denetimi` tetikleyicisi musteri_id için.
- Fonksiyonlar (security definer, `search_path = public`):
  `odeme_sozu_kaydet(p_dukkan uuid, p_bilgi jsonb) returns jsonb` (üye + `dukkan_aktif_mi`; aynı müşterinin açık sözlerini iptal eder),
  `odeme_sozu_sil(p_soz uuid) returns void`, `acik_odeme_sozu(p_musteri uuid) returns jsonb`,
  `odeme_sozu_uyarilari(p_dukkan uuid) returns jsonb` (`kasa_gorebilir_mi`; değilse `'[]'`),
  `odeme_sozu_goruldu(p_dukkan uuid, p_idler uuid[]) returns void` (`kasa_gorebilir_mi`, `goren = auth.uid()`),
  iç yardımcı `odeme_sozu_durumu(odeme_sozleri) returns text` (domain kuralının aynısı; istemciye revoke).
  JSON alan adları istemci tipindeki gibi (`customerId, sozTarihi, tutar, not, goruldu …`), `j_odeme_sozu(odeme_sozleri)` yardımcısıyla.
- Hata anahtarları: `soz_tarihi_gecmis` → `'Söz tarihi bugünden önce olamaz.'`, mevcut `tarih_gecersiz`, `tutar_gecersiz`.

- [ ] **Step 1:** `supabase/test/odeme-sozu.test.mjs` (mevcut `.test.mjs` düzeninde, `o.sonuc(...)`):
  başka dükkânın müşterisine söz → `yetki_yok`; kasa yetkisiz çalışan `odeme_sozu_uyarilari` → `[]`, `odeme_sozu_goruldu` → `kasa_yetkisi_yok`;
  anon hiçbir fonksiyonu çağıramaz; müşteri hesabı çağıramaz (`yetki_yok`); tabloya doğrudan `select` → 0 satır/izin hatası;
  `odeme_sozu_durumu` authenticated'a kapalı.
- [ ] **Step 2:** FAIL gör (`cd supabase/test && node calistir.mjs` ya da mevcut komut).
- [ ] **Step 3:** SQL'i yaz; Supabase repo bölümünü bağla.
- [ ] **Step 4:** `supabase/test` testleri + `npx.cmd vitest run tests/supabaseRepo.test.ts` (sözleşme Supabase'de) PASS.
- [ ] **Step 5:** Commit `Veresiye: ödeme sözü sunucu tablosu, yetkiler ve fonksiyonlar`.

### Task 4: Söz ekleme arayüzü ve Veresiye etiketi

**Files:**
- Create: `src/screens/credit/OdemeSozuSheet.tsx`
- Modify: `src/screens/credit/CreditScreen.tsx` (satırda etiket + "Ödeme sözü" düğmesi), `src/panel/MusteriDetaySayfasi.tsx` (düğme + açık söz kutusu)
- Test: `tests/odemeSozuEkran.test.ts` (jsdom, `talepEkran.test.ts` düzeninde sahte repo: `repoyuAyarla(Proxy)`)

**Interfaces:**
- Consumes: Task 1 `hizliSozTarihleri`, Task 2 repo metotları.
- Produces: `<OdemeSozuSheet open customerId musteriAdi mevcut?: OdemeSozu onClose />`.

- [ ] **Step 1: Test:** "Yarın"a dokun + Kaydet → `odemeSozuKaydet({customerId, sozTarihi: addDays(today,1), not: ''})`; tutar "500" → `tutar: 50000`;
  mevcut söz varken "Sil" → onay → `odemeSozuSil(id)`. Veresiye satırı: söz bugünse amber, geçmişse kırmızı sınıf; metin `Söz: 12 Aralık`.
- [ ] **Step 2:** FAIL. **Step 3:** Yaz (`BottomSheet`, `Field`, `MoneyInput`, `Segmented` hızlı tarihler + `type="date"` input; renkler token).
- [ ] **Step 4:** PASS + typecheck. Tarayıcıda (preview) dar ve geniş ekranda, açık/koyu modda bak.
- [ ] **Step 5:** Commit `Veresiye: ödeme sözü ekleme ekranı ve listede söz tarihi`.

### Task 5: Uyarı şeridi (uygulama + panel)

**Files:**
- Create: `src/ui/OdemeSozuSeridi.tsx` (+ `.module.css`), `src/hooks/useOdemeSozuUyarilari.ts`
- Modify: `src/App.tsx` (`Kabuk`: `useYetki().kasaGorur` ise şerit, iki kabuğun üstünde)
- Test: `tests/odemeSozuSeridi.test.ts`

**Interfaces:**
- Consumes: `repo.odemeSozuUyarilari`, `repo.odemeSozuGoruldu`, `repo.subscribe` (veri değişince yeniden sor).
- Produces: `useOdemeSozuUyarilari(): { uyarilar: OdemeSozuUyarisi[]; goruldu(idler: ID[]): Promise<void> }` — açılışta, `visibilitychange` → visible'da, 15 dk'da bir.

- [ ] **Step 1: Test:** 1 uyarı → metin `Bugün ödeme günü: <ad> · <bakiye>`; gecenGun 3 → `3 gün önce ödeme günüydü`; dokun → `odemeSozuGoruldu([id])` ve `/musteri/<customerId>`'e gider;
  2 uyarı → `2 müşterinin ödeme günü geldi`, dokununca liste açılır, satır başına git, "Hepsini gördüm" → tüm id'ler. Uyarı yokken hiçbir şey çizilmez.
  Kendi kendine kaybolmaz: zamanlayıcı ilerletilince (`vi.advanceTimersByTime(20*60e3)`) uyarı aynı yanıtla hâlâ görünür.
- [ ] **Step 2:** FAIL. **Step 3:** Yaz (amber `role="alert"` değil `role="status"`; dokunma alanı ≥ `--tap`).
- [ ] **Step 4:** PASS + typecheck; preview'da dar/geniş, açık/koyu.
- [ ] **Step 5:** Commit `Bildirim: ödeme günü gelen sözler için kalıcı uyarı şeridi`.

### Task 6: Telefon — cihaz kaydı ve bildirime dokunma

**Files:**
- Modify: `package.json` (`@capacitor/push-notifications`), `.gitignore` (`android/app/google-services.json`)
- Modify: `supabase/uygulama.sql` (`bildirim_cihazi_kaydet(p_token text, p_platform text)`, `bildirim_cihazi_sil(p_token text)`; token üst sınır 4096, platform listesi tablodaki gibi; aynı token başka kullanıcıdaysa yeni kullanıcıya geçer)
- Create: `src/bildirim/telefonBildirimi.ts`, `src/bildirim/hedef.ts`
- Modify: `src/giris/oturum.ts` (usta girişinde `telefonBildiriminiBaslat()`, `cikis`'ta `telefonBildiriminiDurdur()` önce token'ı siler)
- Test: `tests/bildirimHedefi.test.ts`, `supabase/test/odeme-sozu.test.mjs` (cihaz fonksiyonları)

**Interfaces:**
- `bildirimHedefi(veri: Record<string, string> | undefined): string` — `{tur:'odeme_sozu', musteriId}` → `/musteri/<id>`; `{tur:'odeme_sozu'}` → `/veresiye`; diğer → `/`.
- `telefonBildiriminiBaslat(navigate: (yol: string) => void): Promise<void>` — yalnız `Capacitor.isNativePlatform()`; izin iste → `register` → `registration` olayında RPC; `pushNotificationActionPerformed` → `navigate(bildirimHedefi(data))`.
- `telefonBildiriminiDurdur(): Promise<void>`.

- [ ] **Step 1:** Testler: `bildirimHedefi` üç durum; SQL: kullanıcı yalnız kendi token'ını siler, anon çağıramaz.
- [ ] **Step 2:** FAIL. **Step 3:** Yaz; `npm install @capacitor/push-notifications@^8` (Capacitor 8 uyumlu sürümü doğrula).
- [ ] **Step 4:** PASS, typecheck, `npm run build`, `npx.cmd cap sync android` hatasız (google-services.json yoksa Gradle uyarı verir, derleme durmaz).
- [ ] **Step 5:** Commit `Bildirim: telefon bildirim kaydı ve bildirime dokununca ilgili sayfa`.

### Task 7: Sabah bildirimi — Edge Function ve zamanlayıcı

**Files:**
- Create: `supabase/functions/odeme-sozu-bildir/mantik.ts`, `supabase/functions/odeme-sozu-bildir/index.ts`
- Modify: `supabase/uygulama.sql` (service_role'e açık: `odeme_sozu_bildirim_listesi() returns jsonb`, `odeme_sozu_bildirildi(p_idler uuid[]) returns void`; `izinler.sql`'de authenticated'dan revoke)
- Create: `supabase/zamanlayici.sql` (pg_cron + pg_net eklentisi; Vault'tan `proje_url` ve `cron_sirri` okuyup her gün `0 6 * * *` UTC = 09:00 İstanbul çağrı; tekrar çalıştırılabilir: `cron.unschedule` sonra `cron.schedule`)
- Test: `tests/odemeSozuBildir.test.ts`

**Interfaces:**
- `odeme_sozu_bildirim_listesi()` → `[{ sozId, dukkanId, customerId, musteriAdi, alicilar: [{ kullaniciId, tokenlar: string[] }] }]` — günü gelmiş, tutulmamış, iptal değil, `bildirim_gonderildi` boş; alıcılar = aktif üye ve (sahip ya da kasa_gorur) **o an**. (Review 5)
- `mantik.ts`:
  `bildirimleriHazirla(liste): { kullaniciId: string; dukkanId: string; baslik: string; metin: string; veri: Record<string,string>; tokenlar: string[]; sozIdleri: string[] }[]` —
  kullanıcı+dükkân başına tek bildirim; tek söz: başlık `Ödeme günü`, metin `<ad> bugün ödeme yapacağını söylemişti.`, veri `{tur:'odeme_sozu', musteriId}`;
  birden çok: metin `<n> müşterinin ödeme günü geldi.`, veri `{tur:'odeme_sozu'}`.
  `odemeSozuBildir(bag: { liste(); bildirimYaz(b); fcmGonder(token, b): Promise<'tamam'|'gecersiz'|'hata'>; tokenSil(t); bildirildi(ids) })` —
  her bildirim için `bildirim_kayitlari`'na yaz, tokenlara gönder, `'gecersiz'` token'ı sil, en sonda tüm söz id'lerini `bildirildi` yap
  (gönderim hatası olsa da işaretle: tekrar yağmuru olmasın; şerit zaten uygulamada).
- `index.ts`: `POST`, başlık `x-cron-sirri` = env `CRON_SIRRI` değilse 401. Firebase: env `FIREBASE_HIZMET_HESABI` (JSON) → RS256 JWT → `oauth2.googleapis.com/token` → `fcm.googleapis.com/v1/projects/<project_id>/messages:send`, Android `priority: HIGH`, `notification` + `data`. Kişisel veri loglanmaz (yalnız sayılar).

- [ ] **Step 1: Test** (`davetKullan.test.ts` gibi sahte bağımlılıkla): 1 söz/1 alıcı → 1 bildirim, metin doğru; aynı dükkânda 2 söz → tek bildirim `2 müşterinin…`;
  iki alıcı → iki bildirim; `'gecersiz'` token silinir; `fcmGonder` hata atsa da `bildirildi` çağrılır; boş liste → hiçbir şey çağrılmaz.
  SQL testi: yetkisi kaldırılmış çalışan alıcılarda yok; `bildirim_gonderildi` dolu söz listede yok; authenticated `odeme_sozu_bildirim_listesi` çağıramaz.
- [ ] **Step 2:** FAIL. **Step 3:** Yaz. **Step 4:** PASS + typecheck.
- [ ] **Step 5:** Commit `Bildirim: sabah ödeme günü bildirimi (Edge Function ve zamanlayıcı)`.

### Task 8: Kurulum belgesi, notlar, uçtan uca doğrulama

**Files:**
- Modify: `supabase/KURULUM.md` (dosya sırasına `zamanlayici.sql` en sona, ayrı ve isteğe bağlı; Firebase adımları: proje aç → Android uygulaması `app.ustadefteri` → `google-services.json` → `android/app/` → hizmet hesabı anahtarı → Supabase Secrets `FIREBASE_HIZMET_HESABI`, `CRON_SIRRI`; Vault'a `proje_url`, `cron_sirri`; Edge Function yükleme, "Enforce JWT" kapalı),
  `PROJE_NOTLARI.md` (karar satırı + Sıradaki iş), `README.md` (bildirim bölümü kısaca)
- [ ] **Step 1:** `npm run typecheck`, `npm test`, `supabase/test` testleri, `npm run build` hepsi geçer.
- [ ] **Step 2:** Preview'da demo (Dexie): söz ekle (bugün) → şerit çıkar → dokun → müşteri sayfası, şerit gider; Veresiye'de etiket. Dar + geniş, açık + koyu.
- [ ] **Step 3:** Commit `Bildirim: kurulum adımları ve proje notları`.
- [ ] **Step 4 (kullanıcıyla):** Canlı SQL (kullanıcı ya da izinle Chrome'dan), Firebase kurulumu (kullanıcı), Edge Function yükleme, APK derleme ve telefonda deneme:
  bugüne söz → Edge Function'ı elle bir kez tetikle → telefona bildirim → dokun → müşteri sayfası.
