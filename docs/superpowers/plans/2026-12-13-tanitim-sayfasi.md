# Tanıtım Sayfası Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** wafextr.xyz'yi giriş yapmadan açan web ziyaretçisine Usta Defteri'ni tanıtan bir sayfa göstermek; panel, takip linkleri ve Android uygulaması değişmeden kalır.

**Architecture:** Oturum kapısının `girissiz` dalı, yeni `GirissizEkran` bileşenine devredilir. Bu bileşen saf bir karar fonksiyonuna sorar (web mi, adres `/` mi, oturum hatası/uyarı var mı) ve ya tembel yüklenen `TanitimSayfasi`'nı ya da bugünkü `GirisEkrani`'nı çizer. İletişim bilgileri tek bir ayar dosyasında yer tutucu olarak durur. Paylaşım önizlemesi `index.html` meta etiketleriyle verilir.

**Tech Stack:** React 19, react-router-dom 7, CSS Modules + `src/styles/tokens.css`, Capacitor (`isNativePlatform`), Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-13-tanitim-sayfasi-design.md`

## Global Constraints

- Yeni kod Türkçe isimli; arayüz metni Türkçe, sade, kısa. Dokunma alanı en az `var(--tap)`.
- Renk/ölçü elle yazılmaz: `tokens.css` değişkenleri (`--blue`, `--surface`, `--text`, `--muted`, `--radius`, `--shadow`, `--font-display`…). Açık ve koyu modda çalışır.
- Yeni bağımlılık eklenmez.
- Gerçek kişisel veri yok: örnek plaka `42 ABC 123`, örnek müşteri/araç uydurma. Vergi levhasından bilgi alınmaz.
- `/takip/…`, `/calisan-katil`, panel adresleri, `vite.config.ts` workbox ayarı, `capacitor.config.ts`, `public/_redirects` değişmez.
- Fiyat bölümü yok. Demo isteği WhatsApp'a gider; form/veritabanı yok.
- **Commit adımları yalnız kullanıcı commit'e izin verdiyse** çalışır (AGENTS.md: istemeden commit yok). Mesajlar Türkçe.
- Bitti demeden: `npm run typecheck` ve `npm test` geçer.

## Review Focus

1. Giriş yapmış usta `/` açınca Bugün'ü görür, tanıtımı değil — Task 3 testi (`GirissizEkran` yalnız `girissiz` durumda çizilir; Task 4 bağlantısı `OturumKapisi`'nın diğer dallarına dokunmaz).
2. Oturum açık ama yüklenemedi (`oturumVar`) ya da uyarı var ("Bu hesap bir dükkâna bağlı değil") → `/`'de bile giriş ekranı — Task 1 ve Task 3 testleri.
3. Android uygulaması hiçbir adreste tanıtım göstermez — Task 1 (`yerelUygulama: true`) ve Task 3 (Capacitor taklidi) testleri.
4. Giriş yapmamış biri `/is-emirleri` gibi iç adresi ya da `/giris`'i açar → giriş ekranı — Task 1 testleri.
5. İletişim bilgisi doldurulmamışken WhatsApp düğmesi bozuk link açmaz (gizli) — Task 2 ve Task 3 testleri.

---

### Task 1: Tanıtım mı, giriş mi kararı

**Files:**
- Create: `src/giris/tanitimKarari.ts`
- Test: `tests/tanitimKarari.test.ts`

**Interfaces:**
- Produces: `export function tanitimGosterilsinMi(d: { yerelUygulama: boolean; yol: string; oturumVar?: boolean; uyari?: string }): boolean`

- [ ] **Step 1: Write the failing test** — `tests/tanitimKarari.test.ts` (node ortamı):

```ts
import { describe, expect, it } from 'vitest';
import { tanitimGosterilsinMi } from '../src/giris/tanitimKarari';

const web = { yerelUygulama: false };
describe('tanitimGosterilsinMi', () => {
  it('web, kök adres, oturum yok → tanıtım', () => expect(tanitimGosterilsinMi({ ...web, yol: '/' })).toBe(true));
  it('Android uygulaması → asla', () => expect(tanitimGosterilsinMi({ yerelUygulama: true, yol: '/' })).toBe(false));
  it('iç adres → giriş', () => expect(tanitimGosterilsinMi({ ...web, yol: '/is-emirleri' })).toBe(false));
  it('/giris → giriş', () => expect(tanitimGosterilsinMi({ ...web, yol: '/giris' })).toBe(false));
  it('oturum açık ama yüklenemedi → giriş', () => expect(tanitimGosterilsinMi({ ...web, yol: '/', oturumVar: true })).toBe(false));
  it('uyarı var → giriş', () => expect(tanitimGosterilsinMi({ ...web, yol: '/', uyari: 'Bu hesap bir dükkâna bağlı değil' })).toBe(false));
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/tanitimKarari.test.ts` → FAIL (modül yok).
- [ ] **Step 3: Implement** `tanitimGosterilsinMi` — yalnız `!yerelUygulama && yol === '/' && !oturumVar && !uyari` iken `true`.
- [ ] **Step 4: Run** aynı komut → PASS (6 test).
- [ ] **Step 5: Commit** (izin varsa): `Tanıtım: tanıtım/giriş kararı fonksiyonu`.

---

### Task 2: İletişim ayarı

**Files:**
- Create: `src/tanitim/iletisim.ts`
- Test: `tests/tanitimIletisim.test.ts`

**Interfaces:**
- Produces:
  - `export interface Iletisim { sirketAdi: string; whatsapp: string; telefon: string; eposta: string }` — telefonlar `90…` biçiminde rakam, boş = yok.
  - `export const ILETISIM: Iletisim` — **yer tutucu**: `sirketAdi: 'Usta Defteri'`, diğerleri `''`. Dosyanın başında "Kullanıcı gerçek bilgileri verince doldurulur" yorumu.
  - `export function demoWhatsAppLinki(i: Iletisim): string | null` — `whatsapp` boşsa `null`; değilse `https://wa.me/<numara>?text=<encodeURIComponent('Merhaba, Usta Defteri için demo istiyorum.')>`.
  - `export function telefonLinki(i: Iletisim): string | null` — boşsa `null`, değilse `tel:+<numara>`.

- [ ] **Step 1: Write the failing test:**

```ts
import { describe, expect, it } from 'vitest';
import { demoWhatsAppLinki, telefonLinki, ILETISIM } from '../src/tanitim/iletisim';

const dolu = { sirketAdi: 'Örnek Yazılım', whatsapp: '905550000000', telefon: '905550000000', eposta: 'iletisim@ornek.test' };
describe('iletişim', () => {
  it('numara boşsa link yok', () => {
    expect(demoWhatsAppLinki({ ...dolu, whatsapp: '' })).toBeNull();
    expect(telefonLinki({ ...dolu, telefon: '' })).toBeNull();
  });
  it('WhatsApp linki hazır mesajla', () =>
    expect(demoWhatsAppLinki(dolu)).toBe('https://wa.me/905550000000?text=Merhaba%2C%20Usta%20Defteri%20i%C3%A7in%20demo%20istiyorum.'));
  it('telefon linki', () => expect(telefonLinki(dolu)).toBe('tel:+905550000000'));
  it('varsayılan ayar yer tutucu (gerçek numara yok)', () => expect(ILETISIM.whatsapp).toBe(''));
});
```

- [ ] **Step 2: Run** `npx.cmd vitest run tests/tanitimIletisim.test.ts` → FAIL.
- [ ] **Step 3: Implement** yukarıdaki imzalar.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** (izin varsa): `Tanıtım: iletişim ayarı (yer tutucu)`.

> Not: Son test, kullanıcı gerçek numarayı verince silinir/güncellenir.

---

### Task 3: Tanıtım sayfası ve `GirissizEkran`

**Files:**
- Create: `src/tanitim/TanitimSayfasi.tsx`, `src/tanitim/tanitim.module.css`, `src/tanitim/TakipMaketi.tsx`
- Create: `src/giris/GirissizEkran.tsx`
- Test: `tests/tanitimEkran.test.ts` (jsdom)

**Interfaces:**
- Consumes: `tanitimGosterilsinMi` (Task 1); `ILETISIM`, `Iletisim`, `demoWhatsAppLinki`, `telefonLinki` (Task 2); mevcut `Button`, `WhatsAppIcon` (`src/ui/Button.tsx`), `Plate` (`src/ui/Plate.tsx`), `GirisEkrani`.
- Produces:
  - `export function TanitimSayfasi({ iletisim = ILETISIM }: { iletisim?: Iletisim }): JSX.Element` — **default export de** verilir (tembel yükleme için).
  - `export function GirissizEkran({ uyari, oturumVar }: { uyari?: string; oturumVar?: boolean }): JSX.Element` — `useLocation().pathname` ve `Capacitor.isNativePlatform()` ile kararı sorar; `true` ise `lazy(() => import('../tanitim/TanitimSayfasi'))` + `Suspense` (yedek: boş `div`), değilse `<GirisEkrani uyari oturumVar />`.

**Sayfa içeriği (metinler sabit, tasarımdaki gibi):**
1. Üst şerit (`<header>`): "Usta Defteri" (logo `/icon.svg` + ad) · sağda `Usta girişi` düğmesi → `navigate('/giris')`.
2. `<h1>` "Dükkânınızın defteri, müşterinize kendi uygulamanız" · alt metin "İş emri, veresiye, stok ve kasa tek yerde. Müşteriniz arabasının durumunu telefonundan görür." · `Demo isteyin` (variant `whatsapp`, `<a href>` olarak; link `null` ise **gösterilmez**).
3. `<h2>` "Neler yapabilirsiniz" — dört kart: "İş emri ve teklif", "Veresiye ve kasa", "Stok ve parçacı", "Müşteri uygulaması" (her biri tek cümle açıklama).
4. `<h2>` "Müşteriniz arabasını takip eder" — kısa metin + `<TakipMaketi />`: telefon çerçevesinde örnek takip kartı (`Plate` ile `42 ABC 123`, "Fiat Egea", durum "Tamir ediliyor" ilerleme çubuğu, "Teklif onaylandı"). Veri çekmez; `aria-label="Örnek takip ekranı"`.
5. `<h2>` "Nasıl başlanır" — üç adım: "Görüşelim", "Eski kayıtlarınızı aktaralım" (Progratik vb.), "Kullanmaya başlayın".
6. `<footer>`: şirket adı, varsa WhatsApp/telefon/e-posta (boş olan gösterilmez), "© <yıl> <sirketAdi>".

Düzen: telefonda tek sütun; `min-width: 768px`'te kartlar 2, `1024px`'te 4 sütun; içerik en çok ~1100px ortalanmış. Yalnız token değişkenleri.

- [ ] **Step 1: Write the failing tests** — `tests/tanitimEkran.test.ts`:
  - `vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }))`; `GirisEkrani`'nın supabase bağımlılığı için `vi.mock('../src/giris/GirisEkrani', () => ({ GirisEkrani: () => createElement('p', null, 'GIRIS') }))`.
  - `'web, /, oturumsuz → tanıtım başlığı görünür'`: `MemoryRouter initialEntries={['/']}` içinde `GirissizEkran` → `await screen.findByRole('heading', { level: 1, name: /Dükkânınızın defteri/ })`.
  - `'Usta girişi /giris'e götürür'`: `Routes` ile `/` → `GirissizEkran`, `/giris` → `<p>GIRIS-SAYFA</p>`; düğmeye tıkla → `findByText('GIRIS-SAYFA')`.
  - `'oturumVar → giriş ekranı'`: `GirissizEkran oturumVar` at `/` → `getByText('GIRIS')`, tanıtım başlığı yok.
  - `'Android → giriş ekranı'`: `isNativePlatform` `true` döndür → `getByText('GIRIS')`.
  - `'WhatsApp yoksa Demo düğmesi yok'`: `TanitimSayfasi iletisim={{ sirketAdi: 'X', whatsapp: '', telefon: '', eposta: '' }}` → `queryByText('Demo isteyin')` null.
  - `'WhatsApp varsa Demo linki doğru'`: numara `905550000000` → `getByRole('link', { name: /Demo isteyin/ })` `href` `https://wa.me/905550000000?…` ile başlar.
  - `'dört özellik kartı ve üç adım'`: başlıklar "İş emri ve teklif", "Veresiye ve kasa", "Stok ve parçacı", "Müşteri uygulaması", "Görüşelim", "Eski kayıtlarınızı aktaralım", "Kullanmaya başlayın" görünür.
- [ ] **Step 2: Run** `npx.cmd vitest run tests/tanitimEkran.test.ts` → FAIL.
- [ ] **Step 3: Implement** `TanitimSayfasi`, `TakipMaketi`, `tanitim.module.css`, `GirissizEkran`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** (izin varsa): `Tanıtım: Usta Defteri tanıtım sayfası`.

---

### Task 4: Uygulamaya bağlama, paylaşım önizlemesi, canlı kontrol

**Files:**
- Modify: `src/App.tsx` (`OturumKapisi` → `case 'girissiz': return <GirissizEkran uyari={oturum.uyari} oturumVar={oturum.oturumVar} />;`, `GirisEkrani` importu kalkar)
- Modify: `index.html` (`<head>`)
- Create: `public/paylasim.png` (1200×630)
- Modify: `PROJE_NOTLARI.md`

**Interfaces:**
- Consumes: `GirissizEkran` (Task 3).

- [ ] **Step 1: `App.tsx`'i bağla** (yukarıdaki tek satır). Başka rota değişmez; `/giris` için ayrı rota eklenmez (oturum yoksa kapı giriş ekranını çizer, giriş sonrası `*` → `/` Bugün'e düşer).
- [ ] **Step 2: `index.html` meta:** `<title>Usta Defteri — Oto sanayi için dükkân defteri ve müşteri uygulaması</title>`; `description` "İş emri, veresiye, stok ve kasa tek yerde. Müşteriniz arabasının durumunu telefonundan görür."; `og:type=website`, `og:site_name=Usta Defteri`, `og:title`, `og:description` (aynı metin), `og:url=https://wafextr.xyz/`, `og:image=https://wafextr.xyz/paylasim.png`, `og:image:width=1200`, `og:image:height=630`, `og:locale=tr_TR`, `twitter:card=summary_large_image`.
- [ ] **Step 3: `public/paylasim.png` üret:** `--blue` (#1f4fb4) zemin, ortada `icon-512.png`, altında beyaz "Usta Defteri" ve "Dükkânınızın defteri, müşterinize kendi uygulamanız". Betik scratchpad'de kalır (PowerShell `System.Drawing` ya da tarayıcı ekran görüntüsü); depoya yalnız PNG girer.
- [ ] **Step 4: Doğrula:** `npm run typecheck` ve `npm test` → hepsi geçer.
- [ ] **Step 5: Tarayıcıda kontrol** (`preview_start usta-defteri-app`, oturumsuz): `/` tanıtım; açık + koyu mod; 375 px ve masaüstü genişlik; "Usta girişi" → giriş formu; `/is-emirleri` → giriş formu; `/takip/x` takip ekranı (tanıtım değil); konsolda hata yok. Ekran görüntüsü kullanıcıya gösterilir.
- [ ] **Step 6: `PROJE_NOTLARI.md` → Kararlar:** `- **13.12.2026** — wafextr.xyz'de giriş yapmamış web ziyaretçisine **tanıtım sayfası** (uygulama içinde, yaklaşım A); Android'de gösterilmez, panel/takip adresleri değişmedi. İletişim bilgileri \`src/tanitim/iletisim.ts\`'de yer tutucu, kullanıcı verecek.`
- [ ] **Step 7: Commit** (izin varsa): `Tanıtım: giriş yapmamış web ziyaretçisine tanıtım sayfası ve paylaşım önizlemesi`.
