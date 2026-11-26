import { describe, expect, it } from 'vitest';
import { girisHatasiniCevir, oturumDurumunuBelirle, type MusteriKaydi, type Uyelik } from '../src/giris/oturum';

const uA: Uyelik = { dukkanId: 'dA', dukkanAdi: 'A Servis', rol: 'sahip', kasaGorur: true };
const uB: Uyelik = { dukkanId: 'dB', dukkanAdi: 'B Servis', rol: 'calisan', kasaGorur: false };
const kayit: MusteriKaydi = { musteriId: 'm1', dukkanId: 'dA', dukkanAdi: 'A Servis', kayitDurumu: 'aktif' };

describe('oturumDurumunuBelirle', () => {
  it('tek üyelik → usta', () => {
    expect(oturumDurumunuBelirle([uA], [], null)).toEqual({ tur: 'usta', uyelik: uA });
  });
  it('iki üyelik + seçim yok → dukkan_sec', () => {
    expect(oturumDurumunuBelirle([uA, uB], [], null)).toEqual({ tur: 'dukkan_sec', uyelikler: [uA, uB] });
  });
  it('iki üyelik + geçerli seçim → seçilen usta', () => {
    expect(oturumDurumunuBelirle([uA, uB], [], 'dB')).toEqual({ tur: 'usta', uyelik: uB });
  });
  it('seçim artık üye olunmayan dükkânsa → dukkan_sec', () => {
    expect(oturumDurumunuBelirle([uA, uB], [], 'dX')).toEqual({ tur: 'dukkan_sec', uyelikler: [uA, uB] });
  });
  it('tek üyelik + eski/geçersiz seçim → yine usta', () => {
    expect(oturumDurumunuBelirle([uA], [], 'dX')).toEqual({ tur: 'usta', uyelik: uA });
  });
  it('üyelik yok + müşteri kaydı → musteri', () => {
    expect(oturumDurumunuBelirle([], [kayit], null)).toEqual({ tur: 'musteri', kayitlar: [kayit] });
  });
  it('hem üyelik hem müşteri kaydı → usta', () => {
    expect(oturumDurumunuBelirle([uA], [kayit], null).tur).toBe('usta');
  });
  it('ikisi de yok → girissiz + uyarı', () => {
    expect(oturumDurumunuBelirle([], [], null)).toEqual({ tur: 'girissiz', uyari: 'Bu hesap bir dükkâna bağlı değil.' });
  });
});

describe('girisHatasiniCevir', () => {
  it('yanlış bilgi ve ağ hatası Türkçe', () => {
    expect(girisHatasiniCevir('Invalid login credentials')).toBe('E-posta ya da şifre yanlış.');
    expect(girisHatasiniCevir('TypeError: Failed to fetch')).toBe('Bağlantı yok.');
    expect(girisHatasiniCevir('Load failed')).toBe('Bağlantı yok.');
  });
});
