import { describe, expect, it } from 'vitest';
import { demoWhatsAppLinki, telefonLinki, ILETISIM } from '../src/tanitim/iletisim';

const dolu = { sirketAdi: 'Örnek Yazılım', whatsapp: '905550000000', telefon: '905550000000', eposta: 'iletisim@ornek.test' };
describe('iletişim', () => {
  it('numara boşsa link yok', () => {
    expect(demoWhatsAppLinki({ ...dolu, whatsapp: '' })).toBeNull();
    expect(telefonLinki({ ...dolu, telefon: '' })).toBeNull();
  });
  it('WhatsApp linki hazır mesajla', () =>
    expect(demoWhatsAppLinki(dolu)).toBe('https://wa.me/905550000000?text=Merhaba%2C%20Usta%20Defteri%20i%C3%A7in%20demo%20istiyorum.'));
  it('telefon linki', () => expect(telefonLinki(dolu)).toBe('tel:+905550000000'));
  it('varsayılan ayar yer tutucu (gerçek numara yok)', () => expect(ILETISIM.whatsapp).toBe(''));
});
