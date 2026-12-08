import { describe, expect, it, vi } from 'vitest';
import * as davet from '../supabase/functions/davet-kullan/mantik';
import {
  dukkanKodunuNormallestir,
  kendiKaydol,
  musteriEpostasi,
  telefonuNormallestir,
  type KayitBagimliliklari,
} from '../supabase/functions/kendi-kaydol/mantik';

/** Sahte bağımlılıklar: anahtar başına deneme sayar, dükkân kodu 'ABC123' geçerli. */
function sahte(ayar: { hesap?: { id: string; sifre: string } | null; kayitHatasi?: string } = {}) {
  const sayac = new Map<string, number>();
  let hesap = ayar.hesap ? { ...ayar.hesap } : null;
  const b = {
    denemeKaydet: vi.fn(async (anahtar: string) => {
      const n = (sayac.get(anahtar) ?? 0) + 1;
      sayac.set(anahtar, n);
      return n;
    }),
    dukkanVarMi: vi.fn(async (kod: string) => kod === 'ABC123'),
    kullaniciBul: vi.fn(async (_eposta: string) => (hesap ? { id: hesap.id } : null)),
    kullaniciAc: vi.fn(async (_eposta: string, sifre: string) => {
      hesap = { id: 'yeni-hesap', sifre };
      return { id: 'yeni-hesap' };
    }),
    sifreDogrula: vi.fn(async (_eposta: string, sifre: string) => hesap?.sifre === sifre),
    kaydiAc: vi.fn(async (_id: string, _kod: string, _ad: string, _plaka: string) => {
      if (ayar.kayitHatasi) throw new Error(ayar.kayitHatasi);
      return 'musteri-1';
    }),
  } satisfies KayitBagimliliklari;
  return b;
}

const girdi = { dukkanKodu: 'abc123', ad: '  Deneme   Müşteri ', telefon: '0555 000 00 01', sifre: 'gizli-sifre', plaka: '42 tst 001' };

describe('kendiKaydol', () => {
  it('hesap yoksa açar ve kaydı normalleştirilmiş bilgilerle yazar', async () => {
    const b = sahte();
    const r = await kendiKaydol(girdi, b);
    expect(r).toEqual({ durum: 200, govde: { eposta: 'm905550000001@musteri.usta-defteri.invalid' } });
    expect(b.kullaniciAc).toHaveBeenCalledWith('m905550000001@musteri.usta-defteri.invalid', 'gizli-sifre');
    expect(b.kaydiAc).toHaveBeenCalledWith('yeni-hesap', 'ABC123', 'Deneme Müşteri', '42TST001');
  });

  it('yanlış dükkân kodu → hesap açılmaz', async () => {
    const b = sahte();
    const r = await kendiKaydol({ ...girdi, dukkanKodu: 'XYZ999' }, b);
    expect(r).toEqual({ durum: 400, govde: { hata: 'dukkan_bulunamadi' } });
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.kaydiAc).not.toHaveBeenCalled();
  });

  it('hesap varsa şifre değişmez: yanlış şifre → sifre_yanlis, kayıt yazılmaz', async () => {
    const b = sahte({ hesap: { id: 'eski', sifre: 'eski-sifre1' } });
    const r = await kendiKaydol(girdi, b);
    expect(r).toEqual({ durum: 400, govde: { hata: 'sifre_yanlis' } });
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.kaydiAc).not.toHaveBeenCalled();
  });

  it('hesap varsa doğru şifreyle aynı hesaba kayıt yazılır', async () => {
    const b = sahte({ hesap: { id: 'eski', sifre: 'gizli-sifre' } });
    const r = await kendiKaydol(girdi, b);
    expect(r.durum).toBe(200);
    expect(b.kaydiAc).toHaveBeenCalledWith('eski', 'ABC123', 'Deneme Müşteri', '42TST001');
  });

  it('telefon başına 6. denemede 429, dükkâna bakılmaz', async () => {
    const b = sahte();
    for (let i = 0; i < 5; i++) await kendiKaydol({ ...girdi, dukkanKodu: 'XYZ999' }, b);
    b.dukkanVarMi.mockClear();
    const r = await kendiKaydol(girdi, b);
    expect(r).toEqual({ durum: 429, govde: { hata: 'cok_deneme' } });
    expect(b.dukkanVarMi).not.toHaveBeenCalled();
  });

  it('dükkân kodu başına 31. denemede 429 (farklı telefonlarla toplu kayıt)', async () => {
    const b = sahte();
    for (let i = 0; i < 30; i++) await kendiKaydol({ ...girdi, telefon: `0555 000 01 ${String(i).padStart(2, '0')}` }, b);
    const r = await kendiKaydol({ ...girdi, telefon: '0555 000 02 00' }, b);
    expect(r).toEqual({ durum: 429, govde: { hata: 'cok_deneme' } });
  });

  it('biçim hataları denemeden önce reddedilir', async () => {
    const b = sahte();
    expect((await kendiKaydol({ ...girdi, ad: 'A' }, b)).govde.hata).toBe('ad_gecersiz');
    expect((await kendiKaydol({ ...girdi, telefon: '123' }, b)).govde.hata).toBe('telefon_gecersiz');
    expect((await kendiKaydol({ ...girdi, sifre: 'kisa' }, b)).govde.hata).toBe('sifre_kisa');
    expect((await kendiKaydol({ ...girdi, dukkanKodu: 'AB' }, b)).govde.hata).toBe('dukkan_bulunamadi');
    expect((await kendiKaydol({ ...girdi, plaka: '1234567890ABC' }, b)).govde.hata).toBe('plaka_gecersiz');
    expect(b.denemeKaydet).not.toHaveBeenCalled();
  });

  it('SQL hata anahtarı 400 olarak döner; bilinmeyen hata fırlatılır', async () => {
    expect((await kendiKaydol(girdi, sahte({ kayitHatasi: 'cok_bekleyen_kayit' }))).govde.hata).toBe('cok_bekleyen_kayit');
    await expect(kendiKaydol(girdi, sahte({ kayitHatasi: 'baglanti koptu' }))).rejects.toThrow();
  });

  it('eşzamanlı hesap açılışı → tekrar_deneyin', async () => {
    const b = sahte();
    b.kullaniciAc.mockRejectedValueOnce(new Error('hesap_zaten_var'));
    expect(await kendiKaydol(girdi, b)).toEqual({ durum: 409, govde: { hata: 'tekrar_deneyin' } });
  });
});

describe('yardımcılar', () => {
  it('davet-kullan ile aynı telefon ve e-posta kuralı', () => {
    for (const t of ['0555 000 00 01', '+90 555 000 00 01', '5550000001', '00905550000001', '123', '']) {
      expect(telefonuNormallestir(t)).toBe(davet.telefonuNormallestir(t));
    }
    expect(musteriEpostasi('905550000001')).toBe(davet.musteriEpostasi('905550000001'));
  });

  it('dükkân kodu büyük harfe çevrilir (Türkçe i dahil)', () => {
    expect(dukkanKodunuNormallestir(' omerus ')).toBe('OMERUS');
    expect(dukkanKodunuNormallestir('omerüs')).toBeNull();
    expect(dukkanKodunuNormallestir('abc12')).toBeNull();
  });
});
