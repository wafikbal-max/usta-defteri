# Claude için

Ortak kurallar (Claude ve Codex aynı kuralları kullanır):

@AGENTS.md

## Sadece Claude için

- Yeni bir oturuma başlarken `PROJE_NOTLARI.md` → "Sıradaki iş" bölümüne bak.
- Codex eklentisi kuruluysa: büyük bir değişikliği bitirince, commit'ten önce kullanıcıya Codex incelemesi öner.
  Codex'in bulgularını tek tek değerlendir; katılmadığın bulgu varsa nedenini söyle.
- Supabase MCP bağlantısı **salt okunur** kullanılır: veritabanı değişikliğini SQL dosyası olarak hazırla,
  kullanıcı SQL Editor'den çalıştırır. Bağlantının doğru hesaba/projeye baktığını işe başlamadan kontrol et
  (WAFEX projesiyle karıştırma).
