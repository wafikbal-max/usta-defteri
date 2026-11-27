import { describe, expect, it } from 'vitest';
import { formatMoney, kurusToInput, parseMoney } from '../src/lib/format';

describe('formatMoney', () => {
  it('kuruşsuz tutarı binlik ayırıcıyla gösterir', () => {
    expect(formatMoney(450000)).toBe('4.500 ₺');
    expect(formatMoney(12345600)).toBe('123.456 ₺');
    expect(formatMoney(0)).toBe('0 ₺');
  });
  it('kuruşu virgülle gösterir', () => {
    expect(formatMoney(450050)).toBe('4.500,50 ₺');
    expect(formatMoney(5)).toBe('0,05 ₺');
  });
  it('negatif tutarı eksiyle gösterir', () => {
    expect(formatMoney(-150000)).toBe('-1.500 ₺');
  });
});

describe('parseMoney', () => {
  it('farklı yazımları kuruşa çevirir', () => {
    expect(parseMoney('4500')).toBe(450000);
    expect(parseMoney('4.500')).toBe(450000);
    expect(parseMoney('4500,5')).toBe(450050);
    expect(parseMoney('4.500,75')).toBe(450075);
    expect(parseMoney('4.500 ₺')).toBe(450000);
  });
  it('geçersiz metni reddeder', () => {
    expect(parseMoney('')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('4,555')).toBeNull();
    expect(parseMoney('-50')).toBeNull();
  });
  it('kurusToInput ile gidiş-dönüş tutarlı', () => {
    for (const k of [0, 5, 450000, 450050, 123456789]) {
      expect(parseMoney(kurusToInput(k))).toBe(k);
    }
  });
});

import { gunAyYil } from '../src/lib/date';
describe('gunAyYil', () => {
  it('YYYY-MM-DD → GG.AA.YYYY', () => {
    expect(gunAyYil('2027-03-01')).toBe('01.03.2027');
  });
});
