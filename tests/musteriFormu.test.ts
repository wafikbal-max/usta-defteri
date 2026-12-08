// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { Customer } from '../src/domain/types';
import { ekBilgiVarMi, MusteriFormu } from '../src/panel/MusteriFormu';
import { FeedbackProvider } from '../src/ui/feedback';

afterEach(() => cleanup());

const musteri = (ek: Partial<Customer> = {}): Customer =>
  ({
    id: 'm1',
    shopId: 'd1',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    name: 'Deneme Müşteri',
    phone: '905550000001',
    whatsappConsent: true,
    ...ek,
  }) as Customer;

const ac = (c?: Customer) =>
  render(
    createElement(
      MemoryRouter,
      null,
      createElement(FeedbackProvider, null, createElement(MusteriFormu, { open: true, onClose: () => undefined, musteri: c })),
    ),
  );

describe('ekBilgiVarMi', () => {
  it('yalnız ad, telefon ve WhatsApp varsa false', () => {
    expect(ekBilgiVarMi(undefined)).toBe(false);
    expect(ekBilgiVarMi(musteri())).toBe(false);
    expect(ekBilgiVarMi(musteri({ kind: 'bireysel', address: '' }))).toBe(false);
  });

  it('başka bir alan doluysa true', () => {
    expect(ekBilgiVarMi(musteri({ address: 'Sanayi Sitesi' }))).toBe(true);
    expect(ekBilgiVarMi(musteri({ kind: 'firma' }))).toBe(true);
    expect(ekBilgiVarMi(musteri({ note: 'Akşam arayın' }))).toBe(true);
    expect(ekBilgiVarMi(musteri({ kvkkConsentAt: '2026-12-01T10:00:00Z' }))).toBe(true);
  });
});

describe('MusteriFormu', () => {
  it('yeni müşteride yalnız ad ve telefon görünür, diğerleri düğmeyle açılır', () => {
    ac();
    expect(screen.getByLabelText('Ad soyad')).toBeTruthy();
    expect(screen.getByLabelText('Telefon')).toBeTruthy();
    expect(screen.queryByLabelText('Adres')).toBeNull();
    expect(screen.queryByLabelText('Not')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Diğer bilgiler/ }));
    expect(screen.getByLabelText('Adres')).toBeTruthy();
    expect(screen.getByLabelText('Not')).toBeTruthy();
  });

  it('ek bilgisi dolu müşteri düzenlenirken diğer bilgiler açık gelir', () => {
    ac(musteri({ address: 'Sanayi Sitesi' }));
    expect(screen.getByLabelText('Adres')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Diğer bilgiler/ })).toBeNull();
  });
});
