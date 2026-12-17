import { describe, expect, it } from 'vitest';
import { girisTuru, sesliOynasinMi } from '../src/giris/girisKarari';

describe('girisTuru', () => {
  const telefon = { yerelUygulama: true, buAcilistaGosterildi: false, hareketAzalt: false };
  it('telefon uygulaması soğuk açılış → video', () => expect(girisTuru(telefon)).toBe('video'));
  it('web sitesi → yok', () => expect(girisTuru({ ...telefon, yerelUygulama: false })).toBe('yok'));
  it('bu açılışta zaten oynadı (yeniden yükleme) → yok', () =>
    expect(girisTuru({ ...telefon, buAcilistaGosterildi: true })).toBe('yok'));
  it('hareket azaltma açık → sabit görsel', () => expect(girisTuru({ ...telefon, hareketAzalt: true })).toBe('sabit'));
});

describe('sesliOynasinMi', () => {
  it('Android, zil açık → sesli', () => expect(sesliOynasinMi({ platform: 'android', cihazSessiz: false })).toBe(true));
  it('Android, sessiz/titreşim/rahatsız etmeyin → sessiz', () =>
    expect(sesliOynasinMi({ platform: 'android', cihazSessiz: true })).toBe(false));
  it('Android, durum öğrenilemedi → sessiz', () => expect(sesliOynasinMi({ platform: 'android' })).toBe(false));
  it('iOS, ambient ses oturumu → sesli (sessiz anahtarına sistem uyar)', () =>
    expect(sesliOynasinMi({ platform: 'ios', iosAmbientAyarlandi: true })).toBe(true));
  it('iOS eski sürüm (ambient yok) → sessiz', () =>
    expect(sesliOynasinMi({ platform: 'ios', iosAmbientAyarlandi: false })).toBe(false));
  it('web → sessiz', () => expect(sesliOynasinMi({ platform: 'web', cihazSessiz: false })).toBe(false));
});
