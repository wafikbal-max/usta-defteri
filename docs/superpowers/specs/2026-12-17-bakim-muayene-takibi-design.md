# Bakım ve muayene takibi — Tasarım

Tarih: 17.12.2026 · Durum: **onaylandı (17.12.2026)**

## Amaç

Usta, hangi aracın muayenesinin, trafik sigortasının, kaskosunun ya da periyodik bakımının (yağ, filtre, triger…)
yaklaştığını tek listede görür ve müşteriye tek dokunuşla WhatsApp hatırlatması gönderir. Müşteri geri gelir.
(ARASTIRMA.md #6 "Bakım hatırlatma", Türkiye'ye uyarlanmış hali.)

## Bugün olan

- Araç kaydında `inspectionUntil`, `insuranceUntil`, `cascoUntil` var; araç detayında ve araç listesinde renkle
  gösteriliyor (`bitisDurumu`: geçti / 30 gün kaldı / tamam). Liste, hatırlatma ve bakım kaydı yok.

## 1. Bakım kaydı

- Yeni tablo **`bakimlar`** (Dexie: sürüm 4 + geçiş + test; Supabase: `supabase/bakim.sql`).
  Alanlar: `id, shopId, aracId, tur, ad?, yapilanKm?, yapilanTarih, sonrakiKm?, sonrakiTarih?, isEmriId?, not?, createdAt`.
- `tur`: `yag` (yağ + yağ filtresi), `hava_filtresi`, `polen_filtresi`, `yakit_filtresi`, `triger`, `fren_hidroligi`,
  `antifriz`, `diger` (serbest ad).
- Varsayılan aralıklar `src/domain/bakim.ts`'te tek tabloda (ör. yağ 10.000 km / 12 ay, triger 90.000 km / 60 ay).
  Usta kayıt sırasında değiştirebilir; ileride dükkân ayarına taşınabilir.
- **Araç detayı → "Bakım" bölümü:** her bakım türünün son kaydı ve "Sonraki: 120.000 km ya da Mayıs 2027", renkli durum.
  **"Bakım işle"** düğmesi: kalemleri seç (çoklu), km (son bilinen km dolu gelir) ve tarih (bugün); sonraki km/tarih
  otomatik hesaplanır, değiştirilebilir. Geçmiş kayıtlar aynı bölümde açılır.

## 2. Durum hesabı (saf, testli — `src/domain/bakim.ts`)

- **Tahmini güncel km:** iş emirlerindeki km geçmişinden günlük ortalama (en az 2 kayıt, en az 30 gün arayla);
  yoksa son bilinen km.
- Her kalem için durum: `gecti` / `yaklasti` (30 gün ya da 1.000 km kala) / `tamam`; km ve tarihten **önce gelen** geçerli.
- Muayene / sigorta / kasko için mevcut `bitisDurumu` kullanılır.

## 3. "Yaklaşanlar" ekranı

- Yeni sayfa **`/yaklasanlar`** (geniş ekranda panel, dar ekranda telefon görünümü; aynı bileşen).
  Girişler: menüde "Yaklaşanlar" ve "Bugün" sayfasında sayılı kart ("5 araçta muayene / bakım yaklaşıyor").
- Satır: plaka, müşteri, konu (Muayene / Trafik sigortası / Kasko / Yağ bakımı…), tarih ya da km, kalan gün, renk.
  Sekmeler: **Geçmiş** (kırmızı) · **30 gün içinde** (amber).
- **"Hatırlat"** düğmesi WhatsApp'ı hazır mesajla açar, ör.:
  "Merhaba Ahmet Bey, 42 ABC 123 plakalı aracınızın muayenesi 05.01.2027'de bitiyor. Randevu için bize yazabilirsiniz. — Ömer Usta Oto"
  Basılınca kayıt düşülür; satırda "Hatırlatıldı · 12.12" görünür (aynı dönem için tekrar sormaz, yeni dönemde sıfırlanır).
- Veri trafiği: tam araç listesi indirilmez. Supabase'te tarih süzgeçli sorgu + her araç/tür için yalnız son bakım
  kaydını veren görünüm (`security_invoker`).

## 4. Hatırlatma kaydı

- Yeni tablo **`hatirlatmalar`**: `id, shopId, aracId, konu ('muayene' | 'sigorta' | 'kasko' | 'bakim:<tur>'), hedef
  (o dönemin bitiş tarihi ya da km'si), createdAt`; (`aracId, konu, hedef`) tekil.
- WhatsApp'ın gerçekten gönderildiğini bilemeyiz: kayıt "hatırlatma açıldı" anlamındadır.

## Güvenlik

- İki yeni tablo `araclar` ile aynı RLS: dükkân üyesi okur/ekler/günceller, sahibi siler (`dukkan_uyesi_mi`,
  `dukkan_sahibi_mi`). `anon` erişimi yok. Müşteri uygulamasına şimdilik açılmaz.
- Testlerde ve örneklerde gerçek ad, telefon, plaka yok.

## Kapsam dışı (sonraki adım)

- Otomatik (zamanlanmış) bildirim / SMS — Firebase hesabı ve ödeme sözü bildirimiyle birlikte gelecek.
- Müşteri uygulamasında kendi aracının bakım takvimi.
- İş emri teslim edilirken "bakım işle" kısayolu.
- Dükkâna göre özel aralık ayarı.
