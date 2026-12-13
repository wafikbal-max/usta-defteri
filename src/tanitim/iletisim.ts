// Kullanıcı gerçek bilgileri verince doldurulur. Numaralar 90 ile başlayan rakamlardan oluşur.
export interface Iletisim {
  sirketAdi: string;
  whatsapp: string;
  telefon: string;
  eposta: string;
}

export const ILETISIM: Iletisim = {
  sirketAdi: 'Usta Defteri',
  whatsapp: '',
  telefon: '',
  eposta: '',
};

export function demoWhatsAppLinki({ whatsapp }: Iletisim): string | null {
  const mesaj = encodeURIComponent('Merhaba, Usta Defteri için demo istiyorum.');
  return whatsapp ? `https://wa.me/${whatsapp}?text=${mesaj}` : null;
}

export function telefonLinki({ telefon }: Iletisim): string | null {
  return telefon ? `tel:+${telefon}` : null;
}
