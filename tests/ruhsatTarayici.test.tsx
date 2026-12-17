// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { kameraBaslat, kameraDurdur, KameraHatasi } from '../src/lib/kamera';
import { RuhsatTarayici } from '../src/screens/vehicles/RuhsatTarayici';
import { iyi, ornek } from './destek/ruhsatOrnekleri';
import { okunanAlanSayisi } from '../src/domain/ruhsat';
import { RuhsatKontrol } from '../src/screens/vehicles/RuhsatKontrol';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Script, TextRecognition } from '@capacitor-mlkit/text-recognition';
import { mlKitMetinTanima } from '../src/lib/metinTanima';

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Filesystem: { writeFile: vi.fn(), deleteFile: vi.fn() },
}));
vi.mock('@capacitor-mlkit/text-recognition', () => ({
  Script: { Latin: 'LATIN' }, TextRecognition: { processImage: vi.fn() },
}));

it('tanıma başarısız olsa da geçici dosyayı siler', async () => {
  vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri: 'file:///ornek.jpg' });
  vi.mocked(TextRecognition.processImage).mockRejectedValueOnce(new Error('hata'));
  await expect(mlKitMetinTanima().tani(new Blob(['test']))).rejects.toThrow('hata');
  const { path, directory } = vi.mocked(Filesystem.writeFile).mock.calls[0][0];
  expect(path).toMatch(/^ruhsat-.*\.jpg$/);
  expect(directory).toBe(Directory.Cache);
  expect(Filesystem.deleteFile).toHaveBeenCalledWith({ path, directory });
});

it('kontrolden önce aktarmaz ve yalnız seçilen alanları iletir', async () => {
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri: 'file:///ornek.jpg' });
  vi.mocked(TextRecognition.processImage).mockResolvedValueOnce({
    text: iyi.metin, blocks: [],
  } as Awaited<ReturnType<typeof TextRecognition.processImage>>);
  const aktar = vi.fn();
  render(<RuhsatKontrol guncelle mevcut={{ plate: '06 XX 999', year: 2020 }} onSec={aktar} />);
  fireEvent.click(screen.getByText('Ruhsattan güncelle'));
  fireEvent.click(await screen.findByText('Çek'));
  await screen.findByText(/başka araca/);
  expect(TextRecognition.processImage).toHaveBeenCalledWith({ path: 'file:///ornek.jpg', script: Script.Latin });
  expect(aktar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText(/Marka/));
  fireEvent.click(screen.getByText('Seçilenleri kullan'));
  expect(aktar).toHaveBeenCalledWith({
    model: 'DENEME', vin: 'WVWZZZ1KZ8W000001', engineNo: 'TEST456', engineSize: '1598', fuel: 'dizel', color: 'BEYAZ',
  });
});

it('webde tarama düğmesi çizmez', () => {
  render(<RuhsatKontrol mevcut={{}} onSec={vi.fn()} />);
  expect(screen.queryByText('Ruhsatı okut')).toBeNull();
});

vi.mock('../src/lib/kamera', async importOriginal => ({
  ...await importOriginal<typeof import('../src/lib/kamera')>(),
  kameraBaslat: vi.fn(), kameraDurdur: vi.fn(), kareYakala: async () => new Blob(),
}));

const akis = {} as MediaStream;
beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.mocked(kameraBaslat).mockResolvedValue(akis);
  URL.createObjectURL = vi.fn(() => 'blob:ornek');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

function ac(veri = iyi) {
  const sonuc = vi.fn();
  const ekran = render(<RuhsatTarayici open onClose={vi.fn()} onSonuc={sonuc} tanima={{ tani: async () => veri }} />);
  return { sonuc, ekran };
}

it('dokuz alanı iletir', async () => {
  const { sonuc } = ac();
  fireEvent.click(await screen.findByText('Çek'));
  await vi.waitFor(() => expect(sonuc).toHaveBeenCalledOnce());
  expect(okunanAlanSayisi(sonuc.mock.calls[0][0])).toBe(9);
});

it('boş görüntüde tekrar çekim sunar', async () => {
  const { sonuc } = ac(ornek());
  fireEvent.click(await screen.findByText('Çek'));
  await screen.findByText(/Okunamadı/);
  expect(sonuc).not.toHaveBeenCalled();
  expect(URL.revokeObjectURL).toHaveBeenCalled();
});

it('izin reddinde elle giriş sunar', async () => {
  vi.mocked(kameraBaslat).mockRejectedValueOnce(new KameraHatasi('izin'));
  ac();
  await screen.findByText(/Kamera izni verilmedi/);
  screen.getByText('Elle gir');
});

it('kapanınca kamerayı bırakır', async () => {
  const { ekran } = ac();
  await screen.findByText('Çek');
  ekran.unmount();
  expect(kameraDurdur).toHaveBeenCalledWith(akis);
});

it('arka planda durur ve elle yeniden başlar', async () => {
  ac();
  await screen.findByText('Çek');
  const gizli = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  expect(kameraDurdur).toHaveBeenCalledWith(akis);
  gizli.mockReturnValue(false);
  fireEvent(document, new Event('visibilitychange'));
  screen.getByText('Kamera durdu');
  fireEvent.click(screen.getByText('Tekrar başlat'));
  await screen.findByText('Çek');
});
