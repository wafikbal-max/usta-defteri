import { describe, expect, it, vi } from 'vitest';
import { musteriHatasiniCevir } from '../src/giris/oturum';
import { normalizePhone } from '../src/lib/phone';
import {
  davetKullan,
  musteriEpostasi,
  telefonuNormallestir,
  type DavetBagimliliklari,
} from '../supabase/functions/davet-kullan/mantik';

/** Sahte bağımlılıklar: telefon başına deneme sayar, kod '123456' geçerlidir */
function sahte(ayar: { kod?: string; hesap?: { id: string } | null } = {}) {
  const kod = ayar.kod ?? '123456';
  const sayac = new Map<string, number>();
  const b = {
    denemeKaydet: vi.fn(async (tel: string) => {
      const n = (sayac.get(tel) ?? 0) + 1;
      sayac.set(tel, n);
      return n;
    }),
    kodGecerliMi: vi.fn(async (_tel: string, k: string) => k === kod),
    kullaniciBul: vi.fn(async (_eposta: string) => ayar.hesap ?? null),
    kullaniciAc: vi.fn(async (_eposta: string, _sifre: string) => ({ id: 'yeni-hesap' })),
    sifreYenile: vi.fn(async (_id: string, _sifre: string) => {}),
    oturumlariKapat: vi.fn(async (_id: string) => {}),
    davetiKullan: vi.fn(async (_tel: string, _kod: string, _id: string) => 'musteri-1'),
  } satisfies DavetBagimliliklari;
  return b;
}

const girdi = { telefon: '905550000010', kod: '123456', sifre: 'gizli-sifre' };

describe('musteriEpostasi', () => {
  it('telefondan iç e-posta üretir', () => {
    expect(musteriEpostasi('905550000010')).toBe('m905550000010@musteri.usta-defteri.invalid');
  });
});

describe('telefonuNormallestir', () => {
  it('uygulamanın normalizePhone kuralıyla aynı', () => {
    for (const t of ['0555 000 00 10', '+90 555 000 00 10', '5550000010', '00905550000010', '905550000010', '555 000', 'abc', '', '05550000010x', '4550000010']) {
      expect(telefonuNormallestir(t)).toBe(normalizePhone(t));
    }
    expect(telefonuNormallestir('0555 000 00 10')).toBe('905550000010');
  });
});

describe('davetKullan', () => {
  it("'0555 000 00 10' → 905550000010'a normalleşir", async () => {
    const b = sahte();
    const r = await davetKullan({ ...girdi, telefon: '0555 000 00 10' }, b);
    expect(r.durum).toBe(200);
    expect(b.denemeKaydet).toHaveBeenCalledWith('905550000010');
    expect(b.davetiKullan).toHaveBeenCalledWith('905550000010', '123456', 'yeni-hesap');
  });

  it('geçersiz telefon → 400 telefon_gecersiz, deneme yazılmaz', async () => {
    const b = sahte();
    expect(await davetKullan({ ...girdi, telefon: '555 000' }, b)).toEqual({ durum: 400, govde: { hata: 'telefon_gecersiz' } });
    expect(b.denemeKaydet).not.toHaveBeenCalled();
  });

  it('kod 6 rakam değilse → 400 davet_gecersiz', async () => {
    const b = sahte();
    for (const kod of ['12345', '1234567', '12a456', ' 123456']) {
      expect(await davetKullan({ ...girdi, kod }, b)).toEqual({ durum: 400, govde: { hata: 'davet_gecersiz' } });
    }
    expect(b.kodGecerliMi).not.toHaveBeenCalled();
  });

  it('7 karakterlik şifre → 400 sifre_kisa', async () => {
    const b = sahte();
    expect(await davetKullan({ ...girdi, sifre: '1234567' }, b)).toEqual({ durum: 400, govde: { hata: 'sifre_kisa' } });
    expect(b.kullaniciAc).not.toHaveBeenCalled();
  });

  it('6. denemede 429 ve kodGecerliMi hiç çağrılmaz', async () => {
    const b = sahte();
    for (let i = 0; i < 5; i++) {
      const r = await davetKullan({ ...girdi, kod: '000000' }, b);
      expect(r.durum).toBe(400);
    }
    b.kodGecerliMi.mockClear();
    const altinci = await davetKullan(girdi, b); // doğru kod bile olsa
    expect(altinci).toEqual({ durum: 429, govde: { hata: 'cok_deneme' } });
    expect(b.kodGecerliMi).not.toHaveBeenCalled();
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.davetiKullan).not.toHaveBeenCalled();
  });

  it('deneme sınırı telefon başına', async () => {
    const b = sahte();
    for (let i = 0; i < 6; i++) await davetKullan({ ...girdi, kod: '000000' }, b);
    expect((await davetKullan({ ...girdi, telefon: '905550000011' }, b)).durum).toBe(200);
  });

  it('yanlış kod → 400, hesap açılmaz, şifre değişmez', async () => {
    const b = sahte({ hesap: { id: 'eski-hesap' } });
    expect(await davetKullan({ ...girdi, kod: '654321' }, b)).toEqual({ durum: 400, govde: { hata: 'davet_gecersiz' } });
    expect(b.kullaniciBul).not.toHaveBeenCalled();
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.sifreYenile).not.toHaveBeenCalled();
    expect(b.oturumlariKapat).not.toHaveBeenCalled();
    expect(b.davetiKullan).not.toHaveBeenCalled();
  });

  it('hesap yokken doğru kod → kullaniciAc + davetiKullan → 200 { eposta }', async () => {
    const b = sahte();
    const r = await davetKullan(girdi, b);
    expect(r).toEqual({ durum: 200, govde: { eposta: 'm905550000010@musteri.usta-defteri.invalid' } });
    expect(b.kullaniciBul).toHaveBeenCalledWith('m905550000010@musteri.usta-defteri.invalid');
    expect(b.kullaniciAc).toHaveBeenCalledWith('m905550000010@musteri.usta-defteri.invalid', 'gizli-sifre');
    expect(b.davetiKullan).toHaveBeenCalledWith('905550000010', '123456', 'yeni-hesap');
    expect(b.sifreYenile).not.toHaveBeenCalled();
  });

  it('hesap varken → sifreYenile + oturumlariKapat, kullaniciAc çağrılmaz', async () => {
    const b = sahte({ hesap: { id: 'eski-hesap' } });
    const r = await davetKullan(girdi, b);
    expect(r).toEqual({ durum: 200, govde: { eposta: 'm905550000010@musteri.usta-defteri.invalid' } });
    expect(b.sifreYenile).toHaveBeenCalledWith('eski-hesap', 'gizli-sifre');
    expect(b.oturumlariKapat).toHaveBeenCalledWith('eski-hesap');
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.davetiKullan).toHaveBeenCalledWith('905550000010', '123456', 'eski-hesap');
  });

  it('kod kontrol ile kullanım arasında tükenirse → 400 davet_gecersiz', async () => {
    const b = sahte();
    b.davetiKullan.mockRejectedValueOnce(new Error('davet_gecersiz'));
    expect(await davetKullan(girdi, b)).toEqual({ durum: 400, govde: { hata: 'davet_gecersiz' } });
  });
});

describe('musteriHatasiniCevir', () => {
  it('hata anahtarlarını brief metnine çevirir', () => {
    expect(musteriHatasiniCevir('davet_gecersiz')).toBe('Kod ya da telefon yanlış. Ustanızdan yeni kod isteyin.');
    expect(musteriHatasiniCevir('cok_deneme')).toBe('Çok fazla deneme yapıldı. 15 dakika sonra tekrar deneyin.');
    expect(musteriHatasiniCevir('sifre_kisa')).toBe('Şifre en az 8 karakter olmalı.');
  });
  it('Supabase giriş hatası ve bilinmeyen hata ham gösterilmez', () => {
    expect(musteriHatasiniCevir('Invalid login credentials')).toBe('Telefon ya da şifre yanlış.');
    expect(musteriHatasiniCevir('Failed to fetch')).toBe('Bağlantı yok.');
    expect(musteriHatasiniCevir('sunucu_hatasi')).toBe('Giriş yapılamadı. Tekrar deneyin.');
  });
});
