// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { talepRepoyuAyarla } from '../src/data/repo';
import type { RandevuSatiri, TalepRepo } from '../src/data/talep';
import { dayKey } from '../src/lib/date';
import { RandevularSayfasi } from '../src/panel/RandevularSayfasi';
import { FeedbackProvider } from '../src/ui/feedback';

afterEach(() => {
  cleanup();
  talepRepoyuAyarla(null);
});

const satir = (id: string, durum: RandevuSatiri['randevu']['durum'], ek: Partial<RandevuSatiri> = {}): RandevuSatiri => ({
  randevu: {
    id, musteriId: 'm1', aracId: 'a1', talepId: null, gun: dayKey(), aralik: 'sabah', durum,
    onerilenGun: null, onerilenAralik: null, not: null, isEmriId: null, olusturma: '2026-12-01T10:00:00Z', guncelleme: '2026-12-01T10:00:00Z',
  },
  musteri: { id: 'm1', ad: `Müşteri ${id}`, telefon: '905550000001' },
  arac: { id: 'a1', plaka: '42TST042', marka: 'Fiat', model: 'Egea' },
  talep: null,
  gunKapali: false,
  kapasiteAsildi: false,
  ...ek,
});

describe('RandevularSayfasi', () => {
  it('kapasite aşıldı ve kapalı gün etiketleri, bekleyen istek sayısı', async () => {
    const liste = [satir('r1', 'onaylandi', { kapasiteAsildi: true, gunKapali: true }), satir('r2', 'istendi')];
    talepRepoyuAyarla(
      new Proxy({} as TalepRepo, {
        get: (_h, ad: string) =>
          ad === 'randevulariListele'
            ? vi.fn().mockResolvedValue(liste)
            : ad === 'bekleyenRandevuIstekleri'
              ? vi.fn().mockResolvedValue(liste.filter((r) => r.randevu.durum === 'istendi'))
              : vi.fn().mockResolvedValue(undefined),
      }),
    );
    render(createElement(FeedbackProvider, null, createElement(MemoryRouter, null, createElement(RandevularSayfasi))));
    expect(await screen.findByText('Bekleyen istekler (1)')).toBeTruthy();
    expect(screen.getByText('Kapasite aşıldı')).toBeTruthy();
    expect(screen.getByText('Bu gün kapalı')).toBeTruthy();
    // Bugünkü onaylı randevuda Geldi ve Gelmedi görünür; istekte Onayla (listede ve bekleyenlerde)
    expect(screen.getByRole('button', { name: 'Geldi' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gelmedi' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Onayla' }).length).toBe(2);
  });
});
