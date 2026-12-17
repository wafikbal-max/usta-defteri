import { expect, it } from 'vitest';
import { okunanAlanSayisi, ruhsatAyristir, ruhsatOnerileri } from '../src/domain/ruhsat';
import { eksik, iyi, ornek, yamuk } from './destek/ruhsatOrnekleri';

const bugun = new Date(2026, 0, 1);
it('iki sütundaki sahip ve araç değerlerini ayırır', () => {
  const veri = ornek('C.1.2', 'D.1', 'ÖRNEKAD', 'FIAT');
  veri.satirlar.forEach((s, i) => {
    const sol = i % 2 * 200;
    const ust = Math.floor(i / 2) * 20;
    s.kutu = { sol, sag: sol + 100, ust, alt: ust + 16 };
  });
  const b = ruhsatAyristir(veri, bugun);
  expect(b.marka.deger).toBe('FIAT');
  expect(JSON.stringify(b)).not.toContain('ÖRNEKAD');
});
it('boş alanları seçer, dolu alanları korur ve farklı plakayı engeller', () => {
  const b = ruhsatAyristir(iyi, bugun);
  const bos = ruhsatOnerileri(b, {});
  expect(bos.oneriler).toHaveLength(9);
  expect(bos.oneriler.every(o => o.varsayilanSecili)).toBe(true);
  const r = ruhsatOnerileri(b, { plate: '06 XX 999', brand: 'Fiat', year: 2020 });
  expect(r.plakaFarkli).toBe(true);
  expect(r.oneriler.some(o => ['brand', 'plate'].includes(o.alan))).toBe(false);
  expect(r.oneriler.find(o => o.alan === 'year')?.varsayilanSecili).toBe(false);
  expect(ruhsatOnerileri(b, { plate: '34 abc 123' }).plakaFarkli).toBe(false);
});
const oku = (...satirlar: string[]) => ruhsatAyristir(ornek(...satirlar), bugun);

it('konuma göre dokuz araç alanını bulur', () => {
  for (const veri of [iyi, yamuk]) {
    const b = ruhsatAyristir(veri, bugun);
    expect(Object.values(b).every(a => a.guven === 'yuksek')).toBe(true);
    expect(Object.fromEntries(Object.entries(b).map(([k, a]) => [k, a.deger]))).toEqual({
      plaka: '34ABC123', marka: 'FIAT', model: 'DENEME', yil: 2021, sasiNo: 'WVWZZZ1KZ8W000001',
      motorNo: 'TEST456', motorHacmi: '1598', yakit: 'dizel', renk: 'BEYAZ',
    });
    expect(JSON.stringify(b)).not.toMatch(/ÖRNEK|00000000000/);
  }
});

it('eksik ve bozuk okumada temkinli davranır', () => {
  expect(okunanAlanSayisi(oku())).toBe(0);
  expect(ruhsatAyristir(eksik, bugun).sasiNo).toMatchObject({ deger: 'WVWZZZ1KZ8W000001', guven: 'dusuk' });
  const b = oku('ŞASİ NO WVWZZZ1KZ8W00000', 'A 99 ABC 123', 'YAKIT CİNSİ su', 'D.4 1949', 'P.1 10001');
  expect(okunanAlanSayisi(b)).toBe(0);
  expect(b.sasiNo.ham).toBe('WVWZZZ1KZ8W00000');
  expect(oku('MODEL YILI 2028').yil.deger).toBeNull();
  expect(oku('SİLİNDİR HACMİ 49').motorHacmi.deger).toBeNull();
  expect(okunanAlanSayisi(oku('34 abc 123', 'WVWZZZ1KZ8W000001'))).toBe(2);
});

it.each(['DIZEL', 'DİZEL', 'MAZOT'])('yakıt %s', v => {
  expect(oku('P.3 ' + v).yakit.deger).toBe('dizel');
});

it('sahip bölümünü ve kimlik dizilerini ham değerde de tutmaz', () => {
  const b = oku('R', '(C.1.2) ADI ÖRNEKAD', 'C.1.3', '34 ABC 123', 'P.5 X00000000000', 'D.1 FIAT C.1.1 ÖRNEKSOY');
  expect(JSON.stringify(b)).not.toMatch(/ÖRNEK|00000000000|34ABC/);
});
