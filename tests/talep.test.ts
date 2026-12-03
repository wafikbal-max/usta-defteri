import { describe, expect, it } from 'vitest';
import { cevapGirdisiniDogrula } from '../src/data/ortak/dogrulama';
import { RepoError } from '../src/data/types';
import { cevapOzeti, gecerliCevap, gunSecenekleri, talepEylemleri } from '../src/domain/talep';

describe('cevapOzeti', () => {
  it('net fiyat', () => {
    expect(cevapOzeti({ tur: 'net', tutar: 450000 })).toBe('4.500 ₺ (KDV dahil)');
  });
  it('yaklaşık fiyat', () => {
    expect(cevapOzeti({ tur: 'yaklasik', altTutar: 400000, ustTutar: 600000 })).toBe(
      'Yaklaşık 4.000 – 6.000 ₺ (KDV dahil; araç görülünce netleşir)',
    );
  });
  it('yalnız randevu', () => {
    expect(cevapOzeti({ tur: 'randevu' })).toBe('Fiyat araç görüldükten sonra verilecek');
  });
});

describe('cevapGirdisiniDogrula', () => {
  const hata = (f: () => unknown, metin: string) => {
    expect(f).toThrow(RepoError);
    expect(f).toThrow(metin);
  };
  it('net fiyatta tutar zorunlu', () => {
    hata(() => cevapGirdisiniDogrula({ tur: 'net' }), 'Fiyatı yazın.');
    hata(() => cevapGirdisiniDogrula({ tur: 'net', tutar: 0 }), 'Fiyatı yazın.');
  });
  it('yaklaşıkta alt üstten küçük olmalı', () => {
    hata(() => cevapGirdisiniDogrula({ tur: 'yaklasik', altTutar: 600000, ustTutar: 400000 }), 'Alt fiyat üst fiyattan küçük olmalı.');
    hata(() => cevapGirdisiniDogrula({ tur: 'yaklasik', altTutar: 400000, ustTutar: 400000 }), 'Alt fiyat üst fiyattan küçük olmalı.');
  });
  it('önerilen gün varsa aralık zorunlu', () => {
    hata(() => cevapGirdisiniDogrula({ tur: 'randevu', onerilenGun: '2026-12-10' }), 'Sabah mı öğleden sonra mı, seçin.');
  });
  it('not en çok 2000 karakter', () => {
    hata(() => cevapGirdisiniDogrula({ tur: 'randevu', not: 'x'.repeat(2001) }), 'Not çok uzun.');
  });
  it('türüne ait olmayan tutarları atar, notu kırpar', () => {
    expect(cevapGirdisiniDogrula({ tur: 'randevu', tutar: 5, not: '  Gelin bakalım  ' })).toEqual({ tur: 'randevu', not: 'Gelin bakalım' });
    expect(cevapGirdisiniDogrula({ tur: 'net', tutar: 100000, altTutar: 1, not: '   ' })).toEqual({ tur: 'net', tutar: 100000 });
  });
});

describe('gecerliCevap', () => {
  it('en son cevabı verir', () => {
    const c = [
      { id: 'a', olusturma: '2026-12-01T10:00:00Z' },
      { id: 'b', olusturma: '2026-12-02T10:00:00Z' },
      { id: 'c', olusturma: '2026-12-01T12:00:00Z' },
    ];
    expect(gecerliCevap(c)?.id).toBe('b');
  });
  it('boşta null', () => {
    expect(gecerliCevap([])).toBeNull();
  });
});

describe('gunSecenekleri', () => {
  it('aralıkların seçilebilirliğini gün gün verir', () => {
    expect(
      gunSecenekleri([
        { gun: '2026-12-10', aralik: 'sabah', dolu: true },
        { gun: '2026-12-10', aralik: 'ogle', dolu: false },
        { gun: '2026-12-11', aralik: 'sabah', dolu: true },
        { gun: '2026-12-11', aralik: 'ogle', dolu: true },
      ]),
    ).toEqual([
      { gun: '2026-12-10', sabah: false, ogle: true },
      { gun: '2026-12-11', sabah: false, ogle: false },
    ]);
  });
});

describe('talepEylemleri', () => {
  it('yeni arıza talebi: cevapla, iş emrine çevir, iptal; kapatılamaz', () => {
    expect(talepEylemleri({ tur: 'ariza', durum: 'yeni' })).toEqual({ cevapla: true, isEmrineCevir: true, kapat: false, iptal: true });
  });
  it('cevaplanan ve randevu alınan talep kapatılabilir', () => {
    expect(talepEylemleri({ tur: 'ariza', durum: 'cevaplandi' }).kapat).toBe(true);
    expect(talepEylemleri({ tur: 'ariza', durum: 'randevu_alindi' }).kapat).toBe(true);
  });
  it('genel soru iş emrine dönmez', () => {
    expect(talepEylemleri({ tur: 'genel_soru', durum: 'yeni' }).isEmrineCevir).toBe(false);
  });
  it('iş emrine dönmüş, iptal ve kapanmış talepte eylem yok', () => {
    const yok = { cevapla: false, isEmrineCevir: false, kapat: false, iptal: false };
    expect(talepEylemleri({ tur: 'ariza', durum: 'is_emrine_dondu' })).toEqual(yok);
    expect(talepEylemleri({ tur: 'ariza', durum: 'iptal' })).toEqual(yok);
    expect(talepEylemleri({ tur: 'ariza', durum: 'kapandi' })).toEqual(yok);
    expect(talepEylemleri({ tur: 'ariza', durum: 'randevu_alindi' }).cevapla).toBe(false); // SQL yalnız yeni|cevaplandi'ya cevap kabul eder
  });
});
