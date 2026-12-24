import { describe, expect, it, vi } from 'vitest';
import { cepTelefonu as demoTelefonu } from '../supabase/functions/demo-talebi/mantik';
import { cepTelefonu, denemeDogrula, dukkanAc, type DukkanAcBagimliliklari } from '../supabase/functions/dukkan-ac/mantik';

const GIRDI = {
  dukkanAdi: 'Deneme Oto', adSoyad: 'Deneme Usta', telefon: '0555 000 00 01', il: 'Konya',
  eposta: 'Usta@Ornek.com ', sifre: 'sekiz-hane', kvkk: true, webSitesi: '',
};

const bagimlilik = (ek: Partial<DukkanAcBagimliliklari> = {}) => ({
  istekSay: vi.fn(async () => true),
  hesapAc: vi.fn(async () => 'kullanici-1'),
  dukkanYaz: vi.fn(async () => {}),
  hesapSil: vi.fn(async () => {}),
  ...ek,
});

describe('denemeDogrula', () => {
  it('kaydı temizler: telefon ve e-posta tek biçim', () => {
    expect(denemeDogrula(GIRDI)).toEqual({
      kayit: { dukkanAdi: 'Deneme Oto', adSoyad: 'Deneme Usta', telefon: '905550000001', il: 'Konya', eposta: 'usta@ornek.com', sifre: 'sekiz-hane' },
    });
  });

  it.each([
    [{ dukkanAdi: '' }, 'gecersiz_bilgi'],
    [{ adSoyad: 'a' }, 'gecersiz_bilgi'],
    [{ il: undefined }, 'gecersiz_bilgi'],
    [{ telefon: '0332 000 00 00' }, 'telefon_gecersiz'],
    [{ eposta: 'bozuk' }, 'eposta_gecersiz'],
    [{ eposta: 'm905550000001@musteri.usta-defteri.invalid' }, 'eposta_gecersiz'],
    [{ sifre: '1234567' }, 'sifre_kisa'],
    [{ kvkk: false }, 'onay_gerekli'],
  ])('%o → %s', (ek, hata) => {
    expect(denemeDogrula({ ...GIRDI, ...ek })).toEqual({ hata });
  });

  it('telefon kuralı demo formuyla aynı', () => {
    for (const t of ['0555 000 00 01', '+90 555 000 00 01', '00905550000001', '5550000001', '0332 000 00 00', '']) {
      expect(cepTelefonu(t)).toBe(demoTelefonu(t));
    }
    expect(cepTelefonu('+90 555 000 00 01')).toBe('905550000001');
  });
});

describe('dukkanAc', () => {
  it('hesabı açar ve dükkânı yazar', async () => {
    const b = bagimlilik();
    expect(await dukkanAc(GIRDI, b)).toEqual({ durum: 200, govde: { tamam: true } });
    expect(b.hesapAc).toHaveBeenCalledWith('usta@ornek.com', 'sekiz-hane');
    expect(b.dukkanYaz).toHaveBeenCalledWith('kullanici-1', expect.objectContaining({ telefon: '905550000001' }));
    expect(b.hesapSil).not.toHaveBeenCalled();
  });

  it('tuzak alan doluysa başarılı görünür, hiçbir şey yapmaz', async () => {
    const b = bagimlilik();
    expect(await dukkanAc({ ...GIRDI, webSitesi: 'x' }, b)).toEqual({ durum: 200, govde: { tamam: true } });
    expect(b.istekSay).not.toHaveBeenCalled();
    expect(b.hesapAc).not.toHaveBeenCalled();
  });

  it('saatlik sınır dolunca hesap açılmaz', async () => {
    const b = bagimlilik({ istekSay: vi.fn(async () => false) });
    expect(await dukkanAc(GIRDI, b)).toEqual({ durum: 429, govde: { hata: 'cok_deneme' } });
    expect(b.hesapAc).not.toHaveBeenCalled();
  });

  it('kayıtlı e-posta: mevcut hesaba dokunulmaz', async () => {
    const b = bagimlilik({ hesapAc: vi.fn(async () => { throw new Error('hesap_zaten_var'); }) });
    expect(await dukkanAc(GIRDI, b)).toEqual({ durum: 409, govde: { hata: 'eposta_kayitli' } });
    expect(b.hesapSil).not.toHaveBeenCalled();
    expect(b.dukkanYaz).not.toHaveBeenCalled();
  });

  it.each([
    ['telefon_kullanildi', 409, 'telefon_kullanildi'],
    ['gunluk_sinir', 429, 'gunluk_sinir'],
    ['baglanti koptu', 500, 'sunucu_hatasi'],
  ])('dükkân yazılamazsa (%s) yeni hesap silinir', async (mesaj, durum, hata) => {
    const b = bagimlilik({ dukkanYaz: vi.fn(async () => { throw new Error(mesaj); }) });
    expect(await dukkanAc(GIRDI, b)).toEqual({ durum, govde: { hata } });
    expect(b.hesapSil).toHaveBeenCalledWith('kullanici-1');
  });

  it('cevap kaybolursa bir kez daha dener; dükkân yazılmışsa hesap silinmez', async () => {
    const dukkanYaz = vi.fn().mockRejectedValueOnce(new Error('fetch failed')).mockResolvedValueOnce(undefined);
    const b = bagimlilik({ dukkanYaz });
    expect(await dukkanAc(GIRDI, b)).toEqual({ durum: 200, govde: { tamam: true } });
    expect(dukkanYaz).toHaveBeenCalledTimes(2);
    expect(b.hesapSil).not.toHaveBeenCalled();
  });
});
