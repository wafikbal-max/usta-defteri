import { describe, expect, it } from 'vitest';
import { formatPhone, normalizePhone } from '../src/lib/phone';

describe('normalizePhone', () => {
  it('başında 0 olan numarayı çevirir', () => {
    expect(normalizePhone('0532 000 00 01')).toBe('905320000001');
  });
  it('+90 ile yazılanı çevirir', () => {
    expect(normalizePhone('+90 (532) 000-00-01')).toBe('905320000001');
  });
  it('00 90 ile yazılanı çevirir', () => {
    expect(normalizePhone('0090 532 000 0001')).toBe('905320000001');
  });
  it('başında 0 olmayan 10 haneliyi çevirir', () => {
    expect(normalizePhone('532 000 00 01')).toBe('905320000001');
  });
  it('zaten doğru biçimdekini bozmaz', () => {
    expect(normalizePhone('905320000001')).toBe('905320000001');
  });
  it('eksik ya da fazla haneliyi reddeder', () => {
    expect(normalizePhone('0532 000 00')).toBeNull();
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone('0532 000 00 0123')).toBeNull();
  });
});

describe('formatPhone', () => {
  it('okunur biçimde gösterir', () => {
    expect(formatPhone('905320000001')).toBe('0532 000 00 01');
  });
});
