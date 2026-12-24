// @vitest-environment jsdom
import { createElement as h } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Capacitor } from '@capacitor/core';
import { GirissizEkran } from '../src/giris/GirissizEkran';
import { OZELLIKLER } from '../src/tanitim/icerik';
import { GizlilikSayfasi, VERI_SORUMLUSU } from '../src/tanitim/GizlilikSayfasi';
import { TanitimSayfasi } from '../src/tanitim/TanitimSayfasi';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }));
vi.mock('../src/giris/GirisEkrani', () => ({ GirisEkrani: () => h('p', null, 'GIRIS') }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const baslik = { level: 1, name: /müşteriniz telefondan izlesin/i };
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

it('iletişim bilgisi yoksa dışarı giden bağlantı yok; demo formu ve deneme bağlantısı var', () => {
  render(h(MemoryRouter, null, h(TanitimSayfasi, { iletisim: bos })));
  const disari = screen.queryAllByRole('link').filter((a) => /^(https?:|tel:|mailto:)/.test(a.getAttribute('href') ?? ''));
  expect(disari).toHaveLength(0);
  // Üst şerit, açılış, kapanış
  expect(screen.getAllByRole('button', { name: 'Demo isteyin' })).toHaveLength(3);
  const deneme = screen.getAllByRole('link', { name: '14 gün ücretsiz deneyin' });
  expect(deneme.map((a) => a.getAttribute('href'))).toEqual(['/ucretsiz-dene', '/ucretsiz-dene', '/ucretsiz-dene']);
  expect(screen.getByRole('link', { name: 'Müşteri gibi deneyin' }).getAttribute('href')).toBe('#dene');
  expect(screen.getByRole('link', { name: 'Gizlilik' }).getAttribute('href')).toBe('/gizlilik');
});

it('WhatsApp numarası girilirse alt bilgide görünür', () => {
  render(h(MemoryRouter, null, h(TanitimSayfasi, { iletisim: { ...bos, whatsapp: '905550000000' } })));
  expect(screen.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/905550000000\?text=Merhaba/);
});

describe('demo formu', () => {
  const doldur = () => {
    const yaz = (etiket: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(etiket), { target: { value } });
    yaz('Adınız soyadınız', 'Deneme Usta');
    yaz('Dükkânın adı', 'Deneme Oto');
    yaz('Cep telefonu', '0555 000 00 01');
    yaz('Şehir', 'Konya');
    yaz('Ne iş yapıyorsunuz?', 'tamirci');
    fireEvent.click(screen.getByRole('checkbox', { name: /açık rıza/ }));
  };
  const ac = () => {
    render(h(MemoryRouter, null, h(TanitimSayfasi, { iletisim: bos })));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Demo isteyin' })[0]);
    screen.getByRole('dialog', { name: 'Demo isteyin' });
  };
  const gonder = () => fireEvent.submit(screen.getByRole('button', { name: 'Demo iste' }).closest('form')!);
  beforeEach(() => {
    // jsdom'da modal açma yoksa en basit karşılığı
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  });
  afterEach(() => vi.unstubAllGlobals());

  it('gönderilir ve başarı mesajı çıkar', async () => {
    const f = vi.fn(async (_u: string, _a: RequestInit) => new Response('{"tamam":true}'));
    vi.stubGlobal('fetch', f);
    ac();
    doldur();
    gonder();
    expect((await screen.findByRole('status')).textContent).toMatch(/Talebiniz bize ulaştı/);
    expect(JSON.parse(f.mock.calls[0][1].body as string)).toMatchObject({ dukkanAdi: 'Deneme Oto', meslek: 'tamirci', kvkk: true, webSitesi: '' });
  });

  it('hata olursa mesaj çıkar, yazılanlar durur; kapatıp açınca da silinmez', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    ac();
    doldur();
    gonder();
    expect((await screen.findByRole('alert')).textContent).toMatch(/gönderilemedi/);
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getAllByRole('button', { name: 'Demo isteyin' })[1]);
    expect((screen.getByLabelText('Dükkânın adı') as HTMLInputElement).value).toBe('Deneme Oto');
  });

  it('onay kutusu işaretsizse istek gitmez', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    ac();
    doldur();
    fireEvent.click(screen.getByRole('checkbox', { name: /açık rıza/ }));
    gonder();
    expect((await screen.findByRole('alert')).textContent).toMatch(/onay kutusunu/);
    expect(f).not.toHaveBeenCalled();
  });
});

it('gizlilik metni: veri sorumlusu dolu, "Doldurulacak" işareti yok', () => {
  render(h(MemoryRouter, null, h(GizlilikSayfasi)));
  expect(Object.values(VERI_SORUMLUSU).every(Boolean)).toBe(true);
  expect(screen.queryAllByText(/^Doldurulacak:/)).toHaveLength(0);
  screen.getByText(/Muhammed İkbal Bağış/);
});

it('bütün bölümler ve Yakında etiketleri görünür', () => {
  render(h(MemoryRouter, null, h(TanitimSayfasi, {})));
  for (const name of ['Dükkânın bütün defteri tek yerde', 'Bir araç, bir gün', 'Teklifi kendiniz onaylayın',
    'Eski programınızdan geçiş', 'Sık sorulanlar']) {
    screen.getByRole('heading', { level: 2, name });
  }
  expect(screen.getAllByText('Yakında')).toHaveLength(4);
  for (const o of OZELLIKLER) screen.getByText(o.metin);
});
