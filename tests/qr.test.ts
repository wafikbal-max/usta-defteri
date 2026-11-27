import { describe, expect, it } from 'vitest';
import { musteriQrMetni, qrSvg } from '../src/lib/qr';

describe('qr', () => {
  it('qrSvg svg üretir', () => {
    const svg = qrSvg('abc');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('viewBox');
  });
  it('musteriQrMetni kodu linke ekler, telefon eklemez', () => {
    expect(musteriQrMetni('https://x.ornek/indir', '123456')).toBe('https://x.ornek/indir?kod=123456');
    expect(musteriQrMetni('https://x.ornek/indir?a=1', '123456')).toBe('https://x.ornek/indir?a=1&kod=123456');
  });
});
