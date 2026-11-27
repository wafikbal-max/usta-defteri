/** QR üretimi (uqr: bağımlılıksız, çevrimdışı SVG; dış servise istek yok). */
import { renderSVG } from 'uqr';

/** Koyu modüller currentColor, zemin şeffaf: QR her iki temada da sabit açık renkli kart içinde çizilir. */
export function qrSvg(metin: string): string {
  return renderSVG(metin, { border: 2, blackColor: 'currentColor', whiteColor: 'transparent' });
}

/** Müşteri QR'ı: indirme linki + davet kodu (telefon numarası QR'a girmez). */
export function musteriQrMetni(indirmeLinki: string, kod: string): string {
  return `${indirmeLinki}${indirmeLinki.includes('?') ? '&' : '?'}kod=${kod}`;
}
