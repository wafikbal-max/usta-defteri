# Eksik Bilgi Uyarısı ve Doldurma — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eski programdan aktarılan (ve elle eksik girilen) müşteri ve araç kartlarındaki eksikleri panel gösterir; usta müşteri dükkândayken tek dokunuşla doldurur.

**Architecture:** Eksik alan kuralı `src/domain/eksikBilgi.ts`'de saf fonksiyon. Arayüzde iki parça: amber `EksikRozeti` ve yalnız eksik alanları soran `EksikDoldurSheet`. Bunlar müşteri detayında, araç detayında ve iş emri ekranında kullanılır. Müşteri listesinde rozet ve "Eksik bilgili" süzgeci var; süzgeç sunucuda çalışır (`musteri_ozetleri`).

**Tech Stack:** React 19 + TypeScript, Vitest + Testing Library, Supabase SQL (PGlite testleri), Dexie (demo).

**Spec:** `docs/superpowers/plans/2026-12-06-plan-progratik-aktarma.md` → Görev 3; `PROJE_NOTLARI.md` → 06.12.2026 "Eksik bilgili müşteriler olduğu gibi alınır" ve 09.12.2026 "iki tur" kararları. Ayrı bir tasarım belgesi yok; aşağıdaki "Kararlar" bölümü bu planın bağlayıcı kısmıdır.

## Kararlar (bu planda alınan)

1. **Eksik sayılanlar.** Müşteride: `ad` (boş ya da `Adsız müşteri` ile başlıyor), `kvkk` (`kvkkConsentAt` yok). Araçta: `marka`, `model`, `yil`, `km`, `muayene` (`inspectionUntil`), `sigorta` (`insuranceUntil`). Kasko, vites, renk, şasi ve benzerleri eksik **sayılmaz**: isteğe bağlıdır.
2. **Öncelik sırası:** `kvkk` → `ad` → `muayene` → `sigorta` → `marka` → `model` → `yil` → `km`.
3. **Listede KVKK gösterilmez.** Hemen her müşteride KVKK rızası yok; listede gösterilirse her satırda rozet çıkar ve uyarı anlamsızlaşır. Listedeki rozet ve "Eksik bilgili" süzgeci yalnız `ad` eksiğine bakar (2. turda `telefon` da eklenecek). KVKK eksiği detayda ve iş emrinde görünür.
4. **İş emrinde en çok 2 soru.** Teslim edilmemiş iş emrinde, öncelik sırasına göre en çok 2 eksik sorulur. "Sonra" denince kart o iş emri için oturum boyunca (`sessionStorage`) gizlenir. İş hiçbir zaman durmaz.
5. **Boş bırakılan alan hiçbir şeyi silmez.** Doldurma ekranında boş bırakılan alan yazılmaz; işaretlenmeyen KVKK kutusu yazılmaz.
6. **KVKK kutusu** "Müşteri onay verdi" diye yazar; altında "Müşteriye sorun, onay verirse işaretleyin." açıklaması bulunur. İşaretlenince o anın tarihi yazılır (mevcut `MusteriFormu` davranışı).
7. Müşterinin bilgileri davet linkiyle kendisinin tamamlaması ve ruhsattan okuma **bu planın dışındadır**.

## Global Constraints

- Yeni kod Türkçe isimli; eski dosyada o dosyanın düzenine uy (AGENTS.md).
- Renk ve ölçü yalnız `src/styles/tokens.css` değişkenleriyle; amber = `--amber` / `--amber-soft`. Açık ve koyu modda çalışır.
- Dokunma alanı en az `--tap` (44px). Metinler kısa: "Eksik: Ad, KVKK rızası", "Eksikleri doldur", "Sonra".
- Ekranda kural yazılmaz; eksik hesabı yalnız `src/domain/eksikBilgi.ts`'de.
- Veri yalnız `repo` üzerinden (`repo.updateCustomer(id, Partial<CustomerInput>)`, `repo.updateVehicle(id, VehiclePatch)`).
- Canlı veritabanı değişikliği SQL dosyasında; kullanıcı SQL Editor'de çalıştırır. RLS gevşemez.
- Test verisinde gerçek ad, telefon ya da plaka kullanılmaz.
- Bitti demeden önce `npm run typecheck`, `npm test` ve `npm --prefix supabase/test test`.

## Review Focus

1. Ustanın gerçekten "Adsız" diye başlayan bir adı yoktur, ama `Adsız müşteri` öneki **yalnız baştan** ve büyük/küçük harfe duyarlı eşleşmeli. Örneğin "Ali Adsız müşteri" eksik sayılmaz. (Görev 1 testi)
2. Aktarımdan gelen araçta `brand` / `model` `''` (boş metin) gelir, `undefined` gelmez; ikisi de eksik sayılmalı. (Görev 1 testi)
3. Doldurma ekranında hatalı yıl (`20`) ya da km girilirse repo hatası gösterilir ve ekran açık kalır; başka alan silinmez. (Görev 2 testi)
4. Müşterinin şu an aracı yoksa iş emri kartı yalnız müşteri eksiklerini sorar ve çökmez. (Görev 4 testi)
5. Teslim edilmiş iş emrinde kart çıkmaz; "Sonra" sonrası sayfa yenilense de aynı oturumda çıkmaz. (Görev 4 testi)

---

### Görev 1: Eksik bilgi kuralı (domain)

**Files:**
- Create: `src/domain/eksikBilgi.ts`
- Modify: `src/domain/progratik.ts` (sabit `Adsız müşteri` metni yerine `ADSIZ_ONEKI`)
- Test: `tests/eksikBilgi.test.ts`

**Interfaces:**
- Produces:
  - `export const ADSIZ_ONEKI = 'Adsız müşteri'`
  - `export type MusteriEksigi = 'ad' | 'kvkk'`
  - `export type AracEksigi = 'marka' | 'model' | 'yil' | 'km' | 'muayene' | 'sigorta'`
  - `export type Eksik = MusteriEksigi | AracEksigi`
  - `export const EKSIK_ETIKETI: Record<Eksik, string>` = `{ ad: 'Ad', kvkk: 'KVKK rızası', marka: 'Marka', model: 'Model', yil: 'Yıl', km: 'Km', muayene: 'Muayene tarihi', sigorta: 'Sigorta tarihi' }`
  - `export function musteriEksikleri(c: Customer): MusteriEksigi[]` (öncelik sırasıyla)
  - `export function listedeGorunenEksikler(c: Customer): MusteriEksigi[]` (yalnız `ad`; Karar 3)
  - `export function aracEksikleri(v: Vehicle): AracEksigi[]` (öncelik sırasıyla)
  - `export function eksikOzeti(eksikler: Eksik[], enFazla = 3): string`: `''` | `'Eksik: Ad, KVKK rızası'` | 3'ten fazlaysa `'Eksik: KVKK rızası, Ad, Muayene tarihi +2'`
  - `export function isEmrindeSorulacaklar(c: Customer, v: Vehicle | null): { musteri: MusteriEksigi[]; arac: AracEksigi[] }`: birleşik öncelik sırasıyla toplam en çok 2 (Karar 2, 4)
  - `export type EksikFormu = Partial<Record<'ad' | 'marka' | 'model' | 'yil' | 'km' | 'muayene' | 'sigorta', string>> & { kvkk?: boolean }`
  - `export function eksikKaydi(f: EksikFormu, simdi: string): { musteri: Partial<CustomerInput>; arac: VehiclePatch }`: yalnız dolu alanlar (kırpılmış); `kvkk: true` → `kvkkConsentAt: simdi`; `yil` ve `km` rakama çevrilir (`'2015'` → `2015`, `'120.000'` → `120000`); boş → anahtar hiç yok (Karar 5). Alan eşlemesi: `ad→name`, `marka→brand`, `model→model`, `yil→year`, `km→km`, `muayene→inspectionUntil`, `sigorta→insuranceUntil`.

- [ ] **Step 1: Write the failing tests** (`tests/eksikBilgi.test.ts`, uydurulmuş `Customer` / `Vehicle` yardımcılarıyla)
  - `musteriEksikleri`: `ad: 'Adsız müşteri – 42AA103'` ve KVKK yok → `['kvkk', 'ad']`; `name: '  '` → `ad` içerir; `name: 'Ali Adsız müşteri'` → `ad` içermez; `kvkkConsentAt` dolu ve adı düzgün → `[]`.
  - `listedeGorunenEksikler`: KVKK yok ama ad düzgün → `[]`; adsız → `['ad']`.
  - `aracEksikleri`: `brand: ''`, `model: ''`, `year`, `km`, `inspectionUntil`, `insuranceUntil` yok → `['muayene', 'sigorta', 'marka', 'model', 'yil', 'km']`; hepsi dolu → `[]`; `cascoUntil` yok tek başına → `[]`.
  - `eksikOzeti([])` → `''`; `eksikOzeti(['kvkk','ad'])` → `'Eksik: KVKK rızası, Ad'`; 5 eksikle → `'Eksik: KVKK rızası, Ad, Muayene tarihi +2'`.
  - `isEmrindeSorulacaklar`: adsız + KVKK yok + muayenesiz araç → `{ musteri: ['kvkk','ad'], arac: [] }`; KVKK var, ad düzgün, araçta muayene, sigorta ve yıl eksik → `{ musteri: [], arac: ['muayene','sigorta'] }`; `v = null` → `arac: []`.
  - `eksikKaydi({ ad: ' Veli Demo ', kvkk: true, yil: '2015', km: '120.000', muayene: '' }, '2026-12-09T10:00:00.000Z')` → `{ musteri: { name: 'Veli Demo', kvkkConsentAt: '2026-12-09T10:00:00.000Z' }, arac: { year: 2015, km: 120000 } }`; `eksikKaydi({ kvkk: false, marka: '' }, …)` → `{ musteri: {}, arac: {} }`.

- [ ] **Step 2: Run to verify it fails**

Run: `npx.cmd vitest run tests/eksikBilgi.test.ts`
Expected: FAIL, `Cannot find module '../src/domain/eksikBilgi'`

- [ ] **Step 3: Implement `src/domain/eksikBilgi.ts`** with the interfaces above. A single `ONCELIK: Eksik[]` array sets the order for every list. In `progratik.ts`, build the placeholder name with `${ADSIZ_ONEKI}`.

- [ ] **Step 4: Run to verify it passes**

Run: `npx.cmd vitest run tests/eksikBilgi.test.ts tests/progratik.test.ts`
Expected: PASS (progratik testindeki `'Adsız müşteri – 42AA103'` değişmeden geçer)

- [ ] **Step 5: Commit**

```bash
git add src/domain/eksikBilgi.ts src/domain/progratik.ts tests/eksikBilgi.test.ts
git commit -m "Eksik bilgi: müşteri ve araç için eksik alan kuralı (domain)"
```

### Görev 2: Rozet ve doldurma ekranı (ortak bileşenler)

**Files:**
- Create: `src/panel/EksikBilgi.tsx` (`EksikRozeti`, `EksikDoldurSheet`)
- Modify: `src/panel/panel.module.css` (`.eksikRozeti`: `--amber-soft` zemin, `--amber` yazı, mevcut `.uyari` ile aynı köşe ve boşluk değişkenleri)
- Test: `tests/eksikEkran.test.ts`

**Interfaces:**
- Consumes: Görev 1'deki `Eksik`, `EKSIK_ETIKETI`, `eksikOzeti`, `EksikFormu`, `eksikKaydi`.
- Produces:
  - `EksikRozeti({ eksikler }: { eksikler: Eksik[] })`: boşsa `null`; değilse `<span className={s.eksikRozeti}>{eksikOzeti(eksikler)}</span>`.
  - `EksikDoldurSheet({ open, onClose, musteri, arac, musteriEksikleri, aracEksikleri, onKaydedildi }: { open: boolean; onClose: () => void; musteri: Customer; arac: Vehicle | null; musteriEksikleri: MusteriEksigi[]; aracEksikleri: AracEksigi[]; onKaydedildi?: () => void })`
    - Başlık: "Eksikleri doldur"; araç varsa alt başlıkta plaka.
    - Her eksik için tek alan, öncelik sırasıyla: `ad` → TextInput "Ad soyad" (boş başlar, yer tutucu "Müşterinin adı"); `kvkk` → CheckRow "Müşteri KVKK onayı verdi" + açıklama (Karar 6); `marka`/`model` → TextInput; `yil` → `inputMode="numeric"`; `km` → `inputMode="numeric"`; `muayene`/`sigorta` → `type="date"`.
    - Kaydet: `eksikKaydi(form, new Date().toISOString())`. Boş olmayan `musteri` → `repo.updateCustomer(musteri.id, …)`; boş olmayan `arac` → `repo.updateVehicle(arac.id, …)`. İkisi `useAction` içinde. Başarıda `onKaydedildi?.()` + `onClose()`; hatada ekran açık kalır. İkisi de boşsa yalnız kapanır.

- [ ] **Step 1: Write the failing tests** (`tests/eksikEkran.test.ts`; `tests/musteriFormu.test.ts`'teki repo taklidi düzenini izle)
  - `EksikRozeti eksikler=[]` hiçbir şey çizmez; `['kvkk','ad']` → "Eksik: KVKK rızası, Ad" metni.
  - `EksikDoldurSheet`'te musteriEksikleri `['ad']` ve aracEksikleri `['muayene']` iken yalnız "Ad soyad" ve "Muayene tarihi" alanları görünür; "Marka" alanı yoktur.
  - Yalnız ad yazılıp Kaydet → `updateCustomer` bir kez `{ name: 'Veli Demo' }` ile çağrılır, `updateVehicle` çağrılmaz.
  - Hiçbir şey girmeden Kaydet → iki repo fonksiyonu da çağrılmaz, ekran kapanır.
  - `updateVehicle` `RepoError('Yıl hatalı.')` fırlatınca → hata görünür, `onClose` çağrılmaz (Review Focus 3).

- [ ] **Step 2: Run to verify it fails**

Run: `npx.cmd vitest run tests/eksikEkran.test.ts`
Expected: FAIL, modül yok

- [ ] **Step 3: Implement `src/panel/EksikBilgi.tsx` and the CSS class**

- [ ] **Step 4: Run to verify it passes**

Run: `npx.cmd vitest run tests/eksikEkran.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/panel/EksikBilgi.tsx src/panel/panel.module.css tests/eksikEkran.test.ts
git commit -m "Eksik bilgi: amber rozet ve yalnız eksikleri soran doldurma ekranı"
```

### Görev 3: Müşteri ve araç detayında gösterme

**Files:**
- Modify: `src/panel/MusteriDetaySayfasi.tsx`
- Modify: `src/screens/vehicles/VehicleDetailScreen.tsx`
- Test: `tests/eksikEkran.test.ts` (aynı dosyaya ek)

**Interfaces:**
- Consumes: `musteriEksikleri`, `aracEksikleri` (Görev 1); `EksikRozeti`, `EksikDoldurSheet` (Görev 2).

- [ ] **Step 1: Write the failing tests**
  - Müşteri detayı (taklit `getCustomerDetail`: adsız, KVKK yok, şu anki bir aracında muayene eksik): sol kartın en üstünde "Eksik bilgiler" kartı çıkar. Kartta müşteri satırı "Eksik: KVKK rızası, Ad" ve araç satırı plaka + "Eksik: Muayene tarihi" yazar. Her satırda "Doldur" düğmesi var. Müşteri satırının düğmesi `EksikDoldurSheet`'i `arac={null}` ile, araç satırının düğmesi o araçla ve `musteriEksikleri=[]` ile açar.
  - Eksiği olmayan müşteri ve araçlarda kart hiç çıkmaz.
  - "Araçlar" sekmesinde eksik araç satırında `EksikRozeti` çıkar. Devredilmiş (`current: false`) araçlar hesaba katılmaz.
  - Araç detayında eksik araç için plakanın altında rozet ve "Eksikleri doldur" düğmesi çıkar. Düğme `EksikDoldurSheet`'i `musteri=owner`, `musteriEksikleri=musteriEksikleri(owner)` ve `aracEksikleri=aracEksikleri(vehicle)` ile açar. Sahibi yoksa düğme çıkmaz.

- [ ] **Step 2: Run to verify it fails**

Run: `npx.cmd vitest run tests/eksikEkran.test.ts`
Expected: FAIL, "Eksik bilgiler" bulunamadı

- [ ] **Step 3: Implement.** No manual refresh is needed: `useQuery` re-runs on its own after a write through `repo.subscribe`, and the card disappears.

- [ ] **Step 4: Run to verify it passes**

Run: `npx.cmd vitest run tests/eksikEkran.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/panel/MusteriDetaySayfasi.tsx src/screens/vehicles/VehicleDetailScreen.tsx tests/eksikEkran.test.ts
git commit -m "Eksik bilgi: müşteri ve araç detayında eksikler kartı ve doldurma düğmesi"
```

### Görev 4: İş emri açıkken kısa soru

**Files:**
- Modify: `src/screens/workOrders/WorkOrderDetailScreen.tsx` (küçük bir `EksikSoruKarti` bileşeni `src/panel/EksikBilgi.tsx`'e eklenir, ekran yalnız çağırır)
- Test: `tests/eksikEkran.test.ts` (ek)

**Interfaces:**
- Consumes: `isEmrindeSorulacaklar`, `EksikDoldurSheet`.
- Produces: `EksikSoruKarti({ isEmriId, musteri, arac }: { isEmriId: string; musteri: Customer; arac: Vehicle | null })`. Sorulacak yoksa ya da `sessionStorage['eksikSonra:' + isEmriId] === '1'` ise `null` döner.
  - Amber kart: "Müşteri buradayken: KVKK rızası, Ad" + "Doldur" (ana düğme) + "Sonra" (ghost). İki düğme de `--tap` yüksekliğinde.
  - "Sonra" → sessionStorage'a yazar ve gizler. "Doldur" → `EksikDoldurSheet` yalnız sorulan (en çok 2) eksikle açılır.

- [ ] **Step 1: Write the failing tests**
  - `status: 'serviste'` iş emri, adsız ve KVKK'sız müşteri, muayenesiz araç → kartta yalnız "KVKK rızası, Ad" yazar (2 sınırı).
  - `status: 'teslim'` → kart yok.
  - "Sonra" → kart kaybolur; bileşen yeniden çizilince de çıkmaz (aynı `isEmriId`); başka bir `isEmriId` ile çıkar.
  - `arac = null` ve KVKK eksik → kart yalnız "KVKK rızası" sorar, çökmez (Review Focus 4).
  - Her test `sessionStorage.clear()` ile başlar.

- [ ] **Step 2: Run to verify it fails**

Run: `npx.cmd vitest run tests/eksikEkran.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement.** In `WorkOrderDetailScreen`, place it right below the status bar when `d.workOrder.status !== 'teslim'`, as `<EksikSoruKarti isEmriId={d.workOrder.id} musteri={d.customer} arac={d.vehicle} />`. The screen refreshes itself after a save (`repo.subscribe`).

- [ ] **Step 4: Run to verify it passes**

Run: `npx.cmd vitest run tests/eksikEkran.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/panel/EksikBilgi.tsx src/screens/workOrders/WorkOrderDetailScreen.tsx tests/eksikEkran.test.ts
git commit -m "Eksik bilgi: iş emri açıkken en önemli iki eksik soruluyor (Sonra ile geçilebilir)"
```

### Görev 5: Müşteri listesinde rozet ve "Eksik bilgili" süzgeci

**Files:**
- Modify: `src/data/types.ts` (`CustomerQuery.filter?: 'tumu' | 'borclu' | 'eksik'`)
- Modify: `supabase/panel.sql` → `musteri_ozetleri` (yorum satırı + `v_eksik`)
- Modify: `src/data/dexie/dexieRepo.ts` → `listCustomerSummaries`
- Modify: `src/panel/MusterilerSayfasi.tsx`
- Modify: `PROJE_NOTLARI.md` (karar satırı + "Sıradaki iş" 8. maddeye canlıya alma notu)
- Test: `supabase/test/panel.test.mjs`, `tests/repo.test.ts` (dexie), `tests/eksikEkran.test.ts`

**Interfaces:**
- Consumes: `listedeGorunenEksikler`, `ADSIZ_ONEKI` (Görev 1); `EksikRozeti` (Görev 2).
- SQL: `v_eksik boolean := coalesce(p_sorgu->>'filter', 'tumu') = 'eksik';` ve `and (not v_eksik or btrim(m2.ad) = '' or m2.ad like 'Adsız müşteri%')`. Önek SQL'de sabit metindir; `ADSIZ_ONEKI` ile aynı olduğunu PGlite testi gösterir. Yetki ve RLS değişmez. `izinler.sql` değişmez, çünkü fonksiyonun imzası aynı.

- [ ] **Step 1: Write the failing tests**
  - PGlite (`panel.test.mjs`): A dükkânında `Adsız müşteri – 42AA103`, `Ali Adsız müşteri` ve `Demo Müşteri` var. `filter: 'eksik'` yalnız ilkini döner. `filter: 'tumu'` üçünü döner. B sahibi `filter: 'eksik'` ile A'yı çağırınca `yetki_yok` alır.
  - Dexie (`repo.test.ts`): aynı üç müşteriyle `filter: 'eksik'` yalnız ilkini döner.
  - Ekran: listede adsız müşteri satırında "Eksik: Ad" rozeti çıkar, KVKK'sız ama adı düzgün müşteride rozet çıkmaz (Karar 3). "Eksik bilgili" çipine basınca `listCustomerSummaries` `filter: 'eksik'` ile çağrılır.

- [ ] **Step 2: Run to verify it fails**

Run: `npm --prefix supabase/test test` ve `npx.cmd vitest run tests/repo.test.ts tests/eksikEkran.test.ts`
Expected: yeni testler FAIL, eski testler PASS

- [ ] **Step 3: Implement.** Third chip: `['eksik', 'Eksik bilgili']`. The badge goes under the name with `<EksikRozeti eksikler={listedeGorunenEksikler(r.customer)} />`.

- [ ] **Step 4: Run the whole suite**

Run: `npm run typecheck` → `npm test` → `npm --prefix supabase/test test`
Expected: hepsi PASS

- [ ] **Step 5: Update PROJE_NOTLARI and commit**

`PROJE_NOTLARI.md` kararlar bölümüne bir satır eklenir: "09.12.2026 — Eksik bilgi uyarısı: listede yalnız ad (KVKK herkeste eksik olduğu için listede yok), iş emrinde en çok 2 soru, boş alan silmez." "Sıradaki iş" 8. maddeye "canlıya: `panel.sql` yeniden çalıştırılır" yazılır.

```bash
git add src/data/types.ts supabase/panel.sql src/data/dexie/dexieRepo.ts src/panel/MusterilerSayfasi.tsx supabase/test/panel.test.mjs tests/repo.test.ts tests/eksikEkran.test.ts PROJE_NOTLARI.md
git commit -m "Müşteriler: eksik bilgi rozeti ve 'Eksik bilgili' süzgeci"
```

> Not: `PROJE_NOTLARI.md`'de başka oturumların commit'lenmemiş değişiklikleri olabilir. Commit'ten önce `git diff PROJE_NOTLARI.md`'ye bakılır. Başkasının satırı varsa dosya bu commit'e alınmaz ve kullanıcıya söylenir (etkileşimli `git add -p` bu ortamda çalışmaz).

## Canlıya alma

Yalnız `supabase/panel.sql` değişir: SQL Editor'de yeniden çalıştırılır, ardından `izinler.sql`. Web paneli Cloudflare Pages'e push ile gider.
