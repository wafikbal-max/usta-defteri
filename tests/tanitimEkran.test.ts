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

const baslik = { level: 1, name: /müşteriniz arabasını telefondan izlesin/i };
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
  // Sayfa içi bağlantılar ("Nasıl çalışır?") kalır; dışarı giden iletişim bağlantısı olmaz
  const disari = screen.queryAllByRole('link').filter((a) => /^(https?:|tel:|mailto:)/.test(a.getAttribute('href') ?? ''));
  expect(disari).toHaveLength(0);
});

it('WhatsApp varsa Demo bağlantısı hazır mesaj içerir', () => {
  const iletisim = { ...bos, whatsapp: '905550000000' };
  render(h(MemoryRouter, null, h(TanitimSayfasi, { iletisim })));
  expect(screen.getAllByRole('link', { name: /Demo isteyin/ })[0].getAttribute('href'))
    .toMatch(/^https:\/\/wa\.me\/905550000000\?text=Merhaba/);
});

it('bütün bölümler ve Yakında etiketleri görünür', () => {
  render(h(MemoryRouter, null, h(TanitimSayfasi, {})));
  for (const name of ['Bir araç, bir gün', 'Teklifi kendiniz onaylayın', 'Kâğıt defter mi, Usta Defteri mi?',
    'Neler yapabilirsiniz', 'Eski programınızdan geçiş', 'Sık sorulanlar']) {
    screen.getByRole('heading', { level: 2, name });
  }
  expect(screen.getAllByText('Yakında')).toHaveLength(4);
});
