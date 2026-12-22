import { afterEach, describe, expect, it, vi } from 'vitest';
import { cepTelefonu, demoDogrula, demoEpostasi, demoTalebiAl } from '../supabase/functions/demo-talebi/mantik';
import { BOS_FORM, demoIste } from '../src/tanitim/demoTalebi';

const girdi = {
  adSoyad: '  Deneme   Usta ', dukkanAdi: 'Deneme Oto', telefon: '0555 000 00 01', sehir: 'Konya',
  meslek: 'tamirci', calisanSayisi: '', not: '', kvkk: true, webSitesi: '',
};
const sahte = () => ({ kaydet: vi.fn(async () => true), haberVer: vi.fn(async () => {}) });

describe('demoDogrula', () => {
  it('bilgileri temizler, telefonu 905… biçimine çevirir', () =>
    expect(demoDogrula(girdi)).toEqual({
      talep: { adSoyad: 'Deneme Usta', dukkanAdi: 'Deneme Oto', telefon: '905550000001', sehir: 'Konya', meslek: 'tamirci', calisanSayisi: null, not: null },
    }));
  it.each([
    [{ adSoyad: ' ' }, 'gecersiz_bilgi'],
    [{ dukkanAdi: 'x'.repeat(101) }, 'gecersiz_bilgi'],
    [{ meslek: 'toString' }, 'gecersiz_bilgi'],
    [{ calisanSayisi: '1000' }, 'gecersiz_bilgi'],
    [{ not: 'x'.repeat(501) }, 'gecersiz_bilgi'],
    [{ telefon: '0332 000 00 01' }, 'telefon_gecersiz'],
    [{ kvkk: 'true' }, 'onay_gerekli'],
  ])('%j → %s', (ek, hata) => expect(demoDogrula({ ...girdi, ...ek })).toEqual({ hata }));
  it.each([null, 'metin', 5, undefined])('nesne değilse reddeder (%s)', (g) => expect(demoDogrula(g)).toEqual({ hata: 'gecersiz_bilgi' }));
  it.each(['5550000001', '+90 555 000 00 01', '00905550000001'])('%s cep sayılır', (t) => expect(cepTelefonu(t)).toBe('905550000001'));
});

describe('demoTalebiAl', () => {
  it('kaydeder, sonra haber verir', async () => {
    const b = sahte();
    expect(await demoTalebiAl(girdi, b)).toEqual({ durum: 200, govde: { tamam: true } });
    expect(b.kaydet).toHaveBeenCalledOnce();
    expect(b.haberVer).toHaveBeenCalledOnce();
  });
  it('tuzak alan doluysa başarılı görünür ama kayıt ve e-posta yok', async () => {
    const b = sahte();
    expect(await demoTalebiAl({ ...girdi, webSitesi: 'http://spam.test' }, b)).toEqual({ durum: 200, govde: { tamam: true } });
    expect(b.kaydet).not.toHaveBeenCalled();
    expect(b.haberVer).not.toHaveBeenCalled();
  });
  it('sınır dolduysa 429, e-posta yok', async () => {
    const b = { ...sahte(), kaydet: vi.fn(async () => false) };
    expect(await demoTalebiAl(girdi, b)).toEqual({ durum: 429, govde: { hata: 'cok_deneme' } });
    expect(b.haberVer).not.toHaveBeenCalled();
  });
  it('e-posta gitmese de talep başarılıdır', async () => {
    const b = { ...sahte(), haberVer: vi.fn(async () => { throw new Error('ağ'); }) };
    expect((await demoTalebiAl(girdi, b)).durum).toBe(200);
  });
  it('kayıt hatası gizlenmez', async () => {
    const b = { ...sahte(), kaydet: vi.fn(async () => { throw new Error('kayit_hatasi'); }) };
    await expect(demoTalebiAl(girdi, b)).rejects.toThrow('kayit_hatasi');
    expect(b.haberVer).not.toHaveBeenCalled();
  });
  it('e-posta konusu tek satırdır', () => {
    const d = demoDogrula({ ...girdi, dukkanAdi: 'Deneme\r\nBcc: x@ornek.test' });
    expect('talep' in d && demoEpostasi(d.talep).subject).toBe('Yeni demo talebi: Deneme Bcc: x@ornek.test (Konya)');
  });
});

describe('demoIste', () => {
  afterEach(() => vi.unstubAllGlobals());
  const form = { ...BOS_FORM, ...girdi };
  const cevap = (durum: number, govde: unknown) => {
    const f = vi.fn(async (_url: string, _ayar: RequestInit) => new Response(JSON.stringify(govde), { status: durum }));
    vi.stubGlobal('fetch', f);
    return f;
  };
  it('eksik formu göndermeden reddeder', async () => {
    const f = cevap(200, { tamam: true });
    expect(await demoIste({ ...form, kvkk: false })).toMatchObject({ tamam: false, anahtar: 'onay_gerekli' });
    expect(f).not.toHaveBeenCalled();
  });
  it('başarı yalnız sunucu tamam derse', async () => {
    const f = cevap(200, { tamam: true });
    expect(await demoIste(form)).toEqual({ tamam: true });
    expect(f.mock.calls[0][0]).toMatch(/\/functions\/v1\/demo-talebi$/);
    cevap(200, {});
    expect((await demoIste(form)).tamam).toBe(false);
  });
  it('sınır ve bağlantı hatası Türkçe metne çevrilir', async () => {
    cevap(429, { hata: 'cok_deneme' });
    expect(await demoIste(form)).toMatchObject({ mesaj: expect.stringContaining('Bir saat sonra') });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await demoIste(form)).toMatchObject({ mesaj: expect.stringContaining('gönderilemedi') });
  });
});
