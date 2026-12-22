// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement as h } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { DemoTalepRepo, DemoTalepSatiri } from '../src/data/demoTalep';
import { demoTalepRepoyuAyarla } from '../src/data/repo';
import { createDemoTalepRepo } from '../src/data/supabase/demoTalep';
import { panelMenusu } from '../src/giris/yetki';
import { DemoTalepleriSayfasi } from '../src/panel/DemoTalepleriSayfasi';
import { FeedbackProvider } from '../src/ui/feedback';

afterEach(() => {
  cleanup();
  demoTalepRepoyuAyarla(null);
});

const satir: DemoTalepSatiri = {
  id: 't1', adSoyad: 'Deneme Usta', dukkanAdi: 'Deneme Oto', telefon: '905550000001', sehir: 'Konya', meslek: 'kaportaci',
  calisanSayisi: '2-5', not: 'Öğleden sonra arayın', durum: 'yeni', yoneticiNotu: '', olusturma: '2026-12-22T10:00:00Z',
};
const ac = (yonetici: boolean) => {
  const r = {
    yoneticiMi: vi.fn(async () => yonetici),
    listele: vi.fn(async () => [satir]),
    guncelle: vi.fn(async () => {}),
  } satisfies DemoTalepRepo;
  demoTalepRepoyuAyarla(r);
  render(h(FeedbackProvider, null, h(MemoryRouter, null, h(DemoTalepleriSayfasi))));
  return r;
};

it('yönetici olmayan görmez, liste istenmez', async () => {
  const r = ac(false);
  await screen.findByText('Bu sayfayı yalnız wafmobil yöneticisi görür.');
  expect(r.listele).not.toHaveBeenCalled();
});

it('yönetici listeyi görür, durum ve not kaydeder', async () => {
  const r = ac(true);
  await screen.findByText(/Deneme Usta, Konya/);
  expect(screen.getByRole('link', { name: 'Ara: 0555 000 00 01' }).getAttribute('href')).toBe('tel:+905550000001');
  fireEvent.click(screen.getByRole('button', { name: 'Durum ve not' }));
  fireEvent.change(screen.getByLabelText('Durum'), { target: { value: 'arandi' } });
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Salı aranacak' } });
  fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(r.guncelle).toHaveBeenCalledWith('t1', 'arandi', 'Salı aranacak'));
  await waitFor(() => expect(r.listele).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole('button', { name: 'Müşteri oldu' }));
  await waitFor(() => expect(r.listele).toHaveBeenLastCalledWith('musteri_oldu', expect.anything()));
});

it('menüde yalnız platform yöneticisine görünür', () => {
  const y = { rol: 'sahip', kasaGorur: true, demo: false } as const;
  expect(panelMenusu(y).map((o) => o.yol)).not.toContain('/demo-talepleri');
  expect(panelMenusu(y, true).map((o) => o.yol)).toContain('/demo-talepleri');
});

it('RPC adları ve parametreleri demo.sql ile aynı', async () => {
  const cagir = vi.fn(async () => [] as unknown);
  const r = createDemoTalepRepo({ cagir: cagir as never });
  await r.listele('yeni', { limit: 50, offset: 100 });
  await r.guncelle('t1', 'arandi', 'x');
  expect(cagir.mock.calls).toEqual([
    ['demo_talepleri_listele', { p_durum: 'yeni', p_limit: 50, p_atla: 100 }],
    ['demo_talebi_guncelle', { p_id: 't1', p_durum: 'arandi', p_not: 'x' }],
  ]);
});
