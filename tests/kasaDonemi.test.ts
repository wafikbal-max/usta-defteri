import { describe, expect, it } from 'vitest';
import { donemAraligi, donemBasligi, donemKaydir, donemOzeti, kasaToplamlari, sonrakiDonemVarMi } from '../src/domain/kasaDonemi';

describe('kasa dönemi', () => {
  it('hafta pazartesi başlar, pazar biter', () => {
    // 6 Aralık 2026 pazar
    expect(donemAraligi('hafta', '2026-12-06')).toEqual({ baslangic: '2026-11-30', bitis: '2026-12-06' });
    expect(donemAraligi('hafta', '2026-11-30')).toEqual({ baslangic: '2026-11-30', bitis: '2026-12-06' });
    expect(donemAraligi('hafta', '2026-12-07')).toEqual({ baslangic: '2026-12-07', bitis: '2026-12-13' });
  });

  it('ay ayın 1’inden son gününe', () => {
    expect(donemAraligi('ay', '2026-12-06')).toEqual({ baslangic: '2026-12-01', bitis: '2026-12-31' });
    expect(donemAraligi('ay', '2028-02-10')).toEqual({ baslangic: '2028-02-01', bitis: '2028-02-29' });
  });

  it('gün ve tüm zamanlar', () => {
    expect(donemAraligi('gun', '2026-12-06')).toEqual({ baslangic: '2026-12-06', bitis: '2026-12-06' });
    expect(donemAraligi('tumu', '2026-01-01', '2026-12-06')).toEqual({ baslangic: null, bitis: '2026-12-06' });
  });

  it('kaydırma: ay sonundan geçişte gün taşmaz', () => {
    expect(donemKaydir('ay', '2026-01-31', 1)).toBe('2026-02-01');
    expect(donemKaydir('ay', '2026-01-15', -1)).toBe('2025-12-01');
    expect(donemKaydir('hafta', '2026-12-06', -1)).toBe('2026-11-29');
    expect(donemKaydir('gun', '2026-12-01', -1)).toBe('2026-11-30');
  });

  it('bugünü kapsayan dönemden ileri gidilmez', () => {
    expect(sonrakiDonemVarMi('ay', '2026-12-06', '2026-12-06')).toBe(false);
    expect(sonrakiDonemVarMi('ay', '2026-11-06', '2026-12-06')).toBe(true);
    expect(sonrakiDonemVarMi('hafta', '2026-11-29', '2026-12-06')).toBe(true);
    expect(sonrakiDonemVarMi('tumu', '2026-12-06', '2026-12-06')).toBe(false);
  });

  it('özet: tahsilat, gider, net, yöntem ve gider kategorileri', () => {
    const o = donemOzeti(
      kasaToplamlari([
        { direction: 'giris', method: 'nakit', category: 'tahsilat', amount: 100000 },
        { direction: 'giris', method: 'kart', category: 'tahsilat', amount: 50000 },
        { direction: 'cikis', method: 'nakit', category: 'kira', amount: 30000 },
        { direction: 'cikis', method: 'havale', category: 'kira', amount: 10000 },
        { direction: 'cikis', method: 'nakit', category: 'yemek_cay', amount: 5000 },
      ]),
    );
    expect(o.summary.income).toBe(150000);
    expect(o.summary.expense).toBe(45000);
    expect(o.summary.net).toBe(105000);
    expect(o.summary.byMethod.nakit).toEqual({ income: 100000, expense: 35000 });
    expect(o.giderler).toEqual([
      { category: 'kira', amount: 40000 },
      { category: 'yemek_cay', amount: 5000 },
    ]);
    expect(o.hareketSayisi).toBe(5);
  });

  it('başlıklar', () => {
    expect(donemBasligi('ay', '2026-12-06')).toBe('Aralık 2026');
    expect(donemBasligi('hafta', '2026-12-06')).toBe('30 Kasım – 6 Aralık');
    expect(donemBasligi('tumu', '2026-12-06')).toBe('Tüm zamanlar');
  });
});
