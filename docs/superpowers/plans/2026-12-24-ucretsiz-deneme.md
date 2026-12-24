# 14 Günlük Ücretsiz Deneme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usta web'den kendi dükkânını açar, 14 gün ücretsiz kullanır, süre dolunca dükkân salt okunur olur.

**Architecture:** `dukkanlar.deneme_bitis` sütunu mevcut `dukkan_aktif_mi` denetimine bağlanır. Yeni `dukkan-ac` Edge Function hesabı yönetici API'siyle açar, `deneme.sql` dükkânı ve sahip üyeliğini yazar. İstemcide girişsiz form sayfası ve kabukta kalan gün şeridi.

**Tech Stack:** React 19, TypeScript, Supabase (Postgres, Edge Functions), Vitest, PGlite (`supabase/test`).

**Spec:** `docs/superpowers/specs/2026-12-24-ucretsiz-deneme-design.md`

## Global Constraints

- Uygulamada ve sitede hiçbir ödeme, satın alma, kart ya da fiyat ekranı yok.
- Deneme 14 gün; `deneme_bitis` boş = süresiz; mevcut dükkânlar boş kalır; süre dolunca veri silinmez.
- Sınırlar: aynı IP saatte 3 deneme, telefon başına tek deneme, site genelinde 24 saatte 20 yeni deneme dükkânı. Şifre en az 8.
- Dükkân açma yalnız web. Supabase herkese açık kayıt kapalı kalır.
- Yeni kod Türkçe; arayüz metni sade; renkler `tokens.css` / `tanitim.module.css` değişkenlerinden; açık ve koyu mod.
- Ad, telefon, e-posta, şifre, IP loglanmaz. `.env*` okunmaz.
- Dal: `tanitim-v3` üstünden `ucretsiz-deneme` (ilk iş: `git switch -c ucretsiz-deneme`).
- Commit ve push yalnız kullanıcı isteyince (AGENTS.md). Görev sonunda commit yerine testler geçer.
- Canlı veritabanına dokunulmaz; SQL'i kullanıcı çalıştırır.

## Review Focus

- Süre tam dolduğu an: `deneme_bitis <= now()` pasif sayılır (Görev 1).
- Aynı telefon farklı yazımla (`0555…`, `+90 555…`) ikinci deneme açamaz (Görev 2).
- Dükkân yazımı başarısız olursa yeni açılan hesap silinir, kişi aynı e-postayla yeniden deneyebilir (Görev 2).
- Kayıt başarılı, otomatik giriş başarısız: "Dükkânınız açıldı" denir ve `/giris`'e yönlendirilir, form yeniden gönderilmez (Görev 3).
- Süresi biten dükkânda müşteri tarafı bugünkü gibi çalışır (Görev 1).

---

### Task 1: Veritabanında deneme süresi

**Files:**
- Modify: `supabase/sema.sql` (dukkanlar), `supabase/guvenlik.sql` (`dukkan_aktif_mi`, `dukkan_korunan_alanlar`), `supabase/giris.sql` (`uyeliklerim`)
- Test: `supabase/test/deneme.test.mjs` (yeni; `demo.test.mjs` ve `ortam.mjs` düzeninde)

**Interfaces:**
- Produces: `dukkanlar.deneme_bitis timestamptz null`; `uyeliklerim()` öğelerinde `denemeBitis: string | null` (`iso()` ile).

- [ ] **Step 1: Failing test** — dükkân A için sonuçlar:
  - `deneme_bitis` null → `dukkan_aktif_mi` true
  - `now() + interval '1 minute'` → true; `now()` → false; geçmiş → false
  - geçmişken sahip yazamaz (`abonelik_pasif`), okuyabilir, kayıt sayısı değişmez
  - geçmişken `abonelik.test.mjs`'deki müşteri işlemleri (acil çağrı, mesaj) çalışır
  - sahip `update dukkanlar set deneme_bitis = null` → `korunan_alan`; platform yöneticisi yapabilir
  - `uyeliklerim()` → `denemeBitis` dolu / null
- [ ] **Step 2:** `npm run test:sql` → yeni test FAIL (sütun yok).
- [ ] **Step 3:** `alter table dukkanlar add column if not exists deneme_bitis timestamptz;`; `dukkan_aktif_mi` koşuluna `and (deneme_bitis is null or deneme_bitis > now())`; korunan alanlara `deneme_bitis`; `uyeliklerim`'e `'denemeBitis', iso(d.deneme_bitis)`.
- [ ] **Step 4:** `npm run test:sql` → hepsi PASS.

### Task 2: Dükkân açma (SQL + Edge Function)

**Files:**
- Create: `supabase/deneme.sql`, `supabase/functions/dukkan-ac/index.ts`, `supabase/functions/dukkan-ac/mantik.ts`
- Modify: `supabase/test/ortam.mjs` (dosya sırası: `demo`'dan sonra `deneme`), `supabase/KURULUM.md`
- Test: `supabase/test/deneme.test.mjs`, `tests/dukkanAc.test.ts` (`kendiKaydol.test.ts` düzeninde)

**Interfaces:**
- Consumes: `dukkanlar.deneme_bitis`.
- Produces:
  - SQL (yalnız `service_role`): `deneme_istek_say(p_ip_ozeti text) returns boolean` (4. istek/saat false); `deneme_dukkani_ac(p_kullanici uuid, p_veri jsonb) returns uuid`, anahtarlar `dukkanAdi, adSoyad, telefon, il`; hatalar `telefon_kullanildi`, `gunluk_sinir`.
  - `mantik.ts`: `type DenemeKaydi = { dukkanAdi; adSoyad; telefon; il; eposta; sifre: string }`; `denemeDogrula(girdi: unknown): { kayit: DenemeKaydi } | { hata: string }`; `dukkanAc(girdi: unknown, b: DukkanAcBagimliliklari): Promise<{ durum: number; govde: { tamam?: true; hata?: string } }>`; `interface DukkanAcBagimliliklari { istekSay(): Promise<boolean>; hesapAc(eposta, sifre): Promise<string>; dukkanYaz(kullaniciId, kayit): Promise<void>; hesapSil(kullaniciId): Promise<void> }`.
  - HTTP: `POST /functions/v1/dukkan-ac`, gövde `DenemeKaydi` + `kvkk: boolean` + tuzak `webSitesi`.

- [ ] **Step 1: Failing testler.**
  - SQL: anon/authenticated iki fonksiyonu çağıramaz, iki tabloyu (`deneme_kayitlari`, `deneme_istek_sayaci`) okuyamaz; açılan dükkânda `deneme_bitis` 14 gün sonrası (±1 dk), kod `^[A-Z0-9]{6}$`, üyelik `sahip`, `kasa_gorur`, `ad` dolu; aynı telefon ikinci kez `telefon_kullanildi`; 21. dükkân `gunluk_sinir`; IP'de 3 true, 4. false; SQL dosyası ikinci kez çalışınca veri durur.
  - Vitest: eksik alan `gecersiz_bilgi`; `telefon_gecersiz`; `onay_gerekli`; 7 haneli şifre `sifre_kisa`; `.invalid` ile biten e-posta `eposta_gecersiz`; `0555 000 00 01` ve `+90 555 000 00 01` → `905550000001`; `webSitesi` doluysa 200 ve hiçbir bağımlılık çağrılmaz; `istekSay` false → 429 `cok_deneme`, hesap açılmaz; `hesapAc` `hesap_zaten_var` → 409 `eposta_kayitli`, `hesapSil` çağrılmaz; `dukkanYaz` hatası (`telefon_kullanildi`, `gunluk_sinir`, beklenmeyen) → `hesapSil` çağrılır, durum 409 / 429 / 500 (`sunucu_hatasi`).
- [ ] **Step 2:** `npm run test:sql` ve `npm test -- dukkanAc` → FAIL.
- [ ] **Step 3:** `deneme.sql`: `deneme_kayitlari(telefon text primary key, dukkan_id uuid not null, olusturma timestamptz not null default now())`, sayaç tablosu `demo.sql` düzeninde; `deneme_dukkani_ac` tek `pg_advisory_xact_lock` altında sınırları bakar, çakışan kodda yeniden üretir. RLS açık, `revoke all`.
  `mantik.ts` hiçbir şey içe aktarmaz; telefon kuralı `demo-talebi/mantik.ts` `cepTelefonu` ile aynı (test karşılaştırır). `index.ts` `demo-talebi/index.ts` düzeninde (CORS, anahtar okuma, IP HMAC öneki `deneme:`), `auth.admin.createUser({ email_confirm: true })`, `auth.admin.deleteUser`.
- [ ] **Step 4:** `KURULUM.md`: sıraya `deneme.sql` (`demo.sql` sonrası, `izinler.sql` önce; dosya sayısı 14); `dukkan-ac` yükleme (Enforce JWT kapalı); ücretliye geçirme `update dukkanlar set deneme_bitis = null where kod = '…';`; liste `select ad, kod, telefon, deneme_bitis from dukkanlar where deneme_bitis is not null order by deneme_bitis;`.
- [ ] **Step 5:** `npm run test:sql` ve `npm test` → PASS.

### Task 3: Kayıt sayfası ve tanıtım düğmeleri

**Files:**
- Create: `src/giris/denemeKaydi.ts`, `src/giris/UcretsizDene.tsx`, `tests/ucretsizDene.test.tsx`
- Modify: `src/App.tsx` (`/ucretsiz-dene`, `OturumKapisi` dışında), `src/tanitim/TanitimSayfasi.tsx`, `src/tanitim/bolumler/AcilisSahnesi.tsx`, `src/tanitim/GizlilikSayfasi.tsx`

**Interfaces:**
- Consumes: `denemeDogrula`, HTTP sözleşmesi (Görev 2).
- Produces: `denemeAc(form: DenemeFormu): Promise<{ tamam: true } | { tamam: false; mesaj: string }>` (`demoTalebi.ts` düzeninde).

- [ ] **Step 1: Failing testler:** geçersiz form sunucuya gitmez; `eposta_kayitli` → "Bu e-postayla bir hesap var. Giriş yapın."; `telefon_kullanildi` → "Bu telefonla daha önce deneme açılmış."; `cok_deneme` ve `gunluk_sinir` → "Şu an yeni deneme açılamıyor. Biraz sonra tekrar deneyin."; gönderirken düğme kapalı; başarıda `signInWithPassword` çağrılır ve `/`'a gidilir; giriş başarısızsa "Dükkânınız açıldı. Giriş yapın." ve `/giris` bağlantısı; native uygulamada ve açık oturumda sayfa `/`'a yönlendirir.
- [ ] **Step 2:** `npm test -- ucretsizDene` → FAIL.
- [ ] **Step 3:** Form alanları: dükkân adı, ad soyad, cep telefonu, il, e-posta, şifre, KVKK kutusu (`/gizlilik` bağlantılı), tuzak alan. Görünüm `DemoCekmecesi` alan stilleriyle.
- [ ] **Step 4:** Üst menü, açılış ve kapanışta asıl düğme "14 gün ücretsiz deneyin" → `/ucretsiz-dene`; "Demo isteyin" ikinci (çizgili) düğme olur. `GizlilikSayfasi`: başlık "Gizlilik metni"; deneme kaydı bölümü (toplanan alanlar, amaç: hesabı açmak ve kullandırmak, saklama: hesap silinene kadar, IP özeti).
- [ ] **Step 5:** `npm run typecheck` ve `npm test` → PASS (eski tanıtım testlerinde düğme adı değiştiyse testi güncelle).

### Task 4: Kalan gün şeridi

**Files:**
- Create: `src/domain/deneme.ts`, `src/ui/DenemeSeridi.tsx`, `src/ui/DenemeSeridi.module.css`, `tests/deneme.test.tsx`
- Modify: `src/giris/oturum.ts` (`Uyelik`), `src/App.tsx` (`Kabuk`, iki kabuk için tek yer), `src/data/supabase/rpc.ts`

**Interfaces:**
- Consumes: `denemeBitis` (Görev 1).
- Produces: `Uyelik.denemeBitis?: string | null`; `denemeDurumu(denemeBitis: string | null | undefined, simdi: Date): null | { bitti: boolean; kalanGun: number }` (`kalanGun` yukarı yuvarlanır).

- [ ] **Step 1: Failing testler:** null → null; 14 gün sonrası → `{bitti:false,kalanGun:14}`; 1 saat kala → `kalanGun:1`; tam `simdi` → `{bitti:true,kalanGun:0}`. Şerit: "Deneme: 9 gün kaldı"; bitince "Deneme süreniz bitti. Kayıtlarınız duruyor."; süresiz dükkânda hiçbir şey çizilmez; `ILETISIM` boşsa bağlantı yok, doluysa WhatsApp/telefon bağlantısı.
- [ ] **Step 2:** `npm test -- deneme` → FAIL.
- [ ] **Step 3:** Uygula. `abonelik_pasif` metni: "Aboneliğiniz pasif ya da deneme süreniz bitti. Kayıtları görebilirsiniz ama değiştiremezsiniz."
- [ ] **Step 4:** `npm run typecheck`, `npm test`, `npm run test:sql`, `npm run build` → PASS.
- [ ] **Step 5:** Tarayıcıda `/ucretsiz-dene` ve tanıtım sayfası: geniş ve telefon genişliği, konsol temiz. `PROJE_NOTLARI.md` → Kararlar'a 24.12 satırı (deneme, ödeme ekranı yok, canlıya alma adımları).
