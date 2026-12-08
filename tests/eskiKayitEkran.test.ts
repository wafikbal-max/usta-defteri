// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { hesapRepoyuAyarla, type HesapRepo } from '../src/data/repo';
import { EskiKayitAktarma } from '../src/panel/EskiKayitAktarma';
import { FeedbackProvider } from '../src/ui/feedback';

const yetki = vi.hoisted(() => ({ deger: { rol: 'sahip' as 'sahip' | 'calisan', kasaGorur: true, demo: false } }));
vi.mock('../src/giris/yetki', () => ({ useYetki: () => yetki.deger }));

afterEach(() => {
  cleanup();
  hesapRepoyuAyarla(null);
  yetki.deger = { rol: 'sahip', kasaGorur: true, demo: false };
});

/** Uydurma kart satırı (42 alan) */
function kart(kod: string, ad: string, unvani: string, cep: string): string {
  const f = Array<string>(42).fill('');
  [f[0], f[1], f[3], f[4], f[5], f[6], f[10]] = [kod, ad, unvani, '0', '0', '0', cep];
  return f.join(',');
}
const DOSYA = ['CariTipi,Kodu,Adi', kart('CR1', 'BİR KİŞİ', '42 AA 101 FİAT DOBLO 2015', '5559990001'), kart('CR2', 'TELEFONSUZ', '42 AA 2 FORD', '')].join('\n');

function ac() {
  return render(createElement(MemoryRouter, null, createElement(FeedbackProvider, null, createElement(EskiKayitAktarma))));
}

function dosyaYukle() {
  const girdi = document.querySelector('input[type=file]') as HTMLInputElement;
  const dosya = new File([DOSYA], 'cari.csv', { type: 'text/csv' });
  fireEvent.change(girdi, { target: { files: [dosya] } });
}

describe('Eski kayıtları aktar ekranı', () => {
  it('canlı değilse (hesapRepo yok) çalışmaz', () => {
    ac();
    expect(screen.getByText('Bu sayfa yalnız canlı sürümde çalışır.')).toBeTruthy();
  });

  it('çalışan göremez', () => {
    hesapRepoyuAyarla({} as HesapRepo);
    yetki.deger = { rol: 'calisan', kasaGorur: false, demo: false };
    ac();
    expect(screen.getByText('Bu sayfayı yalnız dükkân sahibi görür.')).toBeTruthy();
  });

  it('dosya → önizleme → onay → aktarım → rapor', async () => {
    const aktar = vi.fn().mockResolvedValue({ yeniMusteri: 1, mevcutMusteri: 0, yeniArac: 1, atlanan: [{ kod: 'CR9', neden: 'Plaka geçersiz' }] });
    hesapRepoyuAyarla({ eskiKayitlariAktar: aktar } as unknown as HesapRepo);
    ac();
    dosyaYukle();
    await screen.findByText('Müşteri alınacak');
    expect(screen.getByText('Bir Kişi')).toBeTruthy();
    expect(screen.getByText('42AA101 · Fiat DOBLO 2015')).toBeTruthy();
    expect(screen.getByText('Telefonu yok, atlanacak').textContent).toBe('1Telefonu yok, atlanacak');
    expect(aktar).not.toHaveBeenCalled(); // onaysız kayıt yok

    fireEvent.click(screen.getByRole('button', { name: '1 müşteriyi aktar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aktar' }));
    await screen.findByText('Yeni müşteri');
    expect(aktar).toHaveBeenCalledTimes(1);
    expect(aktar.mock.calls[0][0]).toMatchObject([{ kod: 'CR1', ad: 'Bir Kişi', telefon: '905559990001' }]);
    expect(screen.getByText('Plaka geçersiz')).toBeTruthy();
  });

  it('aktarım yarıda kesilirse tekrar yükleme önerilir', async () => {
    hesapRepoyuAyarla({ eskiKayitlariAktar: vi.fn().mockRejectedValue(new Error('Bağlantı yok.')) } as unknown as HesapRepo);
    ac();
    dosyaYukle();
    fireEvent.click(await screen.findByRole('button', { name: '1 müşteriyi aktar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aktar' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/aktarılanlar ikinci kez eklenmez/));
    expect(screen.getByRole('button', { name: 'Tekrar yükle' })).toBeTruthy();
  });

  it('kart bulunamayan dosya hata verir', async () => {
    hesapRepoyuAyarla({} as HesapRepo);
    ac();
    const girdi = document.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(girdi, { target: { files: [new File(['merhaba'], 'bos.csv')] } });
    expect((await screen.findByRole('alert')).textContent).toMatch(/kart bulunamadı/);
  });
});
