// Demo talebi formdan gelir (demoTalebi.ts); buradaki bilgiler yalnız alt bilgide görünür.
// Kullanıcı gerçek bilgileri verince doldurulur. Numaralar 90 ile başlayan rakamlardan oluşur.
export interface Iletisim {
  sirketAdi: string;
  whatsapp: string;
  telefon: string;
  eposta: string;
}

export const ILETISIM: Iletisim = {
  sirketAdi: 'wafmobil',
  whatsapp: '',
  telefon: '',
  eposta: '',
};

export function demoWhatsAppLinki({ whatsapp }: Iletisim): string | null {
  const mesaj = encodeURIComponent('Merhaba, wafmobil için demo istiyorum.');
  return whatsapp ? `https://wa.me/${whatsapp}?text=${mesaj}` : null;
}

export function telefonLinki({ telefon }: Iletisim): string | null {
  return telefon ? `tel:+${telefon}` : null;
}
