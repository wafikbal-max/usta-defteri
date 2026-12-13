// @vitest-environment jsdom
import { createElement as h } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Capacitor } from '@capacitor/core';
import { GirissizEkran } from '../src/giris/GirissizEkran';
import { TanitimSayfasi } from '../src/tanitim/TanitimSayfasi';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }));
vi.mock('../src/giris/GirisEkrani', () => ({ GirisEkrani: () => h('p', null, 'GIRIS') }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const baslik = { level: 1, name: /Dükkânınızın defteri/ };
const bos = { sirketAdi: 'X', whatsapp: '', telefon: '', eposta: '' };

it('web ana sayfasında oturumsuz ziyaretçi tanıtımı görür', async () => {
  render(h(MemoryRouter, { initialEntries: ['/'] }, h(GirissizEkran, {})));
  await screen.findByRole('heading', baslik);
});

it('Usta girişi /giris adresine götürür', async () => {
  render(h(MemoryRouter, { initialEntries: ['/'] }, h(Routes, null,
    h(Route, { path: '/', element: h(GirissizEkran, {}) }),
    h(Route, { path: '/giris', element: h('p', null, 'GIRIS-SAYFA') }),
  )));
  fireEvent.click(await screen.findByRole('button', { name: 'Usta girişi' }));
  await screen.findByText('GIRIS-SAYFA');
});

it.each([
  ['Oturum yüklenemedi', { oturumVar: true }],
  ['Uyarı var', { uyari: 'Bu hesap bir dükkâna bağlı değil' }],
  ['Android', {}],
] as const)('%s → giriş ekranı', (durum, ozellikler) => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(durum === 'Android');
  render(h(MemoryRouter, null, h(GirissizEkran, ozellikler)));
  screen.getByText('GIRIS');
  expect(screen.queryByRole('heading', baslik)).toBeNull();
});

it('WhatsApp yoksa Demo düğmesi yok', () => {
  render(h(MemoryRouter, null, h(TanitimSayfasi, { iletisim: bos })));
  expect(screen.queryByText('Demo isteyin')).toBeNull();
  expect(screen.queryAllByRole('link')).toHaveLength(0);
});

it('WhatsApp varsa Demo bağlantısı hazır mesaj içerir', () => {
  const iletisim = { ...bos, whatsapp: '905550000000' };
  render(h(MemoryRouter, null, h(TanitimSayfasi, { iletisim })));
  expect(screen.getByRole('link', { name: /Demo isteyin/ }).getAttribute('href'))
    .toMatch(/^https:\/\/wa\.me\/905550000000\?text=Merhaba/);
});

it('dört özellik kartı, takip örneği ve üç adım görünür', () => {
  render(h(MemoryRouter, null, h(TanitimSayfasi, {})));
  for (const name of ['İş emri ve teklif', 'Veresiye ve kasa', 'Stok ve parçacı', 'Müşteri uygulaması',
    'Görüşelim', 'Eski kayıtlarınızı aktaralım', 'Kullanmaya başlayın']) {
    screen.getByRole('heading', { name });
  }
  screen.getByLabelText('Örnek takip ekranı');
});
