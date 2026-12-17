// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { Capacitor } from '@capacitor/core';
import { OturumTestSaglayici, type OturumBaglami } from '../src/giris/oturum';
import { GirisAnimasyonu } from '../src/giris/GirisAnimasyonu';
import { GIRIS_BAYRAGI, GIRIS_SABIT, OTURUM_BEKLEME_MS } from '../src/giris/girisKarari';

const sorgula = vi.fn();
vi.mock('@capacitor/core', async (asil) => {
  const m = await asil<typeof import('@capacitor/core')>();
  return { ...m, registerPlugin: () => ({ sorgula: (...a: unknown[]) => sorgula(...a) }) };
});

let play: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
  sorgula.mockResolvedValue({ sessiz: false });
  play = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: play });
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLMediaElement.prototype, 'load', { configurable: true, value: vi.fn() });
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function oturum(tur: 'yukleniyor' | 'girissiz') {
  return { tur, yenile: vi.fn(), cikis: vi.fn() } as unknown as OturumBaglami;
}

function ciz(tur: 'yukleniyor' | 'girissiz' = 'girissiz') {
  const r = render(
    <OturumTestSaglayici value={oturum(tur)}>
      <GirisAnimasyonu />
    </OturumTestSaglayici>,
  );
  return { ...r, yenidenCiz: (t: 'yukleniyor' | 'girissiz') => r.rerender(
    <OturumTestSaglayici value={oturum(t)}>
      <GirisAnimasyonu />
    </OturumTestSaglayici>,
  ) };
}

it('soğuk açılışta videoyu kontrolsüz oynatır, bitince kararıp kalkar ve kaynağı bırakır', async () => {
  const { container } = ciz();
  const video = container.querySelector('video')!;
  expect(video).toBeTruthy();
  expect(video.hasAttribute('controls')).toBe(false);
  expect(video.getAttribute('poster')).toBe(GIRIS_SABIT);
  await act(async () => {});
  expect(play).toHaveBeenCalledTimes(1);
  expect(video.muted).toBe(false); // zil açık → korna sesi
  expect(sessionStorage.getItem(GIRIS_BAYRAGI)).toBe('1');

  fireEvent.ended(video);
  await act(async () => vi.advanceTimersByTime(500));
  expect(container.querySelector('video')).toBeNull();
  expect(HTMLMediaElement.prototype.load).toHaveBeenCalled();
});

it('cihaz sessizdeyse video sessiz oynar', async () => {
  sorgula.mockResolvedValue({ sessiz: true });
  const { container } = ciz();
  await act(async () => {});
  expect(play).toHaveBeenCalled();
  expect(container.querySelector('video')!.muted).toBe(true);
});

it('video yüklenemezse sabit görsele geçer', async () => {
  const { container } = ciz();
  fireEvent.error(container.querySelector('video')!);
  expect(container.querySelector('video')).toBeNull();
  expect(container.querySelector('img')!.getAttribute('src')).toBe(GIRIS_SABIT);
});

it('oturum hâlâ yükleniyorsa bekler, hazır olunca geçer', async () => {
  const { container, yenidenCiz } = ciz('yukleniyor');
  await act(async () => {});
  fireEvent.ended(container.querySelector('video')!);
  await act(async () => vi.advanceTimersByTime(OTURUM_BEKLEME_MS / 2));
  expect(container.firstChild).not.toBeNull();
  yenidenCiz('girissiz');
  await act(async () => vi.advanceTimersByTime(500));
  expect(container.firstChild).toBeNull();
});

it('aynı açılışta ikinci kez (yeniden yükleme) gösterilmez', () => {
  sessionStorage.setItem(GIRIS_BAYRAGI, '1');
  const { container } = ciz();
  expect(container.firstChild).toBeNull();
});

it('web sitesinde gösterilmez', () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  const { container } = ciz();
  expect(container.firstChild).toBeNull();
});
