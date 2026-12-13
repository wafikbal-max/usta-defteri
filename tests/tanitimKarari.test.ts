import { describe, expect, it } from 'vitest';
import { tanitimGosterilsinMi } from '../src/giris/tanitimKarari';

const web = { yerelUygulama: false };
describe('tanitimGosterilsinMi', () => {
  it('web, kök adres, oturum yok → tanıtım', () => expect(tanitimGosterilsinMi({ ...web, yol: '/' })).toBe(true));
  it('Android uygulaması → asla', () => expect(tanitimGosterilsinMi({ yerelUygulama: true, yol: '/' })).toBe(false));
  it('iç adres → giriş', () => expect(tanitimGosterilsinMi({ ...web, yol: '/is-emirleri' })).toBe(false));
  it('/giris → giriş', () => expect(tanitimGosterilsinMi({ ...web, yol: '/giris' })).toBe(false));
  it('oturum açık ama yüklenemedi → giriş', () => expect(tanitimGosterilsinMi({ ...web, yol: '/', oturumVar: true })).toBe(false));
  it('uyarı var → giriş', () => expect(tanitimGosterilsinMi({ ...web, yol: '/', uyari: 'Bu hesap bir dükkâna bağlı değil' })).toBe(false));
});
