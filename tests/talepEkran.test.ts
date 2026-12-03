// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { talepRepoyuAyarla } from '../src/data/repo';
import type { TalepDetayi, TalepRepo } from '../src/data/talep';
import { TalepCevapFormu } from '../src/panel/TalepCevapFormu';
import { TalepDetaySayfasi } from '../src/panel/TalepDetaySayfasi';
import { TalepMesajlari } from '../src/panel/TalepMesajlari';
import { FeedbackProvider } from '../src/ui/feedback';

afterEach(() => {
  cleanup();
  talepRepoyuAyarla(null);
});

/** Yalnız testin kullandığı metotları dolduran sahte repo */
function sahteRepo(ek: Partial<TalepRepo> = {}): TalepRepo {
  const hepsi = new Proxy({} as TalepRepo, {
    get: (_h, ad: string) => (ad in ek ? (ek as Record<string, unknown>)[ad] : vi.fn().mockResolvedValue(undefined)),
  });
  talepRepoyuAyarla(hepsi);
  return hepsi;
}

const sarmala = (cocuk: ReturnType<typeof createElement>) => createElement(FeedbackProvider, null, cocuk);

const detay = (durum: TalepDetayi['talep']['durum']): TalepDetayi => ({
  talep: {
    id: 't1', musteriId: 'm1', aracId: 'a1', tur: 'ariza', aciklama: 'Frenden ses geliyor', durum, kaynak: 'musteri',
    isEmriId: durum === 'is_emrine_dondu' ? 'ie1' : null, olusturma: '2026-12-01T10:00:00Z', guncelleme: '2026-12-01T10:00:00Z',
  },
  musteri: { id: 'm1', ad: 'Deneme Müşteri', telefon: '905550000001', whatsapp: true },
  arac: { id: 'a1', plaka: '42TST042', marka: 'Fiat', model: 'Egea' },
  cevaplar: [],
  mesajlar: [],
  medya: [],
  randevular: [],
});

describe('TalepCevapFormu', () => {
  it('yaklaşık fiyatta alt ≥ üst ise uyarır ve göndermez', async () => {
    const talepCevapla = vi.fn();
    sahteRepo({ talepCevapla, randevuDoluluk: vi.fn().mockResolvedValue([]) });
    render(sarmala(createElement(TalepCevapFormu, { talepId: 't1', onGonderildi: () => undefined })));
    fireEvent.click(screen.getByRole('radio', { name: 'Yaklaşık fiyat' }));
    fireEvent.change(screen.getByLabelText(/En az/), { target: { value: '6000' } });
    fireEvent.change(screen.getByLabelText(/En çok/), { target: { value: '4000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cevabı gönder' }));
    expect(await screen.findByText('Alt fiyat üst fiyattan küçük olmalı.')).toBeTruthy();
    expect(talepCevapla).not.toHaveBeenCalled();
  });
});

describe('TalepMesajlari', () => {
  it('kutu boşken Gönder pasif', () => {
    sahteRepo();
    render(sarmala(createElement(TalepMesajlari, { talepId: 't1', mesajlar: [], onGonderildi: () => undefined })));
    expect((screen.getByRole('button', { name: 'Gönder' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Mesaj'), { target: { value: 'Merhaba' } });
    expect((screen.getByRole('button', { name: 'Gönder' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('TalepDetaySayfasi', () => {
  const ac = (d: TalepDetayi) => {
    sahteRepo({ talepDetayi: vi.fn().mockResolvedValue(d), medyaAdresleri: vi.fn().mockResolvedValue({}), randevuDoluluk: vi.fn().mockResolvedValue([]) });
    render(
      sarmala(
        createElement(MemoryRouter, { initialEntries: ['/talep/t1'] }, createElement(Routes, null, createElement(Route, { path: '/talep/:id', element: createElement(TalepDetaySayfasi) }))),
      ),
    );
  };
  it('yeni talepte cevap formu ve "İş emrine çevir" var', async () => {
    ac(detay('yeni'));
    expect(await screen.findByRole('button', { name: 'Cevabı gönder' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'İş emrine çevir' })).toBeTruthy();
  });
  it('iş emrine dönmüş talepte cevap formu ve çevirme yok, iş emri bağlantısı var', async () => {
    ac(detay('is_emrine_dondu'));
    expect(await screen.findByText('İş emrini aç')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cevabı gönder' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'İş emrine çevir' })).toBeNull();
  });
});
