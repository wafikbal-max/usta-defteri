// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { denemeDurumu } from '../src/domain/deneme';
import { OturumTestSaglayici, type OturumBaglami } from '../src/giris/oturum';
import { DenemeSeridi } from '../src/ui/DenemeSeridi';

const SIMDI = new Date('2026-12-24T12:00:00.000Z');
const sonra = (ms: number) => new Date(SIMDI.getTime() + ms).toISOString();
const GUN = 86_400_000;

describe('denemeDurumu', () => {
  it.each([
    [null, null],
    [undefined, null],
    [sonra(14 * GUN), { bitti: false, kalanGun: 14 }],
    [sonra(3_600_000), { bitti: false, kalanGun: 1 }],
    [sonra(0), { bitti: true, kalanGun: 0 }],
    [sonra(-GUN), { bitti: true, kalanGun: 0 }],
  ])('%s → %o', (bitis, beklenen) => {
    expect(denemeDurumu(bitis, SIMDI)).toEqual(beklenen);
  });
});

describe('DenemeSeridi', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  const BOS = { sirketAdi: 'wafmobil', whatsapp: '', telefon: '', eposta: '' };
  const ac = (denemeBitis: string | null, iletisim = BOS) => {
    vi.useFakeTimers({ now: SIMDI });
    const oturum = { tur: 'usta', uyelik: { denemeBitis }, uyelikler: [] } as unknown as OturumBaglami;
    return render(
      <OturumTestSaglayici value={oturum}>
        <DenemeSeridi iletisim={iletisim} />
      </OturumTestSaglayici>,
    );
  };

  it('kalan günü gösterir, iletişim yoksa bağlantı yok', () => {
    ac(sonra(9 * GUN));
    screen.getByText('Deneme: 9 gün kaldı');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('süre bitince kayıtların durduğunu söyler, iletişim bağlantısı verir', () => {
    ac(sonra(-GUN), { ...BOS, whatsapp: '905550000000', telefon: '905550000000' });
    screen.getByText('Deneme süreniz bitti. Kayıtlarınız duruyor.');
    expect(screen.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toContain('wa.me/905550000000');
    expect(screen.getByRole('link', { name: 'Ara' }).getAttribute('href')).toBe('tel:+905550000000');
  });

  it('süresiz dükkânda hiçbir şey çizmez', () => {
    expect(ac(null).container.textContent).toBe('');
  });
});
