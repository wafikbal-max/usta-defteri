# Usta Defteri

Oto sanayi esnafı için iş emri ve veresiye defteri (PWA). React + Vite + TypeScript, veriler tarayıcıda (IndexedDB / Dexie).

## Çalıştırma

```
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest
npm run build      # tip kontrolü + üretim derlemesi (dist/, service worker dahil)
```

İlk açılışta "Örnek verileri yükle" ile denenebilir.

## Klasörler

| Klasör | Ne var |
| --- | --- |
| `src/domain` | Tipler ve iş kuralları (saf fonksiyonlar): toplam/KDV, bakiye, FIFO tahsilat süresi, durum geçişleri |
| `src/lib` | Yardımcılar: plaka, telefon, para biçimi, şablon doldurma, WhatsApp linki |
| `src/data/types.ts` | **Repo sözleşmesi.** Arayüz sadece bunu bilir |
| `src/data/dexie` | Repo'nun IndexedDB uygulaması; alanlara bölünmüş: `workOrderRepo`, `ledgerRepo`, `stockRepo`, `supplierRepo`, `cashRepo`, ortak `context` ve şema/geçiş `db.ts` |
| `src/data/repo.ts` | Kullanılan repo örneği (Supabase'e geçişte değişecek tek satır) |
| `src/data/seed.ts` | Örnek veriler |
| `src/hooks` | `useQuery` (repo değişince yenilenen okuma), `useWhatsApp` |
| `src/ui` | Ortak bileşenler: Plaka, BottomSheet, onay penceresi, sekme çubuğu… |
| `src/screens` | Ekranlar |
| `tests` | Vitest testleri |

## Temel kurallar

- Para her yerde **kuruş** cinsinden tam sayı.
- Toplamlar ve bakiyeler saklanmaz, kayıtlardan hesaplanır.
- İş emri **teslim** edilince onaylı kalemlerin KDV dahil toplamı kadar `borc` kaydı oluşur; iş emri kilitlenir.
- Teklifteki kalemler müşteri onaylayana kadar toplama girmez. Reddedilenler kayıtta kalır.
- Borç, iş emrinin açıldığı andaki araç sahibine yazılır. Araç satılınca eski borç eski sahipte kalır.

## 2. aşama: stok, parçacı, kasa

- **Stok miktarı saklanmaz**, `stockMovements` toplamından hesaplanır. Hareket silinmez; kalem silinince / adedi azalınca / teklif reddedilince ters hareket (`iade`) yazılır. Stok eksiye düşebilir (uyarı verilir).
- **Dışarıdan alınan parça**: "Şimdi ödedim" → kasadan çıkış, "Parçacıya borçlandım" → parçacı borcu. Kalem silinirse bu para kaydı kalır.
- **Her müşteri ödemesi** aynı işlemde aynı yöntemle kasaya girer; ödeme silinince kasa girişi de silinir.
- **Kâr** (KDV hariç) = parça satışı − parça maliyeti + işçilik. Alış fiyatı bilinmeyen eski parçalar hesaba katılmaz, ayrıca belirtilir. İş emri ekranında varsayılan gizli.
- **Gün sonu**: beklenen nakit = son kapanışta sayılan nakit + o kapanıştan sonraki nakit hareketler (kapanış yoksa sadece o günün hareketleri).
- **Şema sürüm 2**: `db.ts` içindeki `migrateV1toV2` eski parçalara `source: "disaridan"` yazar ve eski ödemeler için kasa girişi oluşturur. Testi: `tests/migration.test.ts`.

## Supabase'e geçiş

1. `src/data/supabase/supabaseRepo.ts` içinde `Repo` arayüzünü uygula (iş kuralları `src/domain`'den aynen kullanılır).
2. `src/data/repo.ts` içinde `createDexieRepo()` yerine onu döndür.
3. `subscribe` için Supabase Realtime kullan.
Her tabloda `shopId` olduğu için RLS politikaları bu alan üzerinden kurulabilir.
