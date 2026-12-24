// Demo talebi formdan gelir (demoTalebi.ts); buradaki bilgiler alt bilgide, deneme şeridinde
// ve gizlilik metninde görünür. Numaralar 90 ile başlayan rakamlardan oluşur.
export interface Iletisim {
  sirketAdi: string;
  whatsapp: string;
  telefon: string;
  eposta: string;
}

export const ILETISIM: Iletisim = {
  sirketAdi: 'wafmobil',
  whatsapp: '905425504777',
  telefon: '905425504777',
  eposta: 'ikbal@wafextr.com',
};

export function demoWhatsAppLinki({ whatsapp }: Iletisim): string | null {
  const mesaj = encodeURIComponent('Merhaba, wafmobil için demo istiyorum.');
  return whatsapp ? `https://wa.me/${whatsapp}?text=${mesaj}` : null;
}

export function telefonLinki({ telefon }: Iletisim): string | null {
  return telefon ? `tel:+${telefon}` : null;
}
