# Tanıtım Sayfası v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Görsel kalite için `impeccable` skill'inin çıtası kullanılır.

**Goal:** Tanıtım sayfasını müşteri tarafını gösteren, canlı ve ayrıntılı bir sayfaya çevirmek; yalnız doğru olanı söyler, yapılmamışları "Yakında" ile gösterir.

**Architecture:** Bütün metin ve örnek veri tek bir içerik dosyasında (`src/tanitim/icerik.ts`) durur ve testlerle doğruluk kuralına bağlanır. Sayfa bölüm bileşenlerine ayrılır (`src/tanitim/bolumler/`); `TanitimSayfasi` yalnız sıralar. Animasyonlar CSS ile; kaydırma hikâyesi `IntersectionObserver` ile; teklif denemesi toplamı `domain/money.ts` → `totals()`.

**Tech Stack:** React 19, CSS Modules + `tokens.css`, Vitest + Testing Library (jsdom). Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-14-tanitim-sayfasi-v2-design.md` (yer/yönlendirme için `2026-12-13-tanitim-sayfasi-design.md` geçerli kalır)

## Global Constraints

- Yeni kod Türkçe isimli; metin Türkçe, sade, kısa; dokunma alanı ≥ `var(--tap)`; renk/ölçü yalnız `tokens.css` değişkenleri; açık + koyu mod.
- Yeni bağımlılık yok. `src/giris/*`, `App.tsx`, `index.html` meta, `iletisim.ts` davranışı değişmez.
- Doğruluk kuralı: yapılmamış özellik "Yakında" etiketsiz görünmez; müşteriye giden şey "WhatsApp mesajı + link"; sayı/puan/yorum/yüzde iddiası yok; gerçek kişi adı yok; plaka `42 ABC 123`.
- `prefers-reduced-motion: reduce` → animasyon yok, sahneler son halinde durağan.
- Para kuruş; toplam `totals()` ile; ekranda hesap yok.
- Commit yalnız kullanıcı izin verirse. Bitti demeden `npm run typecheck` + `npm test`.

## Review Focus

1. Hareket azaltma açık kullanıcı: animasyon dönmez, açılış sahnesi son haliyle ("Onaylandı") okunur — Task 3 testi.
2. Ziyaretçi teklif denemesinde bütün kalemleri kaldırır → toplam `0 ₺`, "Onaylıyorum" pasif; tekrar işaretler → toplam geri gelir — Task 4 testi.
3. "Yakında" olan bir özellik hikâyede/açılışta hazırmış gibi anlatılmaz (ör. "bildirim") — Task 1 içerik testi.
4. Dar telefon (375 px): iki ekran alt alta, yatay kaydırma çubuğu çıkmaz — Task 6 tarayıcı kontrolü.
5. JS'siz/IntersectionObserver'sız ortam: hikâye adımlarının hepsi görünür (gizli başlamaz) — Task 3 testi.

---

### Task 1: İçerik dosyası ve doğruluk testleri

**Files:**
- Create: `src/tanitim/icerik.ts`
- Test: `tests/tanitimIcerik.test.ts`

**Interfaces:**
- Produces:
  - `export type Durum = 'hazir' | 'yakinda'`
  - `export const OZELLIKLER: { baslik: string; metin: string; durum: Durum }[]` — spec'teki 10 hazır + 4 yakında, başlıklar spec'teki sırayla: hazır `'İş emri ve teklif'`, `'Link ile teklif onayı'`, `'Canlı takip linki'`, `'Talep ve randevu'`, `'Veresiye'`, `'Kasa özeti'`, `'Stok ve parçacı'`, `'Fiş ve WhatsApp'`, `'Eski programdan aktarma'`, `'Çalışan ve yetki'`; yakında `'Müşteri uygulaması'`, `'Kampanya ve puan'`, `'Bakım ve muayene hatırlatma'`, `'Ruhsattan araç kaydı'`.
  - `export const HIKAYE: { saat: string; adim: string; usta: string; musteri: string }[]` — 6 adım, `adim` sırası `'Kabul' | 'Teklif' | 'Onay' | 'Tamir' | 'Hazır' | 'Tahsilat'`.
  - `export const KARSILASTIRMA: { defter: string; usta: string }[]` — 3 satır (veresiye, unutulan müşteri, "ne zaman hazır?" telefonu).
  - `export const SSS: { soru: string; cevap: string }[]` — spec'teki 5 soru, cevaplar spec'teki anlamla.
  - `export const ORNEK_TEKLIF: { id: string; ad: string; qty: number; unitPrice: number; vatRate: number }[]` — 3–4 kalem, kuruş (ör. ön balata 1.380 ₺ = `138000`, işçilik, fren hidroliği), KDV 20.
  - `export const ORNEK_ARAC = { plaka: '42 ABC 123', model: 'Fiat Egea' }`

- [ ] **Step 1: Failing test** — `tests/tanitimIcerik.test.ts`:
  - `'hazır ve yakında listeleri spec ile aynı'`: `OZELLIKLER.filter(o => o.durum === 'yakinda').map(o => o.baslik)` toEqual yukarıdaki 4 başlık; hazır olanlar 10.
  - `'hazır metinlerde yakında özelliği yok'`: hazır özellik metinleri + `HIKAYE` usta/müşteri metinlerinin hiçbiri `/bildirim|puan|kampanya|ruhsat/i` içermez.
  - `'iddia yok'`: bütün içerik metinlerinin birleşimi `/%\s?\d|\d\s?%|\d+\s?\+|yıldız/` içermez.
  - `'hikâye altı adım, doğru sırada'`.
  - `'örnek teklif kuruş ve tam sayı'`: her `unitPrice` `Number.isInteger` ve > 0.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/tanitimIcerik.test.ts` → FAIL.
- [ ] **Step 3: Implement** `icerik.ts` (metinleri yaz; kısa, ustanın diliyle).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** (izin varsa): `Tanıtım v2: içerik dosyası ve doğruluk testleri`.

---

### Task 2: Defter teması ve sayfa iskeleti

**Files:**
- Modify: `src/tanitim/TanitimSayfasi.tsx`, `src/tanitim/tanitim.module.css`
- Create: `src/tanitim/bolumler/` (her bölüm bir `.tsx`; ortak stil `tanitim.module.css` ya da bölüm başına `.module.css`)
- Delete: `src/tanitim/TakipMaketi.tsx` (yerine Task 3'teki telefon maketi)
- Modify: `tests/tanitimEkran.test.ts`

**Interfaces:**
- Consumes: Task 1 dışa aktarımları; `ILETISIM`, `demoWhatsAppLinki`, `telefonLinki`.
- Produces: `TanitimSayfasi({ iletisim })` imzası **aynı kalır** (default export dahil). Bölüm sırası: `AcilisSahnesi` → `GunHikayesi` → `TeklifDenemesi` → `Karsilastirma` → `Ozellikler` → `Gecis` → `SikSorulanlar` → alt bilgi. Her bölüm `<section aria-labelledby>` ve bir `<h2>` (açılış `<h1>`).
- `Ozellikler`: `durum === 'yakinda'` kartlarda görünür metin **"Yakında"** etiketi (amber, `--amber`/`--amber-soft`).
- Defter zemini: kareli çizgi `background-image` ile (`--border` rengiyle, düşük opaklık); "kurşun kalem notu" küçük, eğik, `--muted`, `aria-hidden` değil (okunur metin).

- [ ] **Step 1: Testleri güncelle** — `tests/tanitimEkran.test.ts`: `baslik` → `{ level: 1, name: /müşteriniz arabasını telefondan izlesin/i }`; son test yerine `'bütün bölümler ve Yakında etiketleri görünür'`: h2'ler `'Bir araç, bir gün'`, `'Teklifi kendiniz onaylayın'`, `'Kâğıt defter mi, Usta Defteri mi?'`, `'Neler yapabilirsiniz'`, `'Eski programınızdan geçiş'`, `'Sık sorulanlar'`; `getAllByText('Yakında')` uzunluğu 4. Diğer testler (Usta girişi, Android, WhatsApp) aynen kalır.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/tanitimEkran.test.ts` → FAIL.
- [ ] **Step 3: Implement** iskelet, tema, `Karsilastirma`, `Ozellikler`, `Gecis`, `SikSorulanlar` (`<details>`/`<summary>` ile), alt bilgi. Açılış/hikâye/deneme bu adımda başlık + yer tutucu olabilir.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** (izin varsa): `Tanıtım v2: defter teması, karşılaştırma, özellikler, geçiş, SSS`.

---

### Task 3: Açılış sahnesi ve "Bir araç, bir gün"

**Files:**
- Create/Modify: `src/tanitim/bolumler/AcilisSahnesi.tsx`, `src/tanitim/bolumler/GunHikayesi.tsx`, `src/tanitim/bolumler/TelefonMaketi.tsx`, `src/tanitim/bolumler/PanelMaketi.tsx`
- Create: `src/tanitim/hareket.ts`
- Test: `tests/tanitimHareket.test.ts`

**Interfaces:**
- Produces:
  - `export function hareketAzaltilsinMi(): boolean` — `window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false`.
  - `export function useGorundu<T extends Element>(): [ref: RefObject<T | null>, gorundu: boolean]` — `IntersectionObserver` yoksa **ilk değer `true`**; varsa eşik 0.4, bir kez görününce `true` kalır.
  - `TelefonMaketi({ children, etiket }: { children: ReactNode; etiket: string })` — telefon çerçevesi, `role="img"` değil; `aria-label={etiket}` taşıyan `figure`.
- `AcilisSahnesi`: `<h1>Siz işinize bakın, müşteriniz arabasını telefondan izlesin</h1>`, kısa alt metin, "Demo isteyin" (link varsa) + "Nasıl çalışır?" (`#gun-hikayesi`'ne kayar). Sahne 4 kare: `gonder` → `mesaj` (WhatsApp balonu: "Ömer Usta Oto…" **değil**, "Örnek Oto Servis: Teklifiniz hazır, bakmak için dokunun") → `onay` → `yesil`. Kare CSS `animation` ile ~8 sn döngü; `data-kare` özniteliği. Hareket azaltılmışsa döngü yok, `data-kare="yesil"`.
- `GunHikayesi`: `id="gun-hikayesi"`, `HIKAYE`'deki 6 adım; her adım `useGorundu` ile görününce belirir (görünmeden önce `opacity` düşük ama **DOM'da ve okunur**); solda "Usta" kartı, sağda "Müşteri" telefon kartı; adım saatleri (`08:30` gibi) kenarda kalem notu gibi.

- [ ] **Step 1: Failing tests** — `tests/tanitimHareket.test.ts` (jsdom):
  - `'IntersectionObserver yoksa hikâye adımları görünür sayılır'`: `delete (window as any).IntersectionObserver`; `GunHikayesi` render → 6 adımın `adim` başlıkları `getByText` ile var ve hiçbirinde `data-gorundu="false"` yok.
  - `'hareket azaltılmışsa açılış son karede durur'`: `window.matchMedia = vi.fn(() => ({ matches: true }))`; `AcilisSahnesi` render → sahne öğesi `data-kare="yesil"` ve `screen.getByText(/Onaylandı/)`.
  - `'açılış WhatsApp mesajı gösterir, bildirim demez'`: metinde `/WhatsApp|Teklifiniz hazır/` var, `/bildirim/i` yok.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/tanitimHareket.test.ts` → FAIL.
- [ ] **Step 3: Implement** yukarıdaki bileşenler ve `hareket.ts`.
- [ ] **Step 4: Run** → PASS; `npx.cmd vitest run tests/tanitimEkran.test.ts` de PASS.
- [ ] **Step 5: Commit** (izin varsa): `Tanıtım v2: iki ekranlı açılış ve bir araç bir gün hikâyesi`.

---

### Task 4: "Teklifi kendiniz onaylayın" denemesi

**Files:**
- Create: `src/tanitim/bolumler/TeklifDenemesi.tsx`
- Test: `tests/tanitimTeklif.test.ts`

**Interfaces:**
- Consumes: `ORNEK_TEKLIF`, `ORNEK_ARAC` (Task 1); `totals` (`src/domain/money.ts`); `formatMoney` (`src/lib/format.ts`); `Plate`.
- Davranış: telefon maketinde teklif; her kalem bir `checkbox` (etiket = kalem adı, başta hepsi işaretli); altta "Toplam (KDV dahil)" = `formatMoney(totals(seçililer).gross)`; **Onaylıyorum** düğmesi seçili yoksa `disabled`; basınca maket "Onaylandı ✓" durumuna geçer ve "Usta ekranında da yeşile döndü" notu çıkar; **Baştan al** ilk duruma döndürür. Hiçbir ağ isteği yok.

- [ ] **Step 1: Failing tests:**
  - `'başlangıç toplamı bütün kalemlerin totals().gross değeri'`: ekrandaki toplam metni `formatMoney(totals(ORNEK_TEKLIF).gross)` içerir.
  - `'kalem kaldırınca toplam düşer'`: ilk kutuyu tıkla → toplam `formatMoney(totals(ORNEK_TEKLIF.slice(1)).gross)`.
  - `'hepsi kaldırılınca 0 ve onay pasif'`: bütün kutular tıklanır → toplam `formatMoney(0)`, Onaylıyorum `disabled`.
  - `'onay ve baştan al'`: Onaylıyorum → `getByText(/Onaylandı/)`; Baştan al → kutular yine işaretli, toplam başlangıçta.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/tanitimTeklif.test.ts` → FAIL.
- [ ] **Step 3: Implement** `TeklifDenemesi`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** (izin varsa): `Tanıtım v2: teklif onay denemesi`.

---

### Task 5: Paket ve tam doğrulama

- [ ] **Step 1:** `npm run typecheck` ve `npm test` → hepsi geçer.
- [ ] **Step 2:** `npm run build` → geçer; tanıtım ayrı parça olarak kalır (`dist/assets/` altında `TanitimSayfasi-*.js`), ana paket büyümez (öncekiyle karşılaştır, ±%2).

### Task 6: Tarayıcı kontrolü (Claude yapar)

- [ ] `preview_start usta-defteri-app`, oturumsuz `/`: açık + koyu; 375 px + masaüstü; açılış animasyonu döner; hikâye kaydırınca açılır; teklif denemesi çalışır; SSS açılır; yatay kaydırma yok; konsol temiz; hareket azaltma (DevTools emülasyonu ya da `matchMedia` testi) sahneyi durdurur. Ekran görüntüleri kullanıcıya.
- [ ] `PROJE_NOTLARI.md` Kararlar'a: `- **14.12.2026** — Tanıtım sayfası v2: iki ekranlı açılış, "bir araç bir gün", teklif denemesi; yapılmamış özellikler "Yakında" etiketiyle (doğruluk kuralı \`src/tanitim/icerik.ts\` testlerinde).`
