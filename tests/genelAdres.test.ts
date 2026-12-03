// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { genelAdres } from '../src/lib/genelAdres';
import { trackingUrl } from '../src/lib/trackingUrl';

afterEach(() => vi.unstubAllEnvs());

describe('genelAdres', () => {
  it('VITE_GENEL_ADRES verilmişse onu kullanır (sondaki / atılır)', () => {
    vi.stubEnv('VITE_GENEL_ADRES', ' https://panel.ornek-alan.com/ ');
    expect(genelAdres()).toBe('https://panel.ornek-alan.com');
    expect(trackingUrl('abc')).toBe('https://panel.ornek-alan.com/takip/abc');
  });
  it('verilmemişse sayfanın adresine düşer', () => {
    vi.stubEnv('VITE_GENEL_ADRES', '');
    expect(genelAdres()).toBe(window.location.origin);
  });
});
