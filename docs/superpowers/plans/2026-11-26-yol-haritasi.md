# Usta Defteri v1 — Yol haritası

Tasarım: `docs/superpowers/specs/2026-11-26-usta-defteri-v1-tasarim.md` (onaylandı 26.11.2026).
Tasarım birden çok bağımsız parçadan oluştuğu için v1 yedi plana bölündü. Her plan kendi başına çalışan ve test edilen bir sonuç bırakır.
Her planın sonunda Codex (CLI, salt okunur) inceleme yapar; bulgular değerlendirilir, kullanıcıya commit önerilir.

| # | Plan | Bıraktığı sonuç | Ön koşul |
|---|---|---|---|
| 1 | **Veritabanı temeli** (`2026-11-26-plan-1-veritabani.md`) | Bütün tablolar, RLS, SQL fonksiyonları; PGlite'ta her rol için görebilir/göremez testleri geçiyor | — |
| 2 | Giriş ve Supabase veri katmanı | Supabase projesi kurulu; usta e-posta+şifre, müşteri telefon+davet kodu ile girer (Edge Function); `createSupabaseRepo` mevcut ekranları besler; Manrope yazı tipi | 1, kullanıcının Supabase projesini açması |
| 3 | Web paneli | Geniş ekran usta paneli (Bugün, iş emirleri, müşteriler, araçlar, stok, parçacılar, kasa, ayarlar, çalışanlar ve yetkiler); detaylı müşteri/araç kaydı; zaman çizelgesi | 2 |
| 4 | Talep, mesaj, randevu | Müşteri talebi + fotoğraf/video (Storage), üç tür cevap, mesajlaşma, randevu ve kapasite, randevudan iş emri; panel ve usta mobil ekranları | 3 |
| 5 | Müşteri uygulaması | "Müşteriyim/Ustayım" girişi, araçlarım, canlı durum, kalem kalem teklif onayı, dükkâna yaz, kendi kendine kayıt; takip linki her cihazda | 4 |
| 6 | Bildirim, acil, kampanya | FCM bildirimleri (Edge Function), acil yardım akışı ve paneldeki alarm, kampanya gönderimi ve aylık sınır | 5, kullanıcının Firebase projesini açması |
| 7 | Excel ve yayın | Excel dışa/içe aktarma; Android derleme; Cloudflare Pages'te panel; Ömer Usta pilotu | 6 |
