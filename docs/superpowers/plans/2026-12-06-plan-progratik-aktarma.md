# Plan: Progratik'ten müşteri ve araç aktarma

Tarih: 06.12.2026 · Kaynak: ustanın Progratik "cari listesi" dökümü (CSV ya da CSV'nin yapıştırıldığı `.xlsx`).

## Amaç

Usta panelde Progratik dökümünü yükler, önizlemeyi görür, onaylar; müşteriler ve araçlar sisteme girer.
**Eksik bilgili kartlar da alınır** (kullanıcı kararı, 06.12.2026). Müşteri tekrar gelince panel eksikleri gösterir,
usta onlarla birlikte doldurur.

Kapsam dışı (ustaya sorulacak, `gorusme/SORULAR.md`): bakiyelerin taşınması, TC kimlik no, servis geçmişi ve stok aktarımı.

## Dökümde görülenler (1.675 kart)

| Durum | Ne yapılacak |
|---|---|
| Kodlama bozuk (`Kullanýcý`) | Windows-1252 → Windows-1254 düzeltmesi (yalnız bozuk görünüyorsa) |
| Başlıkta 43, satırlarda 42 alan (`CariTipi` yok) | Alanlar başlık adıyla değil, **ölçülmüş sıra** ile okunur; başlık yalnız doğrulama için |
| `Unvani` içinde tırnaksız virgül ("1,5 CRDI") → 43–46 alanlı satır | Fazla alanlar `Unvani`'ye geri birleştirilir (sonraki alan sayısal olana kadar) |
| Satır içinde satır sonu (7 ve 36 alanlı parçalar) | Ardışık parçalar 42 alana ulaşana kadar birleştirilir; olmazsa satır "alınamadı" |
| Kart başına bir araç; plaka + marka + model + yıl + yakıt + bazen sahip adı `Unvani`'de | Plaka ayrıştırılır; marka, yıl ve yakıt sözlükle çıkarılır; kalan metin araç notuna yazılır |
| Telefon %42 dolu, ad %71 dolu | Telefon **isteğe bağlı** olur; adı olmayan karta geçici ad: `Adsız müşteri` + plaka |
| Aynı telefon birden çok kartta | Tek müşteri, birden çok araç |
| Aynı plaka birden çok kartta (43) | Önizlemede sarı; ilk kart alınır, diğerleri ustaya gösterilir |
| Şasi `EkBilgi1`'de ("ŞASE: …") | Önek atılır, `sasi_no` olur |
| Cari kodu (`CR000123`) | `aktarim_kodu` olarak saklanır: ikinci aktarımda mükerrer oluşmaz |
| TC/VN, Borç/Alacak/Bakiye | Bu planda **alınmaz** |

Gerçek değerler incelemede yalnız biçim olarak görüldü; testlerde adları uydurulmuş satırlar kullanılır.

## Görevler

> Çalışma ağacında `kendi-kaydol` işinden commit'lenmemiş değişiklikler var (`MusteriFormu.tsx`, `giris.sql`, `kayit.sql`…).
> Bu plana başlamadan önce o iş commit'lenir ya da ayrı dala alınır.

### Görev 1 — Telefon isteğe bağlı (veritabanı)
- `sema.sql`: `alter table musteriler alter column telefon drop not null;` (tekrar çalıştırılabilir). Biçim kontrolü
  (`^90[0-9]{10}$`) ve dükkân içi tekillik dizini olduğu gibi kalır (NULL tekilliği bozmaz).
- Yeni sütunlar: `musteriler.aktarim_kodu text`, `araclar.aktarim_kodu text`; `unique (dukkan_id, aktarim_kodu)`.
- `davet_olustur` / `musteri_daveti_olustur`: telefonu yoksa `telefon_yok` hatası.
- `musteri_telefonla`, `davet_eslesen`, `kendi_kaydini_olustur`: NULL telefonla eşleşmediği PGlite testiyle gösterilir.
- Kurtarma/davet akışında telefonsuz müşterinin hiçbir hesaba bağlanamadığı test edilir.

### Görev 2 — Telefon isteğe bağlı (uygulama)
- `src/data/types.ts`: `Customer.phone: string | null`; `NewCustomerInput.phone` boş olabilir.
- `src/data/ortak/dogrulama.ts`: boş telefon = `null`; dolu ama hatalı telefon hata vermeye devam eder.
- Dexie: yeni şema sürümü + geçiş + `tests/migration.test.ts`'e test.
- Telefon kullanan ekranlar (`MusteriFormu`, `MusteriDetaySayfasi`, `MusterilerSayfasi`, `DavetSheet`, `CustomerFields`,
  PDF, WhatsApp düğmeleri): telefon yoksa ara/WhatsApp/davet düğmeleri gizlenir, yerine "Telefon ekle" çıkar.

### Görev 3 — Eksik bilgi uyarısı
- `src/domain/eksikBilgi.ts`: müşteri ve araç için eksik alan listesi (`telefon`, `ad`, `kvkk_onayi`, araçta `marka`, `yil`).
- Müşteri listesi ve detayında amber rozet: "Eksik: telefon, ad". Plaka ile arayınca gelen kartta da görünür.
- Detayda "Eksikleri doldur" düğmesi formu yalnız eksik alanlarla açar.
- Testler: `tests/eksikBilgi.test.ts`.

### Görev 4 — Progratik dökümünü okuma (saf fonksiyonlar)
- `src/domain/progratik/`: `kodlamaDuzelt`, `satirlariBirlestir`, `kartOku`, `plakaAyikla`, `aracMetniCoz`, `telefonNormal`,
  `kartlariGrupla` (telefona göre müşteri; plakaya göre araç).
- `.xlsx` desteği: dosya bir zip, içinden yalnız ilk sayfanın A sütunu okunur. Yeni bağımlılık **eklemeden** tarayıcının
  `DecompressionStream`'i ve `DOMParser` ile yapılır; olmazsa ustaya "CSV olarak kaydedin" denir.
- Çıktı: `{ musteriler, araclar, uyarilar, alinamayanlar }`, her biri kaynak satır numarasıyla.
- Testler: `tests/progratik.test.ts`, uydurulmuş örnek dosyayla (`tests/fixtures/progratik-ornek.csv`): bozuk kodlama,
  kayık başlık, virgüllü unvan, bölünmüş satır, plakasız kart, aynı telefon, aynı plaka.

### Görev 5 — Toplu kayıt (veritabanı)
- `aktarim.sql` (yeni, `kayit.sql`'den sonra, `izinler.sql`'den önce): `progratik_aktar(p_dukkan uuid, p_kayitlar jsonb)`.
  - Yalnız dükkân sahibi çağırabilir; `dukkan_id` hep parametreden değil üyelikten doğrulanır.
  - 500'lük parçalar halinde çağrılır; her parça tek işlem.
  - `aktarim_kodu` zaten varsa kayıt atlanır (tekrar çalıştırmak güvenli).
  - Telefon dükkânda başka bir müşteride varsa yeni müşteri açılmaz, araç o müşteriye bağlanır ve rapora yazılır.
  - Plaka dükkânda varsa araç atlanır, rapora yazılır.
- `izinler.sql`'e yetki satırı, `KURULUM.md`'ye sıra. PGlite testleri: başka dükkâna yazamama, tekrar çalıştırma, mükerrer telefon/plaka.

### Görev 6 — Panel ekranı "Eski programdan aktar"
- Müşteriler sayfasında (yalnız sahip) düğme → dosya seç → önizleme:
  - Üstte sayılar: "1.420 müşteri, 1.490 araç alınacak · 885'inde telefon yok · 31 kart alınamadı".
  - Sekmeler: Alınacak / Eksik bilgili / Alınamadı (nedeniyle). Satıra dokununca kaynak bilgi görünür.
- "Kaydet" → parça parça ilerleme çubuğu → sonuç raporu; rapor indirilebilir (CSV, yalnız cihazda).
- Açık/koyu mod, `tokens.css` renkleri, 44px dokunma alanı.

### Görev 7 — Deneme
- Typecheck + test.
- Canlıda **önce boş bir deneme dükkânına** aktarılır, sayılar kontrol edilir; sonra Ömer Usta dükkânına.
- Codex incelemesi (güvenlik: başka dükkâna yazma; hata: mükerrer, NULL telefon).

## Açık kararlar

- Bakiyeler: ustanın cevabına göre ayrı küçük görev (açılış bakiyesi olarak `cari_hareketler`'e `borc`, not "Progratik devir").
- TC no alınmayacak, ustaya soruluncaya kadar.
