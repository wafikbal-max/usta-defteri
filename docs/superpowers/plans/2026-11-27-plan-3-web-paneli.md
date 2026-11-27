# Plan 3 — Web paneli — Uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usta ve çalışanları bilgisayarda geniş ekranlı panelden dükkânı yönetir: Bugün, iş emirleri, müşteriler (detaylı kayıt + zaman çizelgesi), araçlar (detaylı kayıt), stok, parçacılar, kasa, ayarlar; sahip çalışan davet eder ve kasa yetkisini verir; usta müşteriye uygulama davet kodu üretip WhatsApp/QR ile gönderir.

**Architecture:** Tek kod tabanı, tek yol (route) ağacı. Geniş ekranda (web, en az 1024 px) `PanelKabugu` (sol menü + üst çubuk), dar ekranda ve Capacitor'da bugünkü `AppShell` (alt sekme) çizilir; mevcut ekranlar iki kabukta da çalışır, panelde yeni sayfalar (`src/panel/`) eklenir. Veri yine yalnız `repo` üzerinden: mevcut `Repo` sözleşmesi genişler (iki repo da uygular, ortak sözleşme testleri ikisine koşar). Yalnız bulutta anlamı olan işler (çalışanlar, davetler) ayrı `HesapRepo`'dadır; demo modunda `null`dur ve ilgili ekranlar gizlenir. Çalışan katılımı müşteri davetiyle aynı desende yeni bir Edge Function'la (`calisan-katil`) yapılır, çünkü herkese açık kayıt kapalıdır.

**Tech Stack:** React 19, Vite, TypeScript, Supabase (Postgres + RLS + Edge Functions), PGlite (SQL testleri), Vitest, yeni bağımlılık yalnız `uqr` (QR, bağımlılıksız SVG üretir).

**Spec:** `docs/superpowers/specs/2026-11-26-usta-defteri-v1-tasarim.md` (§7 roller, §8.1 davet, §8.8 detaylı kayıt, §8.10 panel sayfaları, §11 kasa yetkisi). Yol haritası: `docs/superpowers/plans/2026-11-26-yol-haritasi.md` (Plan 3 satırı). Plan 2'nin bıraktıkları: `PROJE_NOTLARI.md` → Sıradaki iş.

## Global Constraints

- Yeni dosya/fonksiyon/tablo/SQL adları **Türkçe**. Dokunulan eski dosyada o dosyanın düzeni korunur: `Repo` (`src/data/types.ts`) ve `src/domain/types.ts`'e eklenen metot ve alanlar İngilizce (`listWorkOrders`, `Customer.phone2`).
- Para **kuruş** tam sayı; toplam ve bakiye saklanmaz. İş kuralı `src/domain`'de ve testli; ekranda hesap yok.
- Bileşen Supabase'e doğrudan dokunmaz: yalnız `repo`, `hesapRepo` ve `src/giris/`.
- Kapsam dışı (sonraki planlar): talepler, randevular, acil çağrılar, kampanyalar, Storage (ruhsat fotoğrafı), Excel. Bugün sayfası ve zaman çizelgesi bu kaynaklara yer bırakır ama okumaz.
- Panel sayfaları web'de **en az 1024 px** genişlikte; altında ve Capacitor'da (`Capacitor.isNativePlatform()`) bugünkü alt sekmeli kabuk.
- Liste trafiği: hiçbir panel listesi tam liste indirmez. Sayfa boyu **50**, `{ limit, offset }`, kararlı sıralama (tarih/ad + `id`); dönen satır sayısı `limit`'e eşitse "Daha fazla göster". Arama Türkçe küçük harfe çevrilerek (`tr_kucuk`) yapılır.
- Kasa yetkisi (`kasa_gorur` ya da sahip) yoksa: Kasa menüsü, gün sonu, kâr, alış fiyatları, parçacı bakiyesi ve hareketleri **gizli**; kural sunucuda (SQL) zorunlu, arayüz yalnız gizler. Bakiye (müşteri borcu) ve tahsilat çalışana açık.
- Çalışan yönetimi (davet, yetki, çıkarma) **yalnız sahip**. Sahip kendini çıkaramaz, kendi rolünü değiştiremez.
- Davet kodları: 6 hane, yalnız özeti saklanır, **7 gün** geçerli, tek kullanımlık; yeni kod eskisini geçersiz kılar. Deneme sınırı müşteri davetiyle aynı: **anahtar başına 15 dakikada en çok 5** (çalışan için anahtar `e:<eposta>`).
- SQL çalıştırma sırası (yeni dosya `panel.sql` eklenir): `sema.sql → guvenlik.sql → islemler.sql → uygulama.sql → giris.sql → panel.sql → izinler.sql`. `supabase/test/ortam.mjs` `SQL_DOSYALARI` ve `supabase/KURULUM.md` aynı sırada. Dosyalar tekrar çalıştırılabilir (`create or replace`, `add column if not exists`).
- Dexie: yeni müşteri/araç alanları indeksli olmadığı için **şema sürümü değişmez** (alan IndexedDB kaydına eklenir); indeks gerekirse yeni sürüm + geçiş + test.
- Renk/ölçü yalnız `src/styles/tokens.css`; her ekran açık + koyu mod; dokunma alanı en az `--tap`; arayüz metni Türkçe, kısa.
- Kişisel veri (gerçek ad, telefon, plaka, e-posta) testlere, örnek dosyalara, loglara girmez. Edge Function e-posta ve kodu loglamaz.
- Her görev sonunda: `npm run typecheck`, `npm test`, `npm --prefix supabase/test test` geçer.
- Commit: kullanıcı onay verdiyse görev sonunda; vermediyse adım atlanır.

## Review Focus

1. **Kasa yetkisiz çalışan URL'yi elle yazarsa** (`/dukkan/kasa`, `/dukkan/parcaci/:id`): ekran çökmez, "Kasa yetkiniz yok." der; iş emri detayında kâr satırı ve alış fiyatı görünmez; parçacı listesinde bakiye sütunu boş kalır (0 TL yazmaz). → Task 1 ve Task 6 testleri.
2. **Çıkarılan (pasif) çalışan açık oturumla çalışmaya devam ederse**: bir sonraki yazma/okuma `yetki_yok` alır, oturum yeniden yüklenince "Bu hesap bir dükkâna bağlı değil." görünür. Sahip kendini çıkaramaz ve kendi kasa yetkisini düşüremez. → Task 8 testleri.
3. **Çalışan davetiyle hesap ele geçirme**: davet edilen e-postayla zaten hesap varsa (ör. başka dükkânın sahibi) şifre değişmez, mevcut şifre istenir (`sifre_yanlis`); müşteri iç adresi (`…@musteri.usta-defteri.invalid`) davet edilemez; başka dükkânın kodu bu e-postayla kullanılamaz; 6. denemede 429. → Task 8 testleri.
4. **Detaylı kayıtta boş ve hatalı alan**: alanı silmek (boş metin) değeri `null` yapar, eskisi kalmaz; geçersiz tarih (`2026-02-30`) ve rakam olmayan vergi no reddedilir; KVKK işareti kaldırılınca tarih `null` olur; telefon mükerrer uyarısı müşterinin kendisini "başka kayıt" diye göstermez. → Task 3 testleri.
5. **Sayfalama ve Türkçe arama**: "İSMAİL" araması "ismail"i bulur, "ı/i" karışmaz; "Daha fazla göster" ile gelen ikinci sayfada ilk sayfanın satırı tekrar etmez (aynı tarihli kayıtlar dahil). → Task 2 ve Task 3 testleri.

---

## Dosya yapısı

| Dosya | Sorumluluk |
|---|---|
| `supabase/sema.sql` | Yeni sütunlar (`dukkan_uyeleri.ad`), yeni tablolar (`calisan_davetleri`, `gun_sonu_gecmisi`). |
| `supabase/guvenlik.sql` | Yeni tabloların RLS'i (doğrudan erişim yok; yalnız fonksiyonlar). |
| `supabase/uygulama.sql` | Mevcut fonksiyonların genişlemesi (`j_musteri`, `j_arac`, `musteri_guncelle`, `arac_guncelle`, `arac_olustur`, `parcacilari_listele`, `gun_sonu_kapat`, `j_gun_sonu`). |
| `supabase/panel.sql` (yeni) | Plan 3'ün yeni SQL fonksiyonları (sayfalı listeler, sayaç, müşteri detayı, maliyet tamamlama, çalışanlar, davetler). |
| `supabase/izinler.sql` | Yeni service_role fonksiyonlarının `authenticated`'dan geri alınması. |
| `supabase/test/panel.test.mjs` (yeni) | Plan 3 SQL/RLS testleri. |
| `supabase/functions/calisan-katil/{mantik,index}.ts` (yeni) | Çalışan davet kodu ile hesap açma / bağlama. |
| `src/data/types.ts` | `Repo` sözleşmesine eklenenler (her görevde belirtildi). |
| `src/data/hesap.ts` (yeni) | `HesapRepo` arayüzü ve tipleri (çalışanlar, davetler). |
| `src/data/supabase/hesap.ts` (yeni) | `createHesapRepo(rpc, dukkanId): HesapRepo`. |
| `src/data/repo.ts` | `export let hesapRepo: HesapRepo \| null` + `hesapRepoyuAyarla`. |
| `src/domain/{isEmriSayilari,zamanCizelgesi,bugun,arac}.ts` (yeni) | Saf iş kuralları (gruplama, zaman çizelgesi, km geçmişi). |
| `src/giris/yetki.ts` (yeni) | `useYetki()`; panel menüsü filtresi. |
| `src/panel/` (yeni) | `PanelKabugu`, `BugunSayfasi`, `IsEmirleriSayfasi`, `MusterilerSayfasi`, `MusteriDetaySayfasi`, `MusteriFormu`, `AraclarSayfasi`, `AracFormu`, `CalisanlarSayfasi`, `DavetSheet`, `panel.module.css`. |
| `src/giris/CalisanKatil.tsx` (yeni) | Girişsiz `/calisan-katil` sayfası. |
| `tests/sozlesme/*.ts` | Yeni sözleşme testleri (iki repoya koşar). |

---

### Task 1: Yetki, panel kabuğu ve dükkân değiştirme

**Files:**
- Create: `src/giris/yetki.ts`, `src/panel/PanelKabugu.tsx`, `src/panel/panel.module.css`, `src/hooks/useGenisEkran.ts`, `tests/yetki.test.ts`
- Modify: `src/giris/oturum.ts` (`dukkanDegistir`, `uyelikler` bağlamda), `src/App.tsx` (kabuk seçimi, yeni yollar için yer), `src/ui/Layout.tsx` (`TabBar` yetkiye göre "Dükkan" sekmesi hedefi), `src/ui/Layout.module.css` (panel içinde içerik genişliği değişkeni), `src/screens/shop/ShopLayout.tsx` (kasa sekmesi yetkiye göre), `src/screens/workOrders/ProfitRow.tsx` ve `WorkOrderDetailScreen.tsx` (kâr satırı yetkiye göre), `tests/oturum.test.ts`

**Interfaces:**
- Produces:
  - `type Yetki = { rol: 'sahip' | 'calisan'; kasaGorur: boolean; demo: boolean }`; `function useYetki(): Yetki` — `usta` oturumunda üyelikten (`kasaGorur` = `rol === 'sahip' || uyelik.kasaGorur`), `demo`'da `{ rol: 'sahip', kasaGorur: true, demo: true }`.
  - `type MenuOgesi = { yol: string; etiket: string; ikon: string; esles: string[] }`; `function panelMenusu(y: Yetki): MenuOgesi[]` — sıra: Bugün `/`, İş emirleri `/is-emirleri`, Müşteriler `/musteriler`, Araçlar `/araclar`, Veresiye `/veresiye`, Stok `/dukkan/stok`, Parçacılar `/dukkan/parcacilar`, Kasa `/dukkan/kasa`, Ayarlar `/ayarlar`, Çalışanlar `/ayarlar/calisanlar`. Kasa yalnız `kasaGorur`; Çalışanlar yalnız `rol === 'sahip' && !demo`.
  - `function useGenisEkran(): boolean` — `matchMedia('(min-width: 1024px)')` ve `!Capacitor.isNativePlatform()`.
  - `OturumBaglami`'na `uyelikler: Uyelik[]` ve `dukkanDegistir(): void` eklenir: seçili dükkânı siler, üyelik birden çoksa `dukkan_sec` durumuna geçer (tek üyelikte bir şey yapmaz).
  - `PanelKabugu`: sol menü (`panelMenusu`, `NavLink`, onay bekleyen rozeti Task 2'de bağlanır), üst çubuk (dükkân adı; birden çok üyelikte "Dükkân değiştir"; "Çıkış yap"). İçerik alanı en çok 1200 px.
  - `App.tsx`: `OturumKapisi` içindeki kabuk `useGenisEkran() ? <PanelKabugu/> : <AppShell/>`. `/` yolu: genişte Task 11'e kadar `VehiclesScreen` (Task 11 Bugün'e çevirir), darda `VehiclesScreen`.
- Kasa yetkisiz davranış: mobil `TabBar` "Dükkan" sekmesi `/dukkan/stok`'a gider; `ShopLayout` kasa sekmesini göstermez; `CashScreen` doğrudan açılırsa repo'nun `RepoError('Kasa yetkiniz yok.')` hatasını ekranda metin olarak gösterir (çökme yok); kâr satırı (`ProfitRow`) çizilmez.

- [ ] **Step 1:** `tests/yetki.test.ts` yaz: `panelMenusu({ rol: 'calisan', kasaGorur: false, demo: false })` Kasa ve Çalışanlar içermez, Bugün ilk sırada; `{ rol: 'calisan', kasaGorur: true }` Kasa içerir, Çalışanlar içermez; `{ rol: 'sahip', kasaGorur: true, demo: true }` Çalışanlar içermez; sahip (demo değil) 10 öğenin hepsini verilen sırada alır. `tests/oturum.test.ts`'e: iki üyelikli `usta` durumunda `dukkanDegistir` sonrası durum `dukkan_sec` (saf geçişi `oturumDurumunuBelirle(uyelikler, kayitlar, null)` ile doğrula).
- [ ] **Step 2:** Çalıştır: `npx.cmd vitest run tests/yetki.test.ts tests/oturum.test.ts` → FAIL.
- [ ] **Step 3:** `yetki.ts`, `useGenisEkran.ts`, `oturum.ts` değişikliği, `PanelKabugu` ve `App.tsx` kabuk seçimini yaz; kasa yetkisiz gizlemeleri uygula. Test yardımcısı: `@testing-library/react` ile `ProfitRow` / `ShopLayout`'un `kasaGorur: false` iken kâr ve kasa sekmesini çizmediğini doğrulayan bir bileşen testi (`tests/yetki.test.ts` içinde, `useYetki`'yi sağlayan test sarmalayıcısıyla).
- [ ] **Step 4:** Çalıştır: `npm run typecheck && npm test` → geçer.
- [ ] **Step 5:** `npm run dev` (demo) ile tarayıcı panelinde 1280 px'te sol menülü kabuğun, 400 px'te alt sekmeli kabuğun çizildiğini; açık ve koyu modda ekran görüntüsünü al.
- [ ] **Step 6: Commit** — `Panel: geniş ekran kabuğu, yetkiye göre menü ve dükkân değiştirme`

---

### Task 2: İş emri sayaçları ve sayfalı iş emri listesi

**Files:**
- Create: `supabase/panel.sql`, `supabase/test/panel.test.mjs`, `src/domain/isEmriSayilari.ts`, `src/panel/IsEmirleriSayfasi.tsx`, `tests/isEmriSayilari.test.ts`
- Modify: `supabase/test/ortam.mjs` (`SQL_DOSYALARI`'na `panel.sql`, `giris.sql`'den sonra), `supabase/KURULUM.md` (yedi dosya), `src/data/types.ts`, `src/data/dexie/workOrderRepo.ts`, `src/data/supabase/isEmri.ts`, `src/App.tsx` (rozet sayaçtan; genişte `/is-emirleri` → `IsEmirleriSayfasi`), `src/panel/PanelKabugu.tsx` (rozet), `tests/sozlesme/isEmri.ts`

**Interfaces:**
- Produces (sözleşme, `types.ts`):
  - `type Page = { limit: number; offset: number }`
  - `type OpenStatus = Exclude<WorkOrderStatus, 'teslim'>`
  - `countOpenWorkOrders(): Promise<Record<OpenStatus, number>>` — dört anahtar her zaman var (yoksa 0).
  - `interface WorkOrderQuery extends Page { status?: WorkOrderStatus | 'acik'; search?: string }` — `acik` = teslim dışı; `search` iş emri no, plaka (boşluksuz, büyük harf) ya da müşteri adında geçer.
  - `listWorkOrders(q: WorkOrderQuery): Promise<WorkOrderSummary[]>` — sıra `createdAt desc, id desc`.
- Produces (SQL, `panel.sql`): `is_emri_sayilari(p_dukkan uuid) returns jsonb`, `is_emirleri_listele(p_dukkan uuid, p_sorgu jsonb) returns jsonb` (satır biçimi `acik_is_emirleri` ile aynı: `{workOrder, vehicle, customer, items, hasPendingQuote}`; `limit` 1–200 arası değilse `gecersiz_bilgi`).
- Produces (domain): `function onayBekleyenSayisi(s: Record<OpenStatus, number>): number` (rozet).
- Mobil `Tabs` rozeti artık `listOpenWorkOrders` yerine `countOpenWorkOrders` kullanır (Plan 2'den bırakılan "sayaç sorgusu").

- [ ] **Step 1:** `tests/sozlesme/isEmri.ts`'e ekle: 3 açık + 1 teslim iş emri → `countOpenWorkOrders()` toplamı 3, `teslim` anahtarı yok; `listWorkOrders({ status: 'teslim', limit: 50, offset: 0 })` 1 satır; `search: '34 abc'` plakayı bulur; aynı saniyede açılmış 3 iş emrinde `limit: 2, offset: 0` ve `limit: 2, offset: 2` sonuçlarının kimlikleri kesişmez ve birleşimi 3'tür. Müşteri adı "İSMAİL TEST" iken `search: 'ismail'` bulur.
- [ ] **Step 2:** `panel.test.mjs`'e yaz: B dükkânının üyesi `is_emri_sayilari(A)` ve `is_emirleri_listele(A, …)` → `yetki_yok`; müşteri hesabı çağıramaz; `limit: 500` → `gecersiz_bilgi`.
- [ ] **Step 3:** Çalıştır: `npm test` ve `npm --prefix supabase/test test` → yeni testler FAIL.
- [ ] **Step 4:** SQL'i, iki repo uygulamasını ve `onayBekleyenSayisi`'nı (`tests/isEmriSayilari.test.ts` ile) yaz.
- [ ] **Step 5:** `IsEmirleriSayfasi`: üstte durum süzgeci (Açık · Kabul · Serviste · Onay bekliyor · Hazır · Teslim edildi), arama kutusu, tablo (No, Plaka, Müşteri, Durum, Tutar, Açılış), satıra tıklayınca `/is-emri/:id`; "Daha fazla göster". Darda bugünkü `WorkOrdersScreen` kalır.
- [ ] **Step 6:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 7: Commit** — `İş emri: sayaç sorgusu ve sayfalı, aranabilir iş emri listesi`

---

### Task 3: Detaylı müşteri kaydı ve müşteri listesi

**Files:**
- Create: `src/panel/MusterilerSayfasi.tsx`, `src/panel/MusteriFormu.tsx`, `tests/sozlesme/musteri.ts`
- Modify: `src/domain/types.ts` (`Customer`), `src/data/types.ts`, `src/data/ortak/dogrulama.ts`, `src/data/dexie/dexieRepo.ts`, `src/data/supabase/aracMusteri.ts`, `supabase/uygulama.sql` (`j_musteri`, `musteri_guncelle`, `musteri_coz`), `supabase/panel.sql`, `supabase/test/panel.test.mjs`, `src/data/supabase/rpc.ts` (hata anahtarları), `tests/repo.test.ts` ve `tests/supabaseRepo.test.ts` (`musteriSozlesmesi` iki repoya da eklenir), `src/App.tsx` (`/musteriler`)

**Interfaces:**
- Produces (`src/domain/types.ts`): `Customer`'a isteğe bağlı alanlar — `phone2?: string`, `address?: string`, `city?: string`, `district?: string`, `kind?: 'bireysel' | 'firma'`, `companyTitle?: string`, `taxOffice?: string`, `taxNo?: string`, `birthday?: string` (`YYYY-MM-DD`), `source?: CustomerSource`, `sourceNote?: string`, `note?: string`, `kvkkConsentAt?: ISODate`, `campaignConsentAt?: ISODate`. `type CustomerSource = 'tavsiye' | 'google' | 'sosyal_medya' | 'yoldan' | 'diger'` + `CUSTOMER_SOURCE_LABELS` (Tavsiye, Google, Sosyal medya, Yoldan geçerken, Diğer). SQL eşlemesi: `telefon2, adres, il, ilce, tur, unvan, vergi_dairesi, vergi_no, dogum_gunu, kaynak, kaynak_not, not_metni, kvkk_onay_tarihi, kampanya_izin_tarihi`.
- Produces (sözleşme):
  - `type CustomerDetails = Omit<Customer, keyof Base | 'name' | 'phone' | 'whatsappConsent'>`
  - `type CustomerInput = NewCustomerInput & { [K in keyof CustomerDetails]?: CustomerDetails[K] | null }`; `NewCustomerInput` değişmez.
  - `createCustomer(input: CustomerInput): Promise<Customer>`; `updateCustomer(customerId, patch: Partial<CustomerInput>)` (imza genişler; `null` ya da boş metin alanı siler).
  - `findCustomerByPhone(phone: string): Promise<Customer | null>` (aktif kayıtlar; mükerrer uyarısı için).
  - `type AppStatus = 'yok' | 'davet_edildi' | 'kullaniyor'` (hesap bağlıysa `kullaniyor`; süresi dolmamış kullanılmamış davet varsa `davet_edildi`; Dexie her zaman `yok`).
  - `interface CustomerSummary { customer: Customer; balance: Kurus; plates: string[]; lastVisit: string | null; appStatus: AppStatus }` (`plates`: şu an sahibi olduğu araçlar; `lastVisit`: en yeni iş emrinin `createdAt`'i).
  - `interface CustomerQuery extends Page { search?: string; filter?: 'tumu' | 'borclu' }`; `listCustomerSummaries(q: CustomerQuery): Promise<CustomerSummary[]>` — sıra ad (`tr_kucuk`) + `id`; `search` ad, telefon (rakamlar) ya da plakada geçer.
- Produces (`dogrulama.ts`): `function musteriGirdisiniDogrula(g: Partial<CustomerInput>): Partial<CustomerInput>` — metinleri kırpar, boş metni `null` yapar; `birthday` gerçek takvim günü değilse `RepoError('Doğum günü hatalı.')`; `taxNo` 10–11 rakam değilse `RepoError('Vergi numarası 10 ya da 11 rakam olmalı.')`; `phone2` `normalizePhone`'dan geçmezse `RepoError('İkinci telefon hatalı.')`; `kind: 'bireysel'` iken `companyTitle/taxOffice/taxNo` `null` yapılır. KVKK / kampanya izni arayüzde onay kutusu: işaretlenince o anın tarihi, kaldırılınca `null` gönderilir.
- SQL (`panel.sql`): `musteri_olustur(p_dukkan uuid, p_bilgi jsonb) returns jsonb`, `musteri_telefonla(p_dukkan uuid, p_telefon text) returns jsonb`, `musteri_ozetleri(p_dukkan uuid, p_sorgu jsonb) returns jsonb`. `musteri_guncelle` yeni anahtarları aynı "anahtar varsa yaz" kuralıyla işler; `dogum_gunu`/`vergi_no` biçimi SQL'de de denetlenir (`gecersiz_bilgi`).
- `MusteriFormu` (sayfa içinde açılan geniş form, mobilde `BottomSheet`): bölümler Kişi (ad, telefon + "WhatsApp bu numarada", ikinci telefon, doğum günü), Adres (adres, il, ilçe), Firma ("Firma" seçilirse unvan, vergi dairesi, vergi no), Bizi nereden buldu (kaynak + not, kaynak "tavsiye" ise "Kim önerdi?"), İzinler (KVKK açık rıza, kampanya izni — ayrı ayrı), Not. Telefon yazılınca `findCustomerByPhone`; başka bir kayıt dönerse amber uyarı "Bu numara {ad} adına kayıtlı." + "O kaydı aç" bağlantısı (düzenlenen müşterinin kendisi uyarı vermez).
- `MusterilerSayfasi`: arama, süzgeç (Tümü · Borçlu), tablo (Ad, Telefon, Araçlar, Bakiye — borç kırmızı, Son geliş, Uygulama), "Yeni müşteri", satır → `/musteri/:id` (Task 5).

- [ ] **Step 1:** `tests/sozlesme/musteri.ts` (`musteriSozlesmesi(yeni)`) yaz: `createCustomer` ile tüm alanlar → `listCustomerSummaries` aynı alanları döner; `updateCustomer(id, { note: '' })` sonra `note` yok; `{ birthday: '2026-02-30' }` → `RepoError('Doğum günü hatalı.')`; `{ taxNo: '12ab' }` → vergi no hatası; `kind: 'bireysel'`'e dönünce `companyTitle` silinir; aynı telefonla ikinci `createCustomer` → mevcut "telefon kayıtlı" metni; `findCustomerByPhone` kendi numarasında o müşteriyi döner; `filter: 'borclu'` yalnız bakiyesi > 0 olanları; "İSMAİL" araması "ismail"i bulur, "ıspanak" "ispanak"ı bulmaz; 3 aynı adlı müşteride sayfalar kesişmez.
- [ ] **Step 2:** `panel.test.mjs`'e yaz: B üyesi A'ya `musteri_olustur` yapamaz, `musteri_ozetleri(A)` çağıramaz; müşteri hesabı çağıramaz; `appStatus` hesap bağlı müşteride `kullaniyor`, yeni davette `davet_edildi`, süresi geçmiş davette `yok`.
- [ ] **Step 3:** Çalıştır → yeni testler FAIL.
- [ ] **Step 4:** Tipleri, doğrulamayı, SQL'i ve iki repo uygulamasını yaz. Dexie'de `findCustomerByPhone` ve sayfalama bellekte; Dexie şema sürümü değişmez.
- [ ] **Step 5:** `MusteriFormu` ve `MusterilerSayfasi`'nı yaz; `CustomerFields` (mobil) yalnız temel alanlarla kalır.
- [ ] **Step 6:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 7: Commit** — `Müşteri: detaylı kayıt alanları, mükerrer telefon uyarısı ve sayfalı müşteri listesi`

---

### Task 4: Detaylı araç kaydı ve araç listesi

**Files:**
- Create: `src/domain/arac.ts`, `src/panel/AraclarSayfasi.tsx`, `src/panel/AracFormu.tsx`, `tests/arac.test.ts`
- Modify: `src/domain/types.ts` (`Vehicle`), `src/data/types.ts`, `src/data/ortak/dogrulama.ts`, Dexie araç metotları, `src/data/supabase/aracMusteri.ts`, `supabase/uygulama.sql` (`j_arac`, `arac_olustur`, `arac_guncelle`, `araclari_listele`), `supabase/test/panel.test.mjs`, `tests/sozlesme/aracMusteri.ts`, `src/screens/vehicles/VehicleDetailScreen.tsx` (detay alanları ve km geçmişi), `src/App.tsx` (`/araclar`)

**Interfaces:**
- Produces (`Vehicle`'a isteğe bağlı): `fuel?: 'benzin' | 'dizel' | 'lpg' | 'hibrit' | 'elektrik'`, `transmission?: 'manuel' | 'otomatik'`, `engineSize?: string`, `engineNo?: string`, `color?: string`, `inspectionUntil?: string`, `insuranceUntil?: string`, `cascoUntil?: string` (üçü `YYYY-MM-DD`), `note?: string`. SQL: `yakit, vites, motor_hacmi, motor_no, renk, muayene_bitis, sigorta_bitis, kasko_bitis, not_metni`. Etiket tabloları `FUEL_LABELS`, `TRANSMISSION_LABELS`.
- Produces (sözleşme): `type VehiclePatch = Partial<Pick<Vehicle, 'brand' | 'model' | 'year' | 'km' | 'vin' | 'fuel' | 'transmission' | 'engineSize' | 'engineNo' | 'color' | 'inspectionUntil' | 'insuranceUntil' | 'cascoUntil' | 'note'>>` (değerler `null` olabilir: siler); `updateVehicle(vehicleId, patch: VehiclePatch)`; `NewVehicleInput` aynı alanları isteğe bağlı alır; `listVehicles(search?: string, page?: Page)` (sayfa verilmezse bugünkü davranış; sıra plaka + `id`).
- Produces (domain, `arac.ts`): `function kmGecmisi(workOrders: WorkOrderSummary[]): { date: string; km: number; workOrderNo: string }[]` (km'si olan iş emirleri, eskiden yeniye); `function bitisDurumu(tarih: string | undefined, bugun: string): 'yok' | 'gecti' | 'yaklasti' | 'tamam'` (30 gün içinde → `yaklasti`; yalnız gösterim, hatırlatma yok).
- Doğrulama: tarih alanları gerçek takvim günü (`RepoError('Tarih hatalı.')`), `year` 1950 ile gelecek yıl arası, `km` eksi olamaz. Plaka/şasi değişikliği bu planda yalnız usta tarafında (müşteri onayı Plan 5).
- `AraclarSayfasi`: arama, tablo (Plaka görseli, Marka/Model, Sahip, Muayene — `bitisDurumu` rengiyle, Açık iş, Bakiye), "Daha fazla göster", "Yeni araç" (mevcut `AddVehicleSheet`), satır → `/arac/:id`. `AracFormu`: araç detayındaki "Bilgileri düzenle"de geniş form.

- [ ] **Step 1:** `tests/arac.test.ts` yaz: `kmGecmisi` km'siz iş emrini atlar ve eskiden yeniye sıralar; `bitisDurumu('2026-12-10', '2026-11-27')` → `yaklasti`, `'2026-11-26'` → `gecti`, `undefined` → `yok`, `'2027-06-01'` → `tamam`.
- [ ] **Step 2:** `tests/sozlesme/aracMusteri.ts`'e ekle: yeni alanlar `createVehicle` ve `updateVehicle` ile yazılıp `getVehicleDetail`'de döner; `{ note: null }` notu siler; `{ inspectionUntil: '2026-13-01' }` → `RepoError('Tarih hatalı.')`; `listVehicles(undefined, { limit: 2, offset: 2 })` ilk sayfayla kesişmez.
- [ ] **Step 3:** `panel.test.mjs`'e: kasa yetkisiz çalışan araç bilgisini güncelleyebilir; B üyesi A'nın aracını güncelleyemez.
- [ ] **Step 4:** Çalıştır → FAIL. Tipleri, doğrulamayı, SQL'i, iki repo uygulamasını, ekranları yaz.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 6: Commit** — `Araç: detaylı kayıt alanları, km geçmişi ve sayfalı araç listesi`

---

### Task 5: Müşteri detayı ve zaman çizelgesi

**Files:**
- Create: `src/domain/zamanCizelgesi.ts`, `src/panel/MusteriDetaySayfasi.tsx`, `tests/zamanCizelgesi.test.ts`
- Modify: `src/data/types.ts`, Dexie (müşteri detayı), `src/data/supabase/aracMusteri.ts`, `supabase/panel.sql` (`musteri_detay`), `supabase/test/panel.test.mjs`, `tests/sozlesme/musteri.ts`, `src/App.tsx` (`/musteri/:id`; mobilde de açılır), `src/screens/credit/CreditScreen.tsx` ve `VehicleDetailScreen.tsx` (müşteri adı → `/musteri/:id` bağlantısı)

**Interfaces:**
- Produces (domain):
  - `interface ZamanHam { workOrders: WorkOrder[]; statusHistory: WorkOrderStatusLog[]; approvals: ApprovalRecord[]; ledger: LedgerEntry[]; messages: MessageLog[]; ownerships: { vehicleId: ID; plate: string; from: string; to: string | null }[]; invites: { createdAt: string; usedAt: string | null }[] }`
  - `type ZamanTuru = 'is_emri_acildi' | 'durum' | 'teklif_karari' | 'borc' | 'odeme' | 'mesaj' | 'arac_eklendi' | 'arac_devredildi' | 'davet' | 'uygulamaya_katildi'` — Plan 4/6 bu birleşime `talep`, `randevu`, `acil`, `kampanya` ekler.
  - `interface ZamanOlayi { tur: ZamanTuru; tarih: string; baslik: string; ayrinti?: string; tutar?: Kurus; workOrderId?: ID; vehicleId?: ID }`
  - `function zamanCizelgesiKur(h: ZamanHam): ZamanOlayi[]` — yeniden eskiye, aynı tarihte sabit sıra (`tur` sırası yukarıdaki gibi). Başlıklar: "İş emri açıldı — {no}", "Durum: {STATUS_LABELS}" (`kabul` durum geçmişi satırı "iş emri açıldı" ile aynı olduğundan atlanır), "Teklif onaylandı/reddedildi", "Borç yazıldı", "Ödeme alındı ({yöntem})", "WhatsApp mesajı: {şablon başlığı}", "Araç eklendi — {plaka}", "Araç devredildi — {plaka}", "Uygulama daveti gönderildi", "Uygulamaya katıldı".
- Produces (sözleşme): `interface CustomerDetail { customer: Customer; balance: Kurus; avgCollectionDays: number | null; appStatus: AppStatus; vehicles: { vehicle: Vehicle; current: boolean }[]; workOrders: WorkOrderSummary[]; ledger: LedgerEntry[]; timeline: ZamanOlayi[] }`; `getCustomerDetail(customerId: ID): Promise<CustomerDetail | null>` (iki repo da ham veriyi toplayıp `zamanCizelgesiKur` ile kurar; Dexie'de `invites` boş).
- SQL: `musteri_detay(p_musteri uuid) returns jsonb` → `{ customer, vehicles, workOrders (items + hasPendingQuote ile), statusHistory, approvals, ledger, messages, ownerships, invites }`. Davetlerden yalnız tarih alanları döner (kod özeti asla).
- `MusteriDetaySayfasi`: solda müşteri kartı (iletişim, firma, izinler, uygulama durumu, "Düzenle" → `MusteriFormu`, "WhatsApp", "Ödeme al" → mevcut `PaymentSheet`), sağda sekmeler: Zaman çizelgesi · Araçlar · İş emirleri · Cari. Uygulama daveti düğmesi Task 10'da eklenir.

- [ ] **Step 1:** `tests/zamanCizelgesi.test.ts` yaz: açılış + `serviste` + teslim + borç + ödeme içeren ham veri → 5 olay yeniden eskiye, `kabul` satırı çift görünmez; aynı zaman damgalı borç ve ödemede borç önce gelir (sabit sıra); devredilen araç dönemi (`to` dolu) "Araç devredildi" üretir; kullanılmış davet hem "daveti gönderildi" hem "katıldı" üretir.
- [ ] **Step 2:** `tests/sozlesme/musteri.ts`'e: iş emri + ödeme sonrası `getCustomerDetail` zaman çizelgesinde ödeme olayı tutarıyla var; araç başka müşteriye devredilince eski sahibin `vehicles`'ında `current: false`; olmayan kimlik → `null`.
- [ ] **Step 3:** `panel.test.mjs`'e: B üyesi `musteri_detay(A müşterisi)` → `yetki_yok`; dönen JSON'da `kod_ozeti` geçmez; kasa yetkisiz çalışan çağırabilir ve `ledger` gelir.
- [ ] **Step 4:** Çalıştır → FAIL. Domain, SQL, iki repo, sayfayı yaz.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 6: Commit** — `Müşteri: detay sayfası ve tek akışta zaman çizelgesi`

---

### Task 6: Kasa yetkisiz çalışan — dışarıdan parça ve parçacı bakiyesi

**Files:**
- Modify: `src/screens/workOrders/ItemSheet.tsx`, `src/data/types.ts`, Dexie kalem/parçacı metotları, `src/data/supabase/kalemTeklif.ts`, `src/data/supabase/stokKasa.ts`, `supabase/uygulama.sql` (`parcacilari_listele`), `supabase/panel.sql`, `supabase/test/panel.test.mjs`, `tests/sozlesme/kalemTeklif.ts`, `tests/sozlesme/stokKasa.ts`, `src/screens/shop/SuppliersScreen.tsx`, `src/screens/shop/SupplierDetailScreen.tsx`, `src/screens/workOrders/WorkOrderDetailScreen.tsx` ("alış fiyatı girilmedi" etiketi)

**Interfaces:**
- Produces (sözleşme):
  - `SupplierSummary.balance: Kurus | null` — kasa yetkisi yoksa `null` (SQL `parcacilari_listele` 0 yerine `null` döner). Dexie her zaman sayı.
  - `interface ItemCostInput { purchasePrice: Kurus; supplierId?: ID; purchasePayment: PurchasePayment }`; `completeItemCost(itemId: ID, input: ItemCostInput): Promise<void>` — yalnız dışarıdan parça, yalnız maliyeti hiç girilmemiş kalem (`kalem_maliyetleri` satırı yok); kasa/parçacı kaydını `kalem_ekle`'deki gibi yazar (tutar `round(adet × alış)`, 0 ise para hareketi yok). Maliyeti zaten varsa `RepoError('Bu parçanın alış fiyatı zaten girilmiş.')`; kasa yetkisi yoksa `'Kasa yetkiniz yok.'`; teslim edilmiş iş emrinde de çalışır (maliyet müşteri tutarını değiştirmez).
  - `interface MissingCostItem { item: WorkOrderItem; workOrderId: ID; workOrderNo: string; plate: string }`; `listItemsMissingCost(): Promise<MissingCostItem[]>` — dışarıdan, maliyetsiz kalemler, eskiden yeniye, en çok 100; kasa yetkisi yoksa `[]`.
- SQL (`panel.sql`): `kalem_maliyeti_tamamla(p_kalem uuid, p_bilgi jsonb) returns void` (kalem satırı `for update` kilitlenir; iki eşzamanlı çağrıdan biri `maliyet_var` alır), `maliyetsiz_kalemler(p_dukkan uuid) returns jsonb`.
- `ItemSheet`: `useYetki().kasaGorur` yoksa dışarıdan parçada "Kaça aldınız?", parçacı ve ödeme alanları çizilmez, girdi `purchasePrice`/`purchasePayment` olmadan gider; altında not: "Alış fiyatını dükkân sahibi girecek." Kasa yetkilide maliyetsiz kalemin satırında amber "Alış fiyatı girilmedi" + "Gir" → küçük form (`PurchaseFields` yeniden kullanılır) → `completeItemCost`.
- `SuppliersScreen`: `balance === null` ise bakiye sütunu/satırı çizilmez. `SupplierDetailScreen`: `RepoError('Kasa yetkiniz yok.')` ekranda metin olarak.

- [ ] **Step 1:** `tests/sozlesme/kalemTeklif.ts`'e ekle: maliyetsiz dışarıdan kalem → `listItemsMissingCost` 1 satır; `completeItemCost(id, { purchasePrice: 30000, purchasePayment: { mode: 'kasa', method: 'nakit' } })` → kasa çıkışı 30000 × adet, liste boşalır; ikinci çağrı → "zaten girilmiş"; `{ mode: 'borc' }` parçacısız → `'Borçlanmak için parçacı seçin.'`; stoktan kalemde → hata.
- [ ] **Step 2:** `panel.test.mjs`'e: kasa yetkisiz çalışan alış fiyatsız dışarıdan kalem ekler (başarılı), `kalem_maliyeti_tamamla` → `kasa_yetkisi_yok`, `maliyetsiz_kalemler` → `[]`, `parcacilari_listele` bakiyesi `null`; sahip tamamlar; B üyesi A'nın kalemine maliyet yazamaz.
- [ ] **Step 3:** `tests/supabaseRepo.test.ts`'e sözleşme dışı test: `yeniDukkanRepo(o, { rol: 'calisan', kasaGorur: false })` ile `listSuppliers()` satırlarının `balance`'ı `null`.
- [ ] **Step 4:** Çalıştır → FAIL. SQL, iki repo, ekranları yaz. `ItemSheet` için `@testing-library/react` testi: `kasaGorur: false` iken "Kaça aldınız?" alanı yok.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 6: Commit** — `Kasa yetkisi: çalışan dışarıdan parçayı alış fiyatsız ekler, sahip sonra girer; parçacı bakiyesi gizli`

---

### Task 7: Gün sonu yeniden kapatmada iz

**Files:**
- Modify: `supabase/sema.sql` (`gun_sonu_gecmisi`), `supabase/guvenlik.sql` (RLS), `supabase/uygulama.sql` (`gun_sonu_kapat`, `j_gun_sonu`), `src/domain/types.ts` (`DayClose`), `src/data/dexie/cashRepo.ts`, `src/data/supabase/stokKasa.ts`, `supabase/test/panel.test.mjs`, `tests/sozlesme/stokKasa.ts`, `src/screens/shop/CashScreen.tsx`

**Interfaces:**
- Produces: `interface DayCloseRevision { expectedCash: Kurus; countedCash: Kurus; difference: Kurus; note: string; closedAt: ISODate }`; `DayClose.revisions?: DayCloseRevision[]` (önceki kapanışlar, yeniden eskiye; hiç yeniden kapatılmadıysa yok).
- Tablo `gun_sonu_gecmisi (id uuid pk, dukkan_id uuid not null references dukkanlar on delete cascade, gun date not null, beklenen_nakit bigint not null, sayilan_nakit bigint not null, fark bigint not null, not_metni text not null default '', kapanis timestamptz not null, kapatan uuid references auth.users on delete set null, kayit timestamptz not null default now())` + `(dukkan_id, gun)` indeksi; RLS açık, yalnız `kasa_gorebilir_mi` okur, doğrudan yazma yok.
- `gun_sonu_kapat`: gün zaten kapalıysa eski satırı `gun_sonu_gecmisi`'ne kopyalar, sonra üzerine yazar (davranış Plan 2 kararıyla aynı: yeniden kapatma serbest). `gun_sonlari`'na `kapatan uuid` sütunu eklenir (`add column if not exists`).
- `CashScreen`: kapanış kartında `revisions` varsa "Bu gün {n+1}. kez kapatıldı" + açılır liste (saat, sayılan, fark, not).

- [ ] **Step 1:** `tests/sozlesme/stokKasa.ts`'e: aynı günü 10000 sonra 12000 sayımla kapat → `getCashDay` `dayClose.countedCash` 12000, `revisions` 1 satır ve `countedCash` 10000; tek kapanışta `revisions` yok.
- [ ] **Step 2:** `panel.test.mjs`'e: kasa yetkisiz çalışan `gun_sonu_gecmisi`'ni okuyamaz (doğrudan `select` 0 satır); üye doğrudan `insert` yapamaz.
- [ ] **Step 3:** Çalıştır → FAIL. Şema, SQL, iki repo, ekranı yaz.
- [ ] **Step 4:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 5: Commit** — `Kasa: gün sonu yeniden kapatılınca önceki kapanışlar saklanır ve gösterilir`

---

### Task 8: Çalışan daveti ve yetkiler — veritabanı ve Edge Function

**Files:**
- Create: `supabase/functions/calisan-katil/mantik.ts`, `supabase/functions/calisan-katil/index.ts`, `tests/calisanKatil.test.ts`, `src/data/hesap.ts`, `src/data/supabase/hesap.ts`, `tests/hesapRepo.test.ts`
- Modify: `supabase/sema.sql` (`dukkan_uyeleri.ad`, `calisan_davetleri`), `supabase/guvenlik.sql`, `supabase/panel.sql`, `supabase/izinler.sql`, `supabase/test/panel.test.mjs`, `src/data/repo.ts` (`hesapRepo`), `src/giris/oturum.ts` (usta girişinde `hesapRepoyuAyarla`), `src/data/supabase/rpc.ts` (hata anahtarları), `supabase/giris.sql` (`uyeliklerim` `ad` döner)

**Interfaces:**
- Tablo `calisan_davetleri (id uuid pk, dukkan_id uuid not null references dukkanlar on delete cascade, ad text not null check (length(trim(ad)) > 0), eposta text not null, kasa_gorur boolean not null default false, kod_ozeti text not null, son_kullanma timestamptz not null default now() + interval '7 days', kullanildi timestamptz, olusturan uuid references auth.users on delete set null, olusturma timestamptz not null default now())`; RLS açık, politika yok. Kod özeti: `davet_kod_ozeti`'nin eşi `encode(digest(davet_id || ':' || kod, 'sha256'), 'hex')`.
- SQL (`panel.sql`; ilk dördü yalnız sahip, değilse `yetki_yok`):
  - `calisanlari_listele(p_dukkan uuid) returns jsonb` → `Calisan[]`
  - `calisan_davet_et(p_dukkan uuid, p_ad text, p_eposta text, p_kasa_gorur boolean) returns jsonb` → `{ davetId, kod, sonKullanma }`. E-posta küçük harfe çevrilir, biçim `^[^@\s]+@[^@\s]+\.[^@\s]+$`, `.invalid` ile biten → `eposta_gecersiz`; bu e-posta zaten dükkânın aktif üyesiyse → `zaten_uye`. Aynı e-postanın açık daveti kapanır.
  - `calisan_davetleri_listele(p_dukkan uuid) returns jsonb` → `{ id, ad, eposta, kasaGorur, sonKullanma }[]` (kullanılmamış, süresi dolmamış); `calisan_daveti_iptal(p_davet uuid) returns void`
  - `calisan_guncelle(p_dukkan uuid, p_kullanici uuid, p_bilgi jsonb) returns void` — anahtarlar `kasaGorur`, `aktif`, `ad`; `p_kullanici = auth.uid()` → `kendini_degistiremez`; hedef sahipse → `sahip_degistirilemez`.
  - Yalnız `service_role` (izinler.sql'de geri alınır): `calisan_davet_kontrol(p_eposta text, p_kod text) returns boolean` (tüketmez), `calisan_davet_kullan(p_eposta text, p_kod text, p_kullanici uuid) returns uuid` (dükkân kimliği; `hesap:<id>` danışma kilidi; koşullu `update … where kullanildi is null` ile tek tüketim; `dukkan_uyeleri`'ne `rol='calisan'`, `ad`, `kasa_gorur`; pasif üyelik varsa yeniden aktif edilir).
- `src/data/hesap.ts`: `interface Calisan { kullaniciId: string; ad: string; eposta: string; rol: 'sahip' | 'calisan'; kasaGorur: boolean; aktif: boolean }`; `interface CalisanDaveti { id: string; ad: string; eposta: string; kasaGorur: boolean; sonKullanma: string }`; `interface UretilenDavet { kod: string; sonKullanma: string }`; `interface HesapRepo { calisanlariListele(): Promise<Calisan[]>; calisanDavetleri(): Promise<CalisanDaveti[]>; calisanDavetEt(g: { ad: string; eposta: string; kasaGorur: boolean }): Promise<UretilenDavet>; calisanDavetiniIptalEt(davetId: string): Promise<void>; calisanGuncelle(kullaniciId: string, p: { kasaGorur?: boolean; aktif?: boolean; ad?: string }): Promise<void>; musteriDavetiOlustur(musteriId: string): Promise<UretilenDavet> }` (son metot Task 10'da dolar; bu görevde `RepoError('Henüz hazır değil.')`).
- `repo.ts`: `export let hesapRepo: HesapRepo | null = null`; `export function hesapRepoyuAyarla(r: HesapRepo | null): void`. Çıkışta `null`.
- Edge Function `calisan-katil/mantik.ts`: `interface KatilBagimliliklari { denemeKaydet(anahtar: string): Promise<number>; kodGecerliMi(eposta: string, kod: string): Promise<boolean>; kullaniciBul(eposta: string): Promise<{ id: string } | null>; sifreDogrula(eposta: string, sifre: string): Promise<boolean>; kullaniciAc(eposta: string, sifre: string): Promise<{ id: string }>; davetiKullan(eposta: string, kod: string, kullaniciId: string): Promise<string> }`; `async function calisanKatil(g: { eposta: string; kod: string; sifre: string }, b): Promise<{ durum: number; govde: { eposta?: string; hata?: string } }>`. Sıra: e-posta biçimi/`.invalid` → 400 `eposta_gecersiz`; kod 6 rakam değil → 400 `davet_gecersiz`; şifre < 8 → 400 `sifre_kisa`; `denemeKaydet('e:' + eposta)` > 5 → 429 `cok_deneme`; kod geçersiz → 400 `davet_gecersiz`; hesap varsa `sifreDogrula` false → 400 `sifre_yanlis` (şifre **asla** yenilenmez; çalışan kurtarması sahibin yeni davetiyle değil, Supabase "şifremi unuttum" yoluyla — v1'de platform yöneticisi), yoksa `kullaniciAc` (`email_confirm: true`); `davetiKullan`; 200 `{ eposta }`. `index.ts` `davet-kullan/index.ts` ile aynı iskelet (CORS, yalnız POST, yeni/eski anahtar adları, `verify_jwt = false`, gövde loglanmaz). Deneme kaydı mevcut `davet_denemesi_kaydet`'i anahtarla çağırır.

- [ ] **Step 1:** `tests/calisanKatil.test.ts` (sahte bağımlılıklar): 6. denemede 429 ve `kodGecerliMi` çağrılmaz; `a@musteri.usta-defteri.invalid` → 400 `eposta_gecersiz`; yanlış kod → 400, hesap açılmaz; hesap yokken doğru kod → `kullaniciAc` + `davetiKullan` → 200; hesap varken yanlış şifre → 400 `sifre_yanlis`, `davetiKullan` çağrılmaz; hesap varken doğru şifre → 200, `kullaniciAc` çağrılmaz; `' Usta@Ornek.COM '` → `usta@ornek.com`.
- [ ] **Step 2:** `panel.test.mjs`'e: sahip davet eder, `calisan_davet_kullan` (service_role) sonrası yeni kullanıcı `uyeliklerim()`'de `rol: 'calisan'` ve verilen `kasaGorur` ile görünür; aynı kod ikinci kez → `davet_gecersiz`; A dükkânının kodu B dükkânının davetindeki e-postayla tüketilemez; çalışan `calisan_davet_et` / `calisan_guncelle` çağıramaz (`yetki_yok`); sahip kendini güncelleyemez (`kendini_degistiremez`); `aktif: false` yapılan çalışan sonraki `araclari_listele` çağrısında `yetki_yok` alır; `kasaGorur: false` yapılan çalışan `kasa_gunu` → `kasa_yetkisi_yok`; `authenticated` `calisan_davet_kontrol` ve `calisan_davet_kullan`'ı çağıramaz; süresi dolmuş davet kullanılamaz; `calisanlari_listele` yalnız o dükkânın üyelerini döner.
- [ ] **Step 3:** `tests/hesapRepo.test.ts` (PGlite, `pgliteRpc`): `createHesapRepo` ile davet → listede görünür → iptal → listeden düşer; çalışan rolündeki repo `calisanDavetEt` → `RepoError('Bu işlem için yetkiniz yok.')`.
- [ ] **Step 4:** Çalıştır → FAIL. Şema, SQL, izinler, `mantik.ts`, `index.ts`, `hesap.ts` dosyalarını yaz. `tsconfig.json` zaten `supabase/functions`'ı dışarıda tutuyorsa değişmez.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 6: Commit** — `Çalışanlar: sahip davet eder, kasa yetkisi verir/geri alır; çalışan katılımı Edge Function'la`

---

### Task 9: Çalışanlar ekranı ve çalışan katılma sayfası

**Files:**
- Create: `src/panel/CalisanlarSayfasi.tsx`, `src/giris/CalisanKatil.tsx`, `src/lib/davetMesaji.ts`, `tests/davetMesaji.test.ts`
- Modify: `src/App.tsx` (`/ayarlar/calisanlar` oturumlu, `/calisan-katil` girişsiz), `src/screens/settings/SettingsScreen.tsx` (sahipse "Çalışanlar" bağlantısı), `src/giris/oturum.ts` (`calisanHatasiniCevir`)

**Interfaces:**
- Consumes: `hesapRepo` (Task 8), `whatsappLink` (`src/lib/whatsapp.ts`)
- Produces (`davetMesaji.ts`):
  - `function calisanDavetMesaji(g: { dukkanAdi: string; ad: string; kod: string; katilLinki: string; sonKullanma: string }): string` → "Merhaba {ad}, {dukkanAdi} sizi Usta Defteri'ne ekledi.\nKatılmak için: {katilLinki}\nDavet kodu: {kod}\nKod {gg.aa.yyyy} tarihine kadar geçerli."
  - `function musteriDavetMesaji(g: { dukkanAdi: string; kod: string; indirmeLinki: string | null; sonKullanma: string }): string` → "Merhaba, {dukkanAdi} uygulamasına davetlisiniz.\n{indirmeLinki varsa: "Uygulamayı indirin: {link}\n"}Telefon numaranız ve şu kodla girin: {kod}\nKod {gg.aa.yyyy} tarihine kadar geçerli." (Task 10 kullanır.)
  - `function katilLinki(origin: string): string` → `` `${origin}/calisan-katil` ``
- `CalisanlarSayfasi` (yalnız sahip; değilse "Bu sayfayı yalnız dükkân sahibi görür."): üyeler tablosu (Ad, E-posta, Rol, "Kasayı görsün" anahtarı, "Çıkar"/"Geri al"); sahip satırında anahtar ve düğme yok. Bekleyen davetler listesi ("İptal et"). "Çalışan davet et" → form (ad, e-posta, "Kasayı görsün") → sonuç ekranı: kod büyük (`num`, aralıklı), "WhatsApp ile gönder" (telefon sorulur, `whatsappLink(tel, calisanDavetMesaji(...))`), "Kopyala". "Çıkar" onay ister: "{ad} artık dükkâna giremeyecek. Emin misiniz?"
- `CalisanKatil` (girişsiz): e-posta, 6 haneli kod, şifre (2 kez; hesabı varsa "Mevcut şifreniz" ipucu) → `supabase.functions.invoke('calisan-katil')` → `signInWithPassword` → `/`. `calisanHatasiniCevir`: `eposta_gecersiz` → "E-posta geçersiz.", `davet_gecersiz` → "Kod ya da e-posta yanlış. Dükkân sahibinden yeni kod isteyin.", `sifre_yanlis` → "Bu e-postayla hesabınız var: mevcut şifrenizi yazın.", `cok_deneme` / `sifre_kisa` → müşteri metinleriyle aynı. Supabase yoksa (demo) "Bu sayfa yalnız canlı sürümde çalışır."

- [ ] **Step 1:** `tests/davetMesaji.test.ts`: iki mesajın tam metni (sabit tarih `2026-12-04T10:00:00Z` → "04.12.2026"); `indirmeLinki: null` iken indirme satırı yok; `katilLinki('https://panel.ornek')`. `tests/oturum.test.ts`'e `calisanHatasiniCevir` anahtarları.
- [ ] **Step 2:** Çalıştır → FAIL. `davetMesaji.ts` ve `calisanHatasiniCevir`'i yaz → geçer.
- [ ] **Step 3:** Ekranları ve yolları yaz; tokens, `--tap`, açık/koyu mod.
- [ ] **Step 4:** Çalıştır: `npm run typecheck && npm test` → geçer. `npm run dev` (demo) ile Ayarlar'da Çalışanlar bağlantısının görünmediğini, `/calisan-katil`'in demo uyarısını gösterdiğini doğrula.
- [ ] **Step 5: Commit** — `Çalışanlar: yönetim ekranı, WhatsApp ile davet ve katılma sayfası`

---

### Task 10: Müşteriye uygulama daveti (kod, WhatsApp, QR)

**Files:**
- Create: `src/panel/DavetSheet.tsx`, `src/lib/qr.ts`, `tests/qr.test.ts`
- Modify: `package.json` (`uqr`), `supabase/panel.sql` (`musteri_daveti_olustur`), `supabase/test/panel.test.mjs`, `src/data/supabase/hesap.ts`, `src/panel/MusteriDetaySayfasi.tsx`, `src/screens/vehicles/VehicleDetailScreen.tsx` (sahip satırında "Uygulamaya davet et", yalnız `hesapRepo` varken), `.env.example` (`VITE_UYGULAMA_LINKI=`)

**Interfaces:**
- SQL: `musteri_daveti_olustur(p_musteri uuid) returns jsonb` → `{ kod, sonKullanma }` — mevcut `davet_olustur`'u çağırır, son kullanma tarihini davet satırından okur; müşteri `onay_bekliyor` ise `kayit_onay_bekliyor`. Kasa yetkisiz çalışan da üretebilir (spec §8.1: "Panel müşteriye davet üretir").
- `HesapRepo.musteriDavetiOlustur(musteriId)` gerçek olur.
- `qr.ts`: `function qrSvg(metin: string): string` (`uqr` `renderSVG`, kenar boşluğu 2, renkler `currentColor` / şeffaf zemin — koyu modda da okunur olması için QR beyaz kart içinde çizilir); `function musteriQrMetni(indirmeLinki: string, kod: string): string` → `` `${indirmeLinki}${indirmeLinki.includes('?') ? '&' : '?'}kod=${kod}` `` (telefon numarası QR'a girmez).
- `DavetSheet`: "Kod üret" → kod büyük + son kullanma; "WhatsApp ile gönder" (`whatsappLink(customer.phone, musteriDavetMesaji(...))`, `VITE_UYGULAMA_LINKI` boşsa `indirmeLinki: null`); "Kopyala"; QR yalnız `VITE_UYGULAMA_LINKI` doluysa (boşsa "QR için uygulama linki henüz tanımlı değil." gri not). Kod ekranda yalnız bu oturumda görünür; kapatınca tekrar gösterilmez (yeni kod üretilir, eskisi geçersiz olur — sheet bunu tek satırla söyler). Gönderim `repo.logMessage` ile mesaj kaydına yazılmaz (kod gizli kalmalı); zaman çizelgesindeki "davet" olayı `davetler` tablosundan gelir.
- Neden `uqr`: QR üretimi elle yazılmaya değmeyecek kadar ayrıntılı; `uqr` bağımlılıksız, küçük, SVG üretir (çevrimdışı çalışır, dış servise istek yok).

- [ ] **Step 1:** `tests/qr.test.ts`: `qrSvg('abc')` `<svg` ile başlar ve `viewBox` içerir; `musteriQrMetni('https://x.ornek/indir', '123456')` → `https://x.ornek/indir?kod=123456`, `?a=1` olan linkte `&kod=`.
- [ ] **Step 2:** `panel.test.mjs`'e: üye kod üretir, dönen kod `davet_kontrol` (service_role) ile müşterinin telefonunda geçerli; ikinci üretim ilk kodu geçersiz kılar; B üyesi A'nın müşterisine üretemez; bekleyen kayıtta `kayit_onay_bekliyor`.
- [ ] **Step 3:** Çalıştır → FAIL. `npm install uqr`; SQL, `qr.ts`, `hesap.ts`, `DavetSheet`'i yaz.
- [ ] **Step 4:** Çalıştır: `npm run typecheck && npm test && npm --prefix supabase/test test` → geçer.
- [ ] **Step 5: Commit** — `Müşteri daveti: panelden kod üretme, WhatsApp ile gönderme ve QR`

---

### Task 11: Bugün sayfası

**Files:**
- Create: `src/domain/bugun.ts`, `src/panel/BugunSayfasi.tsx`, `tests/bugun.test.ts`
- Modify: `src/App.tsx` (genişte `/` → `BugunSayfasi`, `/araclar` → `AraclarSayfasi`; darda `/` bugünkü gibi araçlar)

**Interfaces:**
- Produces (domain): `interface BugunOzeti { onayBekleyen: WorkOrderSummary[]; hazir: WorkOrderSummary[]; serviste: WorkOrderSummary[]; kabul: WorkOrderSummary[]; uzunSuredir: WorkOrderSummary[] }`; `function bugunOzeti(acik: WorkOrderSummary[], simdi: Date): BugunOzeti` — durum gruplarına ayırır; `hazir` grubunda `readyAt` en eski önde; `uzunSuredir`: 3 günden uzun süredir açık olanlar (açılış en eski önde).
- `BugunSayfasi`: üstte sayaç kartları (Onay bekliyor — amber, Hazır — yeşil, Serviste — mavi, Kabul); altında "Hazır, teslim bekliyor" ve "Onay bekleyen teklifler" listeleri (satır → iş emri; hazırda "WhatsApp ile haber ver" mevcut şablonla); "3 günden uzun süredir açık"; kasa yetkisi varsa yan sütunda bugünün kasası (`getCashDay(bugün)` → giriş, çıkış, beklenen nakit, gün kapalı mı) ve "Alış fiyatı girilmemiş {n} parça" (`listItemsMissingCost`, satır → iş emri). Talepler, randevular ve acil çağrılar için yer Plan 4/6'da eklenir (bu planda boş kutu çizilmez).

- [ ] **Step 1:** `tests/bugun.test.ts`: dört durumdan birer iş emri → her grup 1; iki hazırda `readyAt` eski olan önde; 4 gün önce açılmış iş emri `uzunSuredir`'de, 1 gün önce açılmış değil; boş girdi → hepsi boş.
- [ ] **Step 2:** Çalıştır → FAIL. `bugun.ts`'i yaz → geçer.
- [ ] **Step 3:** `BugunSayfasi`'nı yaz; yolları bağla. Kasa yetkisiz çalışanda kasa sütunu ve maliyet uyarısı hiç istenmez (istek gitmez).
- [ ] **Step 4:** Çalıştır: `npm run typecheck && npm test`. `npm run dev` (demo, "Örnek verileri yükle") ile 1280 px'te Bugün, İş emirleri, Müşteriler, Müşteri detayı, Araçlar sayfalarını açık ve koyu modda tarayıcı panelinde aç; ekran görüntüsü al; konsolda hata olmadığını `read_console_messages` ile doğrula.
- [ ] **Step 5: Commit** — `Panel: Bugün sayfası (onay bekleyen, hazır, uzun süredir açık, kasa özeti)`

---

### Task 12: İnceleme, canlıya kurulum ve uçtan uca doğrulama (kullanıcıyla)

**Files:**
- Modify: `supabase/KURULUM.md` (yedi dosya, `calisan-katil` fonksiyonu, `VITE_UYGULAMA_LINKI`), `PROJE_NOTLARI.md` (Kararlar, Canlı ortam, Sıradaki iş)

**Adımlar (canlı değişiklikleri kullanıcı yapar; ajan yönlendirir ve salt okunur doğrular):**
- [ ] **Step 1:** Codex incelemesi (CLI, salt okunur, `AGENTS.md` sırası). Bulguları tek tek değerlendir; katılınanları testle düzelt, katılmadıklarının nedenini yaz.
- [ ] **Step 2:** Supabase MCP'nin `waibcuudgmjtzetdvvcu` projesine baktığını doğrula (WAFEX değil). Kullanıcı SQL Editor'de yedi dosyanın **hepsini** sırayla çalıştırır: `sema.sql`, `guvenlik.sql`, `islemler.sql`, `uygulama.sql`, `giris.sql`, `panel.sql`, `izinler.sql` (ajan her birini panoya kopyalar). Ajan salt okunur kontrol: `calisan_davetleri` ve `gun_sonu_gecmisi`'nde RLS açık; `anon` yalnız `takip_goruntule` ve `takip_teklif_karari`'yı çağırabilir; `authenticated` `calisan_davet_kontrol` / `calisan_davet_kullan`'ı çağıramaz (`KURULUM.md`'deki sorgu).
- [ ] **Step 3:** Kullanıcı Edge Function'ı yayınlar: panel → Edge Functions → yeni fonksiyon `calisan-katil` → `mantik.ts` + `index.ts`; "Verify JWT" kapalı.
- [ ] **Step 4:** Uçtan uca (Claude in Chrome, `npm run dev`, canlı `.env.local`): sahip girişi → 1280 px panel; Bugün sayaçları test iş emri 2026-0001'i gösterir; Müşteriler'de "Test Müşteri" detaylı alanlarla güncellenir, zaman çizelgesi görünür; müşteri daveti üretilir (WhatsApp linki açılır, gönderilmez); test çalışanı davet edilir (kullanıcının belirlediği deneme e-postasıyla), `/calisan-katil` gizli pencerede kodla katılır, çalışan panelinde Kasa menüsü yok, alış fiyatsız dışarıdan parça ekler; sahip "Alış fiyatı girilmemiş" uyarısından maliyeti girer; sahip çalışanı çıkarır, çalışan sekmesi yenilenince "bağlı değil" görür; aynı günü iki kez kapatınca iz görünür. Test kayıtlarının silinip silinmeyeceği kullanıcıya sorulur.
- [ ] **Step 5:** `PROJE_NOTLARI.md`: Kararlar (çalışan katılımı e-posta + kod + Edge Function; çalışan şifresi davetle yenilenmez; alış fiyatını sonradan sahip girer; gün sonu izi), Canlı ortam (yedi dosya, `calisan-katil`), Sıradaki iş (Plan 4: talep, mesaj, randevu).
- [ ] **Step 6: Commit** — `Kurulum: Plan 3 canlıya alındı (panel, çalışanlar, müşteri daveti)`
