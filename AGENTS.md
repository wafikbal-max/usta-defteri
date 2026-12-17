# Usta Defteri — Ortak çalışma kuralları (Claude + Codex)

Bu dosya **her iki AI ajanı** için ortak kurallardır. Claude bunu `CLAUDE.md` üzerinden, Codex doğrudan okur.
Kural değişirse **sadece bu dosya** güncellenir.

## Proje nedir?

**Usta Defteri**: oto sanayi esnafı (tamirci, kaportacı, elektrikçi, lastikçi) için iş emri, veresiye, stok ve kasa
defteri + dükkânın **müşterisine dönük uygulama**. **Çok dükkânlı** satılacak; ilk müşteri Ömer Usta (Konya).

Hedef konum: Türkiye'de dükkân yönetim programı çok, ama müşteri tarafı (dükkânın uygulaması, canlı araç durumu,
hatırlatma, kampanya, sadakat) neredeyse yok. Biz ikisini tek pakette veriyoruz.

Başlamadan önce oku:
1. `PROJE_NOTLARI.md` — projenin hafızası: alınan kararlar, sıradaki iş. **Çelişki varsa bu dosya geçerli.**
2. `gorusme/OZET.md` — ustanın istekleri (görüşme özeti).
3. `ARASTIRMA.md` — rakipler, ilham alınan özellikler, önerilen aşamalar.
4. `README.md` — kod yapısı ve iş kuralları (para kuruş cinsinden, toplamlar saklanmaz vb.).

## Şu anki durum

- Tek uygulama: React 19 + Vite + TypeScript PWA, Capacitor ile Android APK.
- Veri **yalnız cihazda** (IndexedDB / Dexie). Supabase'e geçiş planlı; her kayıtta `shopId` zaten var.
- Müşteri uygulaması ve dükkân paneli ayrımı henüz yok; yapı kararı `PROJE_NOTLARI.md`'ye yazılacak.

## Klasörler

| Klasör | Ne |
|---|---|
| `src/domain` | İş kuralları, saf fonksiyonlar (toplam/KDV, bakiye, stok, kasa, kâr, durum geçişleri). Arayüzden ve veritabanından bağımsız kalır. |
| `src/data/types.ts` | **Repo sözleşmesi.** Arayüz yalnız bunu bilir. |
| `src/data/dexie/` | Repo'nun cihaz içi (IndexedDB) uygulaması, şema ve sürüm geçişleri (`db.ts`). |
| `src/data/repo.ts` | Kullanılan repo örneği. Supabase'e geçişte değişecek tek yer. |
| `src/screens/`, `src/ui/` | Ekranlar ve ortak bileşenler. |
| `src/styles/tokens.css` | Renk, yazı, boşluk değişkenleri (açık + koyu mod). |
| `tests/` | Vitest testleri. |
| `android/` | Capacitor Android projesi. |
| `ios/` | Capacitor iOS projesi (CocoaPods, en düşük iOS 15.5). |
| `gorusme/` | Ustayla görüşme. Yalnız `OZET.md` ve `SORULAR.md` (sonraki görüşmenin soruları) git'e girer; videolar ve konuşma metinleri kişisel bilgi içerir, git dışında. |

## Komutlar (Windows)

- Windows'ta PowerShell betik engeli var: `npx` yerine **`npx.cmd`** kullan. Güvenlik ayarını değiştirme.
- Geliştirme: `npm run dev` (http://localhost:5173) — `.claude/launch.json` → `usta-defteri-app`
- Tip kontrolü: `npm run typecheck`
- Testler: `npm test`
- Derleme: `npm run build` (tip kontrolü + `dist/`, service worker dahil)
- Android: `npm run build` → `npx.cmd cap sync android` → Android Studio / Gradle
- iOS: `npm run build` → `npx.cmd cap sync ios` → Mac'te `npx cap open ios` → Xcode (CocoaPods; ML Kit SPM desteklemiyor). Windows'ta pod kurulumu atlanır, uyarı normaldir.

**Bir işi "bitti" demeden önce:** `npm run typecheck` ve `npm test` çalıştır, geçtiğini gör.

## Kod kuralları

- **İsimlendirme:** **yeni kod Türkçe** (tablolar, sütunlar, SQL fonksiyonları, yeni dosya/değişken/fonksiyon adları: `talepler`, `randevuOnayla`).
  Mevcut kod İngilizce isimli (`workOrderRepo`, `ledger`); dokunduğun eski dosyada **o dosyanın düzenine uy**. Toplu yeniden adlandırma yapma.
- Arayüz metinleri **Türkçe, sade ve kısa**. Kullanıcılar arasında 60 yaşında usta da var: büyük dokunma alanı
  (`--tap`, en az 44px), az kelime, net düğme.
- İş kuralı `src/domain`'e yazılır ve test edilir; ekranda hesap yapılmaz.
- Para her yerde **kuruş** cinsinden tam sayı. Toplamlar ve bakiyeler saklanmaz, kayıtlardan hesaplanır.
- Veri erişimi yalnız `repo` üzerinden. Bileşen Dexie'ye ya da Supabase'e doğrudan dokunmaz.
- Şema değişikliği = yeni sürüm + geçiş fonksiyonu + test (`tests/migration.test.ts` örneği).
- Gereksiz bağımlılık ekleme; eklemeden önce neden gerektiğini söyle.

## Tasarım

- Renkleri ve ölçüleri elle yazma: `src/styles/tokens.css` değişkenlerini kullan.
- Renk anlamları sabit: mavi = ana eylem, kırmızı = borç/acil, yeşil = hazır/tahsil, amber = onay bekliyor.
- Her ekran açık ve koyu modda çalışmalı.
- Görünüm "kurumsal ve kaliteli" olmalı (ustanın isteği). Seçilen tema: **Plaka Mavisi** renkleri + **Manrope** yazı tipi
  (`tasarim/tema-ornekleri.html` → "Seçilen").

## Güvenlik (kesin kurallar)

- `.env` dosyalarını **okuma, yazdırma, commit'leme**. Örnekler `.env.example`'da.
- Supabase `service_role` anahtarı ve her türlü gizli anahtar **asla** koda, uygulamaya veya git'e girmez.
- (Supabase'e geçince) `anon` rolü hiçbir tabloya doğrudan erişemez; her şey RLS ile.
  **Her dükkân yalnız kendi verisini görür** (`shopId`). Müşteri yalnız kendi araçlarını ve iş emirlerini görür.
  Çalışanın kasa görme yetkisi dükkân sahibinin ayarına bağlıdır.
- RLS'yi gevşeten değişiklik yapma; gerekiyorsa önce sor.
- Canlı veritabanı değişikliği: SQL dosyası yazılır → kullanıcı Supabase SQL Editor'de çalıştırır.
- Kişisel veri (müşteri adı, telefon, plaka, konum) loglara, test verisine ya da örnek dosyalara gerçek haliyle girmez.

## Dokunma

- `node_modules/`, `dist/`, `dev-dist/`, `android/app/build/`
- `gorusme/` içindeki videolar ve `*.txt` konuşma metinleri (yalnız okunur).
- İmza anahtarı ve mağaza ayarları — kullanıcı istemeden değiştirme.

## Git

- Commit mesajları Türkçe ve ne değiştiğini anlatır (ör. "Kasa: gün sonu özetine kart tahsilatları eklendi").
- Kullanıcı istemeden commit / push yapma.
- Önemli bir karar alınınca `PROJE_NOTLARI.md`'ye kısa bir satır ekle.

## İş bölümü

- **Claude:** planlama, yeni özellik, birden çok dosyaya yayılan değişiklik, veritabanı/güvenlik işleri.
- **Codex:** kod inceleme (review), takılınan hatalarda ikinci görüş, net tarif edilmiş küçük işler.

### Codex inceleme yaparken

Şu sırayla bak ve her bulguyu `dosya:satır` + kısa açıklama + önerilen düzeltme ile yaz; önem sırasına diz:
1. **Güvenlik:** başka dükkânın verisine erişim, RLS açığı, anahtar sızıntısı, müşterinin başkasının kaydını görmesi.
2. **Hata:** para hesabı (kuruş, KDV, yuvarlama), bakiye/stok tutarsızlığı, yanlış durum geçişi, kilitli iş emrinin değişmesi,
   şema geçişinde veri kaybı, null kontrolü.
3. **Veri trafiği:** gereksiz tam liste indirme, sık tazeleme (Supabase ücretsiz kotası sınırlı).
4. **Tutarlılık:** renkler elle yazılmış mı, iş kuralı ekrana mı kaçmış, testi var mı, açık/koyu mod.
Bulgu yoksa "sorun bulunmadı" yaz; stil zevki için bulgu uydurma.
