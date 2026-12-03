# Ruhsat okuma — Uygulama planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usta, Android ya da iOS uygulamasında "Ruhsatı okut"a basar, uygulamanın içinde açılan kamerayla ruhsatı çeker; plaka, marka, model, yıl, şasi no, motor no, yakıt, renk ve motor hacmi telefonda (internetsiz) okunup araç formuna dolar, usta kontrol edip kaydeder. Fotoğraf hiçbir yere gönderilmez ve saklanmaz.

**Architecture:** Kamera önizlemesi **uygulamanın kendi ekranında**, web görünümünün kamera erişimiyle (`navigator.mediaDevices.getUserMedia`) çizilir; ayrı kamera uygulamasına geçilmez, ayrı kamera eklentisi gerekmez. Çekilen kare `canvas`'tan JPEG'e çevrilir, uygulamanın geçici klasörüne yazılır (`@capacitor/filesystem`), Google ML Kit metin tanıma ile cihazda okunur (`@capacitor-mlkit/text-recognition`, Android + iOS), geçici dosya hemen silinir. Okunan metin, satır ve konum bilgisiyle saf bir ayrıştırıcıya (`src/domain/ruhsat.ts`) verilir; ayrıştırıcı alan kodlarına, kalıplara ve doğrulama kurallarına göre alanları ve her alanın güvenini çıkarır. Metin tanıma bir arayüzün arkasındadır (`MetinTanima`); testte sahtesi, ileride gerekirse başka bir motor takılır. Veritabanı değişmez: alanlar Plan 3'te araç kaydına eklendi (`vin`, `engineNo`, `fuel`, `color`, `engineSize`).

**Tech Stack:** React 19, TypeScript, Capacitor 8 (Android + iOS), ML Kit Text Recognition v2, Vitest.
Yeni bağımlılıklar (neden): `@capacitor-mlkit/text-recognition` 8.x — Android ve iOS'ta cihaz içi metin tanıma, Capacitor 8 desteği aktif; `@capacitor/filesystem` 8.x (resmî Capacitor eklentisi) — ML Kit görüntüyü dosya yoluyla alıyor, base64 kabul etmiyor.

**Spec:** `docs/superpowers/specs/2026-11-26-usta-defteri-v1-tasarim.md` §8.8 (araç kaydı alanları), §3 (OCR v1 dışındaydı — kullanıcı 03.12.2026'da kapsama aldı: cihazda, uygulamadan çıkmadan, Android + iOS). Ustanın isteği: `gorusme/OZET.md` ("Ruhsat fotoğrafı çekilince araç bilgileri kendiliğinden dolsun").

## Global Constraints

- **KVKK:** ruhsattaki sahibin adı, soyadı ve TC kimlik numarası **ayrıştırılmaz, döndürülmez, loglanmaz, saklanmaz**. Fotoğraf ve geçici dosya okuma bitince (hata olsa bile, `finally`) silinir; Storage'a yüklenmez; `araclar.ruhsat_foto_yolu` kullanılmaz.
- Okunan değer hiçbir zaman kendiliğinden kaydedilmez: önce "Kontrol edin" ekranı, usta onaylar, sonra forma dolar; formdaki mevcut dolu bir alanın üzerine yazmadan önce eski ve yeni değer yan yana gösterilir.
- Yalnız yerel uygulamada (`Capacitor.isNativePlatform()`); web panelde "Ruhsatı okut" düğmesi çizilmez.
- Kamera: arka kamera (`facingMode: 'environment'`), en az 1920 px genişlik istenir (`ideal`). İzin reddedilirse: "Kamera izni verilmedi. Telefon ayarlarından Usta Defteri'ne kamera izni verin." ve "Elle gir" düğmesi.
- Ayrıştırma kuralları `src/domain/ruhsat.ts`'te, saf ve testli. Testlerde **gerçek ruhsat metni yok**: kullanıcının karalanmış fotoğraflarından yalnız düzen (alan kodlarının yerleri) alınır, değerler uydurulur.
- Doğrulama: plaka `normalizePlate` + `isValidPlate`; şasi no 17 karakter `[A-HJ-NPR-Z0-9]` (I, O, Q yok); yıl 1950 – gelecek yıl; motor hacmi 50–10000 cm³; yakıt yalnız `FUEL_LABELS` anahtarları. Geçmeyen değer `null` döner ama okunan ham metin "okundu ama doğrulanamadı" olarak gösterilir.
- iOS: ML Kit yalnız **CocoaPods** destekler; iOS projesi `--packagemanager CocoaPods` ile eklenir, en düşük iOS **15.5**.
- Renk/ölçü yalnız `tokens.css`; açık + koyu mod; dokunma alanı en az `--tap`; metin Türkçe, kısa. Yeni kod Türkçe isimli.
- Her görev sonunda: `npm run typecheck` ve `npm test` geçer. Android'de gerçek cihazda deneme Task 2 ve Task 3'ün parçası.
- Commit: kullanıcı onay verdiyse görev sonunda. Çalışma dalı `ruhsat-okuma` (`main`'den; Plan 4'ten bağımsız).

## Review Focus

1. **Ruhsat yamuk, ters ya da kısmen kadraj dışı:** okunan alanlar boş/eksik gelir, uygulama çökmez, eksik alanlar "okunamadı" görünür, "Tekrar çek" ve "Elle gir" her zaman var. → Task 1 (boş/bozuk metin testleri) ve Task 2.
2. **OCR karışıklıkları:** şasi nosunda `O`↔`0`, `I`↔`1`, `S`↔`5`; plakada boşluk ve küçük harf; "DİZEL" ↔ "DIZEL" ↔ "MAZOT". Düzeltme yalnız kuralın kesin olduğu yerde (şasi nosunda I/O/Q olamaz → 1/0/0), belirsizse güven `dusuk`. → Task 1.
3. **Sahip adı ya da TC no başka alana sızması:** 11 haneli rakam dizisi hiçbir alana yazılmaz; ad satırları (sahip bölümü kodları) atlanır. → Task 1 testi.
4. **Kamera açıkken uygulama arka plana atılır ya da ekran kapanır:** geri dönünce akış kaldığı yerden "Kamera durdu, tekrar başlat" der; kamera akışı ekran kapanınca durdurulur (pil). → Task 2.
5. **Mevcut aracın bilgisiyle çelişen okuma** (araç detayında "Ruhsattan güncelle"): plaka farklıysa "Bu ruhsat başka araca ait görünüyor" uyarısı ve plaka değişmez; diğer alanlar yan yana gösterilir, yalnız seçilenler yazılır. → Task 3 testi.

---

## Dosya yapısı

| Dosya | Sorumluluk |
|---|---|
| `src/domain/ruhsat.ts` (yeni) | OCR sonucundan alanları çıkaran saf ayrıştırıcı ve doğrulamalar. |
| `src/lib/metinTanima.ts` (yeni) | `MetinTanima` arayüzü, ML Kit uygulaması (geçici dosya + temizlik). |
| `src/lib/kamera.ts` (yeni) | `getUserMedia` başlat/durdur, kareyi JPEG `Blob`'a çevir. |
| `src/screens/vehicles/RuhsatTarayici.tsx` (+ `.module.css`) (yeni) | Tam ekran kamera, kadraj çerçevesi, çek, okuma, "Kontrol edin" ekranı. |
| `src/screens/vehicles/AddVehicleSheet.tsx`, `src/panel/AracFormu.tsx`, `src/screens/vehicles/VehicleDetailScreen.tsx` | "Ruhsatı okut" / "Ruhsattan güncelle" bağlantıları. |
| `android/app/src/main/AndroidManifest.xml` | `CAMERA` izni. |
| `ios/` (yeni, Task 4) | Capacitor iOS projesi (CocoaPods), `Info.plist` kamera metni, Podfile 15.5. |
| `tests/ruhsat.test.ts`, `tests/ruhsatTarayici.test.tsx` (yeni) | Ayrıştırıcı ve ekran testleri. |

---

### Task 1: Ruhsat ayrıştırıcı

**Files:**
- Create: `src/domain/ruhsat.ts`, `tests/ruhsat.test.ts`, `tests/destek/ruhsatOrnekleri.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface OcrSatiri { metin: string; kutu: { sol: number; ust: number; sag: number; alt: number } }
  export interface OcrSonucu { metin: string; satirlar: OcrSatiri[] }
  export type Guven = 'yuksek' | 'dusuk';
  export interface OkunanAlan<T> { deger: T | null; ham: string | null; guven: Guven }
  export interface RuhsatBilgisi {
    plaka: OkunanAlan<string>;        // normalize: "34ABC123"
    marka: OkunanAlan<string>;
    model: OkunanAlan<string>;        // ticari adı (tip satırı değil)
    yil: OkunanAlan<number>;
    sasiNo: OkunanAlan<string>;
    motorNo: OkunanAlan<string>;
    yakit: OkunanAlan<FuelType>;      // src/domain/types.ts'teki yakıt birleşimi
    renk: OkunanAlan<string>;
    motorHacmi: OkunanAlan<string>;   // "1598" (cm³, Vehicle.engineSize ile aynı biçim)
  }
  export function ruhsatAyristir(ocr: OcrSonucu, bugun: Date): RuhsatBilgisi;
  export function okunanAlanSayisi(b: RuhsatBilgisi): number; // deger !== null olanlar
  ```
- Yöntem: önce satırlar konumla (üstten alta, soldan sağa) sıralanır. Her alan için ruhsattaki alan kodu (ör. şasi `E`, motor no `P.5`, marka `D.1`, ticari ad `D.3`, yakıt `P.3`, silindir hacmi `P.1`, renk `R`, plaka `A`, model yılı) ve Türkçe etiketi aranır; değer aynı satırda kodun sağında ya da hemen altındaki satırdadır. Kodla bulunamazsa kalıpla yedek arama (17 karakterli şasi, plaka kalıbı). Alan kodları ve etiketleri tek bir tabloda (`RUHSAT_ALANLARI`) durur; kullanıcının karalanmış fotoğraflarıyla Task 1 Step 1'de doğrulanır, gerekirse yalnız bu tablo değişir.
- Sahip bölümü (soyadı, adı, TC kimlik no kodları) ve 11 haneli her rakam dizisi atlanır.

- [ ] **Step 1:** Kullanıcıdan 2–3 ruhsat fotoğrafı al (ad, soyad, TC no karalanmış). Fotoğrafları proje klasörüne **koyma**; geçici olarak ML Kit ile okutup (Task 2 tamamlanmadıysa Android'de basit bir deneme sayfası ya da kullanıcının söylediği alan düzeni ile) yalnız alan kodlarının yerlerini not et. Fotoğraf ve ham metin silinir.
- [ ] **Step 2:** `tests/destek/ruhsatOrnekleri.ts`'e bu düzende **uydurma değerli** 3 örnek `OcrSonucu` yaz (iyi çekim; yamuk çekimde satırların karışık sırada gelmesi; kötü çekimde yarısı eksik). `tests/ruhsat.test.ts`:
  - iyi örnek: 9 alanın hepsi doğru, hepsi `yuksek`;
  - şasi nosu `WVWZZZ1KZ8W0O0O01` (O harfli) → `WVWZZZ1KZ8W000001`, `guven: 'dusuk'`; 16 karakterlik şasi → `deger: null`, `ham` dolu;
  - plaka `34 abc 123` → `34ABC123`; geçersiz plaka → `null`;
  - yakıt `DIZEL`, `DİZEL`, `MAZOT` → `dizel`; tanınmayan yakıt → `null`;
  - yıl 1949 ve gelecek yıl+1 → `null`;
  - örneklerin hiçbir alanında örneğe konan uydurma 11 haneli TC no ve sahip adı geçmez (`JSON.stringify` taraması);
  - boş metin (`{ metin: '', satirlar: [] }`) → bütün alanlar `null`, hata fırlatmaz; `okunanAlanSayisi` 0.
- [ ] **Step 3:** Çalıştır: `npx.cmd vitest run tests/ruhsat.test.ts` → FAIL.
- [ ] **Step 4:** `src/domain/ruhsat.ts`'i yaz.
- [ ] **Step 5:** Çalıştır: `npm run typecheck && npm test` → geçer.
- [ ] **Step 6: Commit** — `Ruhsat: cihazda okunan metinden araç bilgilerini çıkaran ayrıştırıcı (sahip bilgisi atlanır)`

---

### Task 2: Uygulama içi kamera ve cihazda metin tanıma (Android)

**Files:**
- Create: `src/lib/kamera.ts`, `src/lib/metinTanima.ts`, `src/screens/vehicles/RuhsatTarayici.tsx`, `src/screens/vehicles/RuhsatTarayici.module.css`, `tests/ruhsatTarayici.test.tsx`
- Modify: `package.json` (iki bağımlılık), `android/app/src/main/AndroidManifest.xml` (`<uses-permission android:name="android.permission.CAMERA" />`, `<uses-feature android:name="android.hardware.camera" android:required="false" />`)

**Interfaces:**
- Consumes: `ruhsatAyristir`, `OcrSonucu`, `RuhsatBilgisi` (Task 1).
- Produces:
  - `src/lib/kamera.ts`: `async function kameraBaslat(video: HTMLVideoElement): Promise<MediaStream>` (`{ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false }`, `video.playsInline = true`, `muted`); `function kameraDurdur(akis: MediaStream | null): void`; `async function kareYakala(video: HTMLVideoElement): Promise<Blob>` (`image/jpeg`, kalite 0.9, videonun gerçek çözünürlüğünde). İzin reddi `KameraHatasi('izin')`, kamera yok `KameraHatasi('yok')`.
  - `src/lib/metinTanima.ts`: `interface MetinTanima { tani(resim: Blob): Promise<OcrSonucu> }`; `function mlKitMetinTanima(): MetinTanima` — `Filesystem.writeFile({ directory: Directory.Cache, path: 'ruhsat-<uuid>.jpg', data: base64 })` → `TextRecognition.processImage({ path: uri, script: Script.Latin })` → `blocks[].lines[]`'i `OcrSatiri`'ye çevirir (`boundingBox` → `kutu`) → `finally` `Filesystem.deleteFile`. Sonuç ve metin loglanmaz.
  - `RuhsatTarayici` bileşeni: `function RuhsatTarayici(p: { open: boolean; onClose(): void; onSonuc(b: RuhsatBilgisi): void; tanima?: MetinTanima }): JSX.Element` (`tanima` varsayılanı `mlKitMetinTanima()`; test sahtesini verir). Akış: tam ekran siyah zemin, video, ruhsat kartı oranında kadraj çerçevesi ve "Ruhsatı çerçeveye yerleştirin" yazısı → büyük "Çek" düğmesi → donmuş kare + "Okunuyor…" → `okunanAlanSayisi < 3` ise "Okunamadı. Daha aydınlık yerde, düz tutarak tekrar deneyin." + "Tekrar çek" / "Elle gir" → yeterliyse `onSonuc`. `visibilitychange` gizlenince kamera durur; görünür olunca "Kamera durdu" + "Tekrar başlat". Kapanınca akış ve donmuş kare bellekten atılır.

- [ ] **Step 1:** `tests/ruhsatTarayici.test.tsx` (`@testing-library/react`; `kamera.ts` ve `MetinTanima` sahte): sahte tanıma iyi örneği dönünce `onSonuc` 9 alanla çağrılır; boş metin dönünce "Okunamadı" görünür ve `onSonuc` çağrılmaz; kamera izni reddedilince izin metni ve "Elle gir" görünür; kapatınca `kameraDurdur` çağrılır.
- [ ] **Step 2:** Çalıştır → FAIL. Bağımlılıkları kur (`npm install @capacitor-mlkit/text-recognition@^8 @capacitor/filesystem@^8`), dosyaları yaz, `npx.cmd cap sync android`.
- [ ] **Step 3:** Çalıştır: `npm run typecheck && npm test` → geçer.
- [ ] **Step 4:** Android'de gerçek cihazda dene (debug APK): izin sorusu çıkar, önizleme uygulamanın içinde açılır (kamera uygulamasına geçilmez), çekim ve okuma internetsiz (uçak modu) çalışır, APK boyut artışını not et. Geçici klasörde `ruhsat-*.jpg` kalmadığını kontrol et.
- [ ] **Step 5: Commit** — `Ruhsat: uygulama içi kamera ve cihazda ML Kit metin tanıma (Android)`

---

### Task 3: Araç formlarına bağlama ve "Kontrol edin" ekranı

**Files:**
- Create: `src/screens/vehicles/RuhsatKontrol.tsx`
- Modify: `src/domain/ruhsat.ts` (birleştirme kuralı), `tests/ruhsat.test.ts`, `src/screens/vehicles/AddVehicleSheet.tsx`, `src/panel/AracFormu.tsx`, `src/screens/vehicles/VehicleDetailScreen.tsx`, `tests/ruhsatTarayici.test.tsx`

**Interfaces:**
- Produces (`src/domain/ruhsat.ts`):
  ```ts
  export type AracFormAlani = 'plate' | 'brand' | 'model' | 'year' | 'vin' | 'engineNo' | 'fuel' | 'color' | 'engineSize';
  export interface AlanOnerisi { alan: AracFormAlani; mevcut: string | null; okunan: string; guven: Guven; varsayilanSecili: boolean }
  export function ruhsatOnerileri(b: RuhsatBilgisi, mevcut: Partial<Record<AracFormAlani, string | number | null>>): { oneriler: AlanOnerisi[]; plakaFarkli: boolean };
  ```
  Kural: okunan `null` ise öneri yok; mevcut boşsa `varsayilanSecili: true`; mevcut doluysa ve farklıysa `false` (usta seçer); aynıysa öneri yok. `mevcut.plate` dolu ve okunan plaka farklıysa `plakaFarkli: true` ve plaka önerisi listeden çıkar.
- `RuhsatKontrol`: her öneri bir satır (alan adı, okunan değer büyük; mevcut varsa üstü çizili küçük; `dusuk` güvende amber "Kontrol edin"; seçim kutusu), `plakaFarkli` ise üstte kırmızı "Bu ruhsat başka araca ait görünüyor. Plaka değiştirilmedi."; düğmeler "Seçilenleri kullan" / "Vazgeç".
- Bağlantılar (yalnız `Capacitor.isNativePlatform()`): `AddVehicleSheet` en üstte "Ruhsatı okut" (boş formda seçilenler forma dolar); `AracFormu` ve `VehicleDetailScreen` "Ruhsattan güncelle" (seçilenler `updateVehicle` ile değil, forma dolar; kaydetmeyi usta yapar).

- [ ] **Step 1:** `tests/ruhsat.test.ts`'e: boş forma 9 öneri hepsi seçili; mevcut marka "Fiat" okunan "FIAT" → öneri yok (büyük/küçük harf ve Türkçe karakter `tr_kucuk` eşdeğerliğiyle karşılaştırma); mevcut km/yıl farklı → seçili değil; mevcut plaka farklı → `plakaFarkli` ve plaka önerisi yok. `tests/ruhsatTarayici.test.tsx`'e: web ortamında (`isNativePlatform` false) "Ruhsatı okut" düğmesi yok.
- [ ] **Step 2:** Çalıştır → FAIL. Yaz.
- [ ] **Step 3:** Çalıştır: `npm run typecheck && npm test` → geçer.
- [ ] **Step 4:** Android cihazda uçtan uca: yeni araç → ruhsat okut → kontrol → kaydet; mevcut araçta güncelle; açık ve koyu mod ekran görüntüsü.
- [ ] **Step 5:** `PROJE_NOTLARI.md` → Kararlar: "03.12.2026 — Ruhsat okuma v1'e alındı: cihazda (ML Kit), uygulama içi kamera, Android + iOS; sahip adı/TC okunmaz, fotoğraf saklanmaz."
- [ ] **Step 6: Commit** — `Ruhsat: araç formlarında ruhsattan doldurma ve kontrol ekranı`

---

### Task 4: iOS projesi

**Files:**
- Create: `ios/` (`npx.cmd cap add ios --packagemanager CocoaPods`)
- Modify: `ios/App/Podfile` (`platform :ios, '15.5'`), `ios/App/App/Info.plist` (`NSCameraUsageDescription` = "Ruhsatı okutmak için kamera kullanılır."), `capacitor.config.ts` (gerekirse `ios.contentInset`), `AGENTS.md` ve `README.md` (iOS derleme notu)

**Interfaces:**
- Consumes: Task 2 ve 3'ün kodu (değişmez; aynı kod iOS'ta çalışır).
- iOS derlemesi **Mac ve Xcode** ister; geliştirme ortamı Windows. Doğrulama yolları (kullanıcı seçer): bir Mac'te `npx cap open ios` → gerçek iPhone'da çalıştır; ya da bulut derleme (ör. Codemagic) + Apple geliştirici hesabı. Bu görev projeyi hazırlar; gerçek iPhone denemesi Mac/bulut hazır olunca yapılır ve sonucu `PROJE_NOTLARI.md`'ye yazılır.

- [ ] **Step 1:** iOS projesini CocoaPods ile ekle, Podfile ve `Info.plist`'i düzenle, `npx.cmd cap sync ios` (Windows'ta pod kurulumu atlanır; uyarı beklenir).
- [ ] **Step 2:** `AGENTS.md` → Komutlar'a: "iOS: `npm run build` → `npx.cmd cap sync ios` → Mac'te `npx cap open ios` (CocoaPods; ML Kit SPM desteklemiyor)".
- [ ] **Step 3:** Çalıştır: `npm run typecheck && npm test` → geçer (web/Android etkilenmedi).
- [ ] **Step 4:** Mac ya da bulut derleme hazır olduğunda: iPhone'da kamera izni, uygulama içi önizleme (WKWebView `getUserMedia`, iOS 15.5+), okuma ve "Kontrol edin" akışı denenir.
- [ ] **Step 5: Commit** — `iOS: Capacitor iOS projesi (CocoaPods), kamera izni metni`
