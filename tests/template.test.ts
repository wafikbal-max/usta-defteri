import { describe, expect, it } from 'vitest';
import { fillTemplate } from '../src/lib/template';
import { whatsappLink } from '../src/lib/whatsapp';

describe('fillTemplate', () => {
  it('bütün alanları doldurur', () => {
    const body =
      'Merhaba {musteri}, {plaka} plakalı aracınız hazır. İş: {is_ozeti}. Tutar: {tutar}. Toplam borç: {bakiye}. {dukkan} {link}';
    const out = fillTemplate(body, {
      musteri: 'Ahmet Bey',
      plaka: '34 ABC 123',
      is_ozeti: 'Fren balatası',
      tutar: '4.500 ₺',
      bakiye: '6.000 ₺',
      dukkan: 'Yıldız Oto',
      link: 'https://ornek.com/x',
    });
    expect(out).toBe(
      'Merhaba Ahmet Bey, 34 ABC 123 plakalı aracınız hazır. İş: Fren balatası. Tutar: 4.500 ₺. Toplam borç: 6.000 ₺. Yıldız Oto https://ornek.com/x',
    );
  });
  it('aynı alan birden çok geçiyorsa hepsini doldurur', () => {
    expect(fillTemplate('{musteri} {musteri}', { musteri: 'Ali' })).toBe('Ali Ali');
  });
  it('değeri verilmeyen bilinen alanı boş bırakır', () => {
    expect(fillTemplate('Bağlantı: {link}.', {})).toBe('Bağlantı: .');
  });
  it('tanınmayan alana dokunmaz', () => {
    expect(fillTemplate('Merhaba {isim}', { musteri: 'Ali' })).toBe('Merhaba {isim}');
  });
});

describe('whatsappLink', () => {
  it('numara ve kodlanmış metinle link üretir', () => {
    expect(whatsappLink('905320000001', 'Aracınız hazır & 4.500 ₺')).toBe(
      'https://wa.me/905320000001?text=Arac%C4%B1n%C4%B1z%20haz%C4%B1r%20%26%204.500%20%E2%82%BA',
    );
  });
  it('numaradaki rakam dışı karakterleri temizler', () => {
    expect(whatsappLink('+90 532 000 00 01', 'a')).toBe('https://wa.me/905320000001?text=a');
  });
  it('numara yoksa genel link üretir', () => {
    expect(whatsappLink('', 'Selam')).toBe('https://wa.me/?text=Selam');
    expect(whatsappLink(null, 'Selam')).toBe('https://wa.me/?text=Selam');
  });
});
