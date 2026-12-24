import { describe, expect, it } from 'vitest';
import { demoWhatsAppLinki, telefonLinki, ILETISIM } from '../src/tanitim/iletisim';

const dolu = { sirketAdi: 'Örnek Yazılım', whatsapp: '905550000000', telefon: '905550000000', eposta: 'iletisim@ornek.test' };
describe('iletişim', () => {
  it('numara boşsa link yok', () => {
    expect(demoWhatsAppLinki({ ...dolu, whatsapp: '' })).toBeNull();
    expect(telefonLinki({ ...dolu, telefon: '' })).toBeNull();
  });
  it('WhatsApp linki hazır mesajla', () =>
    expect(demoWhatsAppLinki(dolu)).toBe('https://wa.me/905550000000?text=Merhaba%2C%20wafmobil%20i%C3%A7in%20demo%20istiyorum.'));
  it('telefon linki', () => expect(telefonLinki(dolu)).toBe('tel:+905550000000'));
  it('yayındaki iletişim bilgileri geçerli biçimde', () => {
    expect(ILETISIM.whatsapp).toMatch(/^905[0-9]{9}$/);
    expect(ILETISIM.telefon).toMatch(/^905[0-9]{9}$/);
    expect(ILETISIM.eposta).toBe('ikbal@wafextr.com');
  });
});
