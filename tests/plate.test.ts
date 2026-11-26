import { describe, expect, it } from 'vitest';
import { formatPlate, isValidPlate, normalizePlate } from '../src/lib/plate';

describe('normalizePlate', () => {
  it('boşlukları siler, büyük harfe çevirir', () => {
    expect(normalizePlate('34 abc 123')).toBe('34ABC123');
  });
  it('tire, nokta gibi işaretleri siler', () => {
    expect(normalizePlate(' 06-a.1234 ')).toBe('06A1234');
  });
  it('Türkçe küçük i ve ı harflerini doğru çevirir', () => {
    // tr-TR'de "i" → "İ", sonra plakaya uygun "I" olmalı
    expect(normalizePlate('35 bik 12')).toBe('35BIK12');
    expect(normalizePlate('35 bık 12')).toBe('35BIK12');
  });
  it('plakada olmayan Türkçe harfleri Latin karşılığına çevirir', () => {
    expect(normalizePlate('16 şçö 45')).toBe('16SCO45');
    expect(normalizePlate('16 ğü 45')).toBe('16GU45');
  });
});

describe('formatPlate', () => {
  it('il, harf ve rakam grubunu boşlukla ayırır', () => {
    expect(formatPlate('34ABC123')).toBe('34 ABC 123');
    expect(formatPlate('06A1234')).toBe('06 A 1234');
    expect(formatPlate('35AB12')).toBe('35 AB 12');
  });
  it('kalıba uymayan metni olduğu gibi bırakır', () => {
    expect(formatPlate('34AB')).toBe('34AB');
  });
});

describe('isValidPlate', () => {
  it('geçerli plakaları kabul eder', () => {
    expect(isValidPlate('34ABC123')).toBe(true);
    expect(isValidPlate('81A1234')).toBe(true);
  });
  it('geçersiz il kodunu ve kalıbı reddeder', () => {
    expect(isValidPlate('99ABC123')).toBe(false);
    expect(isValidPlate('00ABC123')).toBe(false);
    expect(isValidPlate('ABC123')).toBe(false);
    expect(isValidPlate('34ABCD12')).toBe(false);
  });
});
