// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { OturumTestSaglayici, type OturumBaglami } from '../src/giris/oturum';
import { UcretsizDene } from '../src/giris/UcretsizDene';

const sahte = vi.hoisted(() => ({ yerel: false, giris: vi.fn() }));
vi.mock('@capacitor/core', async (asil) => ({
  ...(await asil<typeof import('@capacitor/core')>()),
  Capacitor: { isNativePlatform: () => sahte.yerel, getPlatform: () => 'web' },
}));
vi.mock('../src/giris/istemci', () => ({ supabase: { auth: { signInWithPassword: sahte.giris } } }));

const sunucu = vi.fn();
const cevap = (durum: number, govde: unknown) => new Response(JSON.stringify(govde), { status: durum });

beforeEach(() => {
  sahte.yerel = false;
  sahte.giris.mockReset().mockResolvedValue({ error: null });
  sunucu.mockReset().mockResolvedValue(cevap(200, { tamam: true }));
  vi.stubGlobal('fetch', sunucu);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function ac(oturum: object = { tur: 'girissiz' }) {
  const deger = { uyelikler: [], ...oturum } as unknown as OturumBaglami;
  return render(
    <OturumTestSaglayici value={deger}>
      <MemoryRouter initialEntries={['/ucretsiz-dene']}>
        <Routes>
          <Route path="/ucretsiz-dene" element={<UcretsizDene />} />
          <Route path="/" element={<p>ana sayfa</p>} />
        </Routes>
      </MemoryRouter>
    </OturumTestSaglayici>,
  );
}

const yaz = (etiket: RegExp, deger: string) => fireEvent.change(screen.getByLabelText(etiket), { target: { value: deger } });
const dugme = () => screen.getByRole('button', { name: /Denemeyi başlat|Açılıyor/ }) as HTMLButtonElement;

function doldur(sifre = 'sekiz-hane') {
  yaz(/Dükkânın adı/, 'Deneme Oto');
  yaz(/Adınız soyadınız/, 'Deneme Usta');
  yaz(/Cep telefonu/, '0555 000 00 01');
  yaz(/^İl/, 'Konya');
  yaz(/E-posta/, 'usta@ornek.com');
  yaz(/Şifre/, sifre);
  fireEvent.click(screen.getByRole('checkbox'));
}
const gonder = () => fireEvent.submit(dugme().closest('form')!);

describe('/ucretsiz-dene', () => {
  it('geçersiz form sunucuya gitmez', async () => {
    ac();
    doldur('kisa');
    gonder();
    expect((await screen.findByRole('alert')).textContent).toMatch(/en az 8/i);
    expect(sunucu).not.toHaveBeenCalled();
  });

  it('başarıda giriş yapar ve ana sayfaya gider', async () => {
    ac();
    doldur();
    gonder();
    await screen.findByText('ana sayfa');
    expect(sunucu.mock.calls[0][0]).toContain('/functions/v1/dukkan-ac');
    expect(sahte.giris).toHaveBeenCalledWith({ email: 'usta@ornek.com', password: 'sekiz-hane' });
  });

  it('gönderirken düğme kapalı', async () => {
    sunucu.mockReturnValue(new Promise(() => {}));
    ac();
    doldur();
    gonder();
    await waitFor(() => expect(dugme().disabled).toBe(true));
  });

  it.each([
    [409, 'eposta_kayitli', 'Bu e-postayla bir hesap var. Giriş yapın.'],
    [409, 'telefon_kullanildi', 'Bu telefonla daha önce deneme açılmış.'],
    [429, 'cok_deneme', 'Şu an yeni deneme açılamıyor. Biraz sonra tekrar deneyin.'],
    [429, 'gunluk_sinir', 'Şu an yeni deneme açılamıyor. Biraz sonra tekrar deneyin.'],
  ])('%i %s → %s', async (durum, hata, mesaj) => {
    sunucu.mockResolvedValue(cevap(durum, { hata }));
    ac();
    doldur();
    gonder();
    expect((await screen.findByRole('alert')).textContent).toContain(mesaj);
    expect(sahte.giris).not.toHaveBeenCalled();
  });

  it('dükkân açıldı ama giriş olmadıysa form yeniden gönderilmez', async () => {
    sahte.giris.mockResolvedValue({ error: { message: 'ağ' } });
    ac();
    doldur();
    gonder();
    await screen.findByRole('heading', { name: 'Dükkânınız açıldı' });
    expect(screen.getByRole('link', { name: 'Giriş yapın' }).getAttribute('href')).toBe('/giris');
    expect(screen.queryByRole('button', { name: /Denemeyi başlat/ })).toBeNull();
  });

  it('telefon uygulamasında ana sayfaya döner', () => {
    sahte.yerel = true;
    ac();
    screen.getByText('ana sayfa');
  });

  it('oturumu açık kişi ana sayfaya döner', () => {
    ac({ tur: 'usta' });
    screen.getByText('ana sayfa');
  });
});
