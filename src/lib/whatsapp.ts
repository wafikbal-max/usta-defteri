/**
 * WhatsApp'ta hazır mesajla sohbet açan bağlantı üretir.
 * phone: 90XXXXXXXXXX biçiminde (başında + olmadan).
 * Telefon yoksa sadece mesajla açılır, usta kişiyi kendisi seçer.
 */
export function whatsappLink(phone: string | null | undefined, text: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const q = `text=${encodeURIComponent(text)}`;
  return digits ? `https://wa.me/${digits}?${q}` : `https://wa.me/?${q}`;
}
