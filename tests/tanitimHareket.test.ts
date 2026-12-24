// @vitest-environment jsdom
import { createElement as h } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { AcilisSahnesi } from '../src/tanitim/bolumler/AcilisSahnesi';
import { GunHikayesi } from '../src/tanitim/bolumler/GunHikayesi';
import { HIKAYE } from '../src/tanitim/icerik';

const asilIO = (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;
const asilMM = window.matchMedia;

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
});

afterEach(() => {
  cleanup();
  (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver = asilIO;
  window.matchMedia = asilMM;
});

it('IntersectionObserver yoksa hikâye adımları görünür sayılır', () => {
  delete (window as unknown as { IntersectionObserver?: unknown }).IntersectionObserver;
  const { container } = render(h(GunHikayesi));
  for (const a of HIKAYE) screen.getByRole('heading', { name: a.adim });
  expect(container.querySelectorAll('[data-gorundu="false"]')).toHaveLength(0);
});

it('hareket azaltılmışsa açılış son karede durur', () => {
  window.matchMedia = vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
  const { container } = render(h(MemoryRouter, null, h(AcilisSahnesi, { demoIste: () => {} })));
  expect(container.querySelector('[data-kare]')?.getAttribute('data-kare')).toBe('yesil');
  expect(screen.getAllByText(/Onaylandı/).length).toBeGreaterThan(0);
});

it('açılış WhatsApp mesajı gösterir, bildirim demez', () => {
  const { container } = render(h(MemoryRouter, null, h(AcilisSahnesi, { demoIste: () => {} })));
  const metin = container.textContent ?? '';
  expect(metin).toMatch(/WhatsApp/);
  expect(metin).toMatch(/Teklifiniz hazır/);
  expect(metin).not.toMatch(/bildirim/i);
});

it('sayfa açıkken hareket azaltma açılırsa döngü durur ve son kare gösterilir', () => {
  let dinleyici: ((e: { matches: boolean }) => void) | undefined;
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: (_: string, f: (e: { matches: boolean }) => void) => { dinleyici = f; },
    removeEventListener: vi.fn(),
  })) as never;
  vi.useFakeTimers();
  try {
    const { container } = render(h(MemoryRouter, null, h(AcilisSahnesi, { demoIste: () => {} })));
    const sahne = () => container.querySelector('[data-kare]')?.getAttribute('data-kare');
    expect(sahne()).toBe('gonder');
    act(() => dinleyici?.({ matches: true }));
    expect(sahne()).toBe('yesil');
    act(() => { vi.advanceTimersByTime(20000); });
    expect(sahne()).toBe('yesil');
  } finally {
    vi.useRealTimers();
  }
});

it('WhatsApp balonu mesaj karesinde görünür katmanda', () => {
  vi.useFakeTimers();
  try {
    const { container } = render(h(MemoryRouter, null, h(AcilisSahnesi, { demoIste: () => {} })));
    act(() => { vi.advanceTimersByTime(3000); });
    const aktif = container.querySelector('[data-aktif="true"]');
    expect(aktif?.textContent).toMatch(/Teklifiniz hazır/);
  } finally {
    vi.useRealTimers();
  }
});
