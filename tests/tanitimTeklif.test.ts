// @vitest-environment jsdom
import { createElement as h } from 'react';
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { totals } from '../src/domain/money';
import { formatMoney } from '../src/lib/format';
import { TeklifDenemesi } from '../src/tanitim/bolumler/TeklifDenemesi';
import { ORNEK_TEKLIF } from '../src/tanitim/icerik';

afterEach(cleanup);

const toplam = formatMoney(totals(ORNEK_TEKLIF).gross);
const onayDugmesi = () => screen.getByRole('button', { name: 'Onaylıyorum' }) as HTMLButtonElement;

// Gerçek takip ekranı gibi: teklif bütün olarak onaylanır ya da reddedilir (kalem seçimi yok)
it('toplam bütün kalemlerin totals().gross değeri, kalem seçme kutusu yok', () => {
  render(h(TeklifDenemesi));
  expect(screen.getByTestId('teklif-toplam').textContent).toBe(toplam);
  expect(screen.getAllByRole('checkbox')).toHaveLength(1);
});

it('onay kutusu işaretlenmeden Onaylıyorum pasif', () => {
  render(h(TeklifDenemesi));
  expect(onayDugmesi().disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(onayDugmesi().disabled).toBe(false);
});

it('onay sonrası Onaylandı, baştan al ilk duruma döner', () => {
  render(h(TeklifDenemesi));
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(onayDugmesi());
  screen.getByText('Onaylandı');
  screen.getByText('Müşteri onayladı'); // karar dükkândaki iş emrine düşer
  fireEvent.click(screen.getByRole('button', { name: 'Baştan al' }));
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  expect(onayDugmesi().disabled).toBe(true);
});

it('Onaylamıyorum kararı da gösterilir', () => {
  render(h(TeklifDenemesi));
  fireEvent.click(screen.getByRole('button', { name: 'Onaylamıyorum' }));
  screen.getByText('Onaylanmadı');
  screen.getByText('Müşteri onaylamadı');
  screen.getByRole('button', { name: 'Baştan al' });
});
