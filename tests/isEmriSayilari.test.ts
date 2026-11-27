import { describe, expect, it } from 'vitest';
import { onayBekleyenSayisi } from '../src/domain/isEmriSayilari';

describe('onayBekleyenSayisi', () => {
  it('rozet onay bekleyen sayısını verir', () => {
    expect(onayBekleyenSayisi({ kabul: 2, serviste: 1, onay_bekliyor: 3, hazir: 0 })).toBe(3);
  });
});
