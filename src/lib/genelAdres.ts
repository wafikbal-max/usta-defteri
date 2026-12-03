/**
 * Dışarıya gönderilen bağlantıların (müşteri takip linki, çalışan katılma linki) kök adresi.
 * Canlıda VITE_GENEL_ADRES (ör. https://panel.alanadi.com) verilir: telefon uygulamasında (Capacitor)
 * sayfanın adresi https://localhost olduğundan bağlantı karşı tarafta açılmazdı.
 * Verilmezse (yerel geliştirme) sayfanın kendi adresi kullanılır.
 */
export function genelAdres(): string {
  const ayar = ((import.meta.env.VITE_GENEL_ADRES as string | undefined) ?? '').trim().replace(/\/+$/, '');
  return ayar || window.location.origin;
}
