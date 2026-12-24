import { describe, expect, it, vi } from 'vitest';
import { calisanKatil, type KatilBagimliliklari } from '../supabase/functions/calisan-katil/mantik';

/** Sahte bağımlılıklar: e-posta başına deneme sayar, kod '123456' geçerli. */
function sahte(ayar: { hesap?: { id: string; sifre: string } | null } = {}) {
  const sayac = new Map<string, number>();
  let hesap = ayar.hesap ? { ...ayar.hesap } : null;
  const b = {
    denemeKaydet: vi.fn(async (anahtar: string) => {
      const n = (sayac.get(anahtar) ?? 0) + 1;
      sayac.set(anahtar, n);
      return n;
    }),
    kodGecerliMi: vi.fn(async (_eposta: string, kod: string) => kod === '123456'),
    kullaniciBul: vi.fn(async (_eposta: string) => (hesap ? { id: hesap.id } : null)),
    sifreDogrula: vi.fn(async (_eposta: string, sifre: string) => hesap?.sifre === sifre),
    kullaniciAc: vi.fn(async (_eposta: string, sifre: string) => {
      hesap = { id: 'yeni-hesap', sifre };
      return { id: 'yeni-hesap' };
    }),
    davetiKullan: vi.fn(async (_eposta: string, _kod: string, _id: string) => 'dukkan-A'),
  } satisfies KatilBagimliliklari;
  return b;
}

const girdi = { eposta: 'calisan@ornek.com', kod: '123456', sifre: 'gizli-sifre' };

describe('calisanKatil', () => {
  it('6. denemede 429 ve kod kontrol edilmez', async () => {
    const b = sahte();
    for (let i = 0; i < 5; i++) await calisanKatil({ ...girdi, kod: '000000' }, b);
    b.kodGecerliMi.mockClear();
    const r = await calisanKatil(girdi, b);
    expect(r).toEqual({ durum: 429, govde: { hata: 'cok_deneme' } });
    expect(b.kodGecerliMi).not.toHaveBeenCalled();
    expect(b.denemeKaydet).toHaveBeenLastCalledWith('e:calisan@ornek.com');
  });

  it('müşteri iç adresi → eposta_gecersiz', async () => {
    const b = sahte();
    const r = await calisanKatil({ ...girdi, eposta: 'a@musteri.usta-defteri.invalid' }, b);
    expect(r).toEqual({ durum: 400, govde: { hata: 'eposta_gecersiz' } });
    expect(b.denemeKaydet).not.toHaveBeenCalled();
  });

  it('biçimsiz e-posta, kısa kod ve kısa şifre reddedilir', async () => {
    const b = sahte();
    expect((await calisanKatil({ ...girdi, eposta: 'calisan' }, b)).govde.hata).toBe('eposta_gecersiz');
    expect((await calisanKatil({ ...girdi, kod: '12a456' }, b)).govde.hata).toBe('davet_gecersiz');
    expect((await calisanKatil({ ...girdi, sifre: 'kisa' }, b)).govde.hata).toBe('sifre_kisa');
  });

  it('yanlış kod → 400, hesap açılmaz', async () => {
    const b = sahte();
    const r = await calisanKatil({ ...girdi, kod: '654321' }, b);
    expect(r).toEqual({ durum: 400, govde: { hata: 'davet_gecersiz' } });
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.davetiKullan).not.toHaveBeenCalled();
  });

  it('hesap yokken doğru kod → hesap açılır, davet kullanılır', async () => {
    const b = sahte();
    const r = await calisanKatil(girdi, b);
    expect(r).toEqual({ durum: 200, govde: { eposta: 'calisan@ornek.com' } });
    expect(b.kullaniciAc).toHaveBeenCalledWith('calisan@ornek.com', 'gizli-sifre');
    expect(b.davetiKullan).toHaveBeenCalledWith('calisan@ornek.com', '123456', 'yeni-hesap');
  });

  it('hesap varken yanlış şifre → sifre_yanlis, davet kullanılmaz', async () => {
    const b = sahte({ hesap: { id: 'eski', sifre: 'dogru-sifre' } });
    const r = await calisanKatil(girdi, b);
    expect(r).toEqual({ durum: 400, govde: { hata: 'sifre_yanlis' } });
    expect(b.davetiKullan).not.toHaveBeenCalled();
    expect(b.kullaniciAc).not.toHaveBeenCalled();
  });

  it('hesap varken doğru şifre → 200, hesap açılmaz', async () => {
    const b = sahte({ hesap: { id: 'eski', sifre: 'gizli-sifre' } });
    const r = await calisanKatil(girdi, b);
    expect(r.durum).toBe(200);
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.davetiKullan).toHaveBeenCalledWith('calisan@ornek.com', '123456', 'eski');
  });

  it('e-posta kırpılır ve küçük harfe çevrilir', async () => {
    const b = sahte();
    const r = await calisanKatil({ ...girdi, eposta: ' Usta@Ornek.COM ' }, b);
    expect(r.govde.eposta).toBe('usta@ornek.com');
    expect(b.kodGecerliMi).toHaveBeenCalledWith('usta@ornek.com', '123456');
  });

  it('kod kontrol ile kullanım arasında tükenirse davet_gecersiz', async () => {
    const b = sahte();
    b.davetiKullan.mockRejectedValueOnce(new Error('davet_gecersiz'));
    const r = await calisanKatil(girdi, b);
    expect(r).toEqual({ durum: 400, govde: { hata: 'davet_gecersiz' } });
  });
});

describe('süresi biten dükkân', () => {
  it('abonelik_pasif → 403, sunucu hatası değil', async () => {
    const b = sahte();
    b.davetiKullan.mockRejectedValueOnce(new Error('abonelik_pasif'));
    expect(await calisanKatil(girdi, b)).toEqual({ durum: 403, govde: { hata: 'abonelik_pasif' } });
  });
});
