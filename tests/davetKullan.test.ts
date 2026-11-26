import { describe, expect, it, vi } from 'vitest';
import { musteriHatasiniCevir } from '../src/giris/oturum';
import { normalizePhone } from '../src/lib/phone';
import {
  davetKullan,
  musteriEpostasi,
  sifreDenemesiReddedildiMi,
  telefonuNormallestir,
  type DavetBagimliliklari,
} from '../supabase/functions/davet-kullan/mantik';

/**
 * Sahte bağımlılıklar (durumlu): telefon başına deneme sayar, kod '123456' geçerlidir.
 * `davet`: davetin müşteri kaydı (dükkân + bağlı hesap); `hesap`: iç e-postayla mevcut hesap ve şifresi;
 * `baskaDukkanda`: hesabın davet eden dükkân dışında da bağlı kaydı var mı. `sira` çağrı sırasını tutar.
 */
function sahte(
  ayar: {
    kod?: string;
    davet?: { musteriId: string; dukkanId: string; hesapId: string | null };
    hesap?: { id: string; sifre: string } | null;
    baskaDukkanda?: boolean;
  } = {},
) {
  const kod = ayar.kod ?? '123456';
  const davet = ayar.davet ?? { musteriId: 'musteri-1', dukkanId: 'dukkan-A', hesapId: null };
  const durum = {
    hesap: ayar.hesap ? { ...ayar.hesap } : null,
    oturumlarKapandi: false,
    bagli: null as string | null,
  };
  const sira: string[] = [];
  const sayac = new Map<string, number>();
  const b = {
    denemeKaydet: vi.fn(async (tel: string) => {
      sira.push('denemeKaydet');
      const n = (sayac.get(tel) ?? 0) + 1;
      sayac.set(tel, n);
      return n;
    }),
    davetBilgisi: vi.fn(async (_tel: string, k: string) => {
      sira.push('davetBilgisi');
      return k === kod ? davet : null;
    }),
    kullaniciBul: vi.fn(async (_eposta: string) => (durum.hesap ? { id: durum.hesap.id } : null)),
    kullaniciAc: vi.fn(async (_eposta: string, sifre: string) => {
      sira.push('kullaniciAc');
      durum.hesap = { id: 'yeni-hesap', sifre };
      return { id: 'yeni-hesap' };
    }),
    sifreDogrula: vi.fn(async (_eposta: string, sifre: string) => {
      sira.push('sifreDogrula');
      return durum.hesap?.sifre === sifre;
    }),
    // SQL davet_kullan_kurtarma: başka dükkân kontrolü + tüketim tek işlemde
    davetiKurtarmaIcinKullan: vi.fn(async (_tel: string, _kod: string, id: string) => {
      sira.push('davetiKurtarmaIcinKullan');
      if (ayar.baskaDukkanda) throw new Error('hesap_baska_dukkanda');
      durum.bagli = id;
      return davet.musteriId;
    }),
    sifreYenile: vi.fn(async (_id: string, sifre: string) => {
      sira.push('sifreYenile');
      if (durum.hesap) durum.hesap.sifre = sifre;
    }),
    oturumlariKapat: vi.fn(async (_id: string) => {
      sira.push('oturumlariKapat');
      durum.oturumlarKapandi = true;
    }),
    davetiKullan: vi.fn(async (_tel: string, _kod: string, id: string) => {
      sira.push('davetiKullan');
      durum.bagli = id;
      return davet.musteriId;
    }),
  } satisfies DavetBagimliliklari;
  return { ...b, durum, sira };
}

const girdi = { telefon: '905550000010', kod: '123456', sifre: 'gizli-sifre' };
const EPOSTA = 'm905550000010@musteri.usta-defteri.invalid';

describe('musteriEpostasi', () => {
  it('telefondan iç e-posta üretir', () => {
    expect(musteriEpostasi('905550000010')).toBe(EPOSTA);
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

describe('davetKullan — giriş denetimleri ve deneme sınırı', () => {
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
    expect(b.davetBilgisi).not.toHaveBeenCalled();
  });

  it('7 karakterlik şifre → 400 sifre_kisa', async () => {
    const b = sahte();
    expect(await davetKullan({ ...girdi, sifre: '1234567' }, b)).toEqual({ durum: 400, govde: { hata: 'sifre_kisa' } });
    expect(b.kullaniciAc).not.toHaveBeenCalled();
  });

  it('6. denemede 429 ve davet hiç denetlenmez', async () => {
    const b = sahte();
    for (let i = 0; i < 5; i++) expect((await davetKullan({ ...girdi, kod: '000000' }, b)).durum).toBe(400);
    b.davetBilgisi.mockClear();
    const altinci = await davetKullan(girdi, b); // doğru kod bile olsa
    expect(altinci).toEqual({ durum: 429, govde: { hata: 'cok_deneme' } });
    expect(b.davetBilgisi).not.toHaveBeenCalled();
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.davetiKullan).not.toHaveBeenCalled();
  });

  it('deneme sınırı telefon başına', async () => {
    const b = sahte();
    for (let i = 0; i < 6; i++) await davetKullan({ ...girdi, kod: '000000' }, b);
    expect((await davetKullan({ ...girdi, telefon: '905550000011' }, b)).durum).toBe(200);
  });

  it('mevcut şifre tahmini de deneme sınırına takılır', async () => {
    const b = sahte({ hesap: { id: 'kurban', sifre: 'kurbanin-sifresi' } });
    for (let i = 0; i < 5; i++) expect((await davetKullan({ ...girdi, sifre: `tahmin-${i}xx` }, b)).govde.hata).toBe('sifre_yanlis');
    b.sifreDogrula.mockClear();
    expect((await davetKullan({ ...girdi, sifre: 'kurbanin-sifresi' }, b)).durum).toBe(429);
    expect(b.sifreDogrula).not.toHaveBeenCalled();
  });

  it('yanlış kod → 400, hesap açılmaz, şifre değişmez', async () => {
    const b = sahte({ hesap: { id: 'eski-hesap', sifre: 'eski-sifre1' } });
    expect(await davetKullan({ ...girdi, kod: '654321' }, b)).toEqual({ durum: 400, govde: { hata: 'davet_gecersiz' } });
    expect(b.kullaniciBul).not.toHaveBeenCalled();
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.sifreYenile).not.toHaveBeenCalled();
    expect(b.oturumlariKapat).not.toHaveBeenCalled();
    expect(b.davetiKullan).not.toHaveBeenCalled();
  });
});

describe('davetKullan — hesap yok', () => {
  it('doğru kod → kullaniciAc + davetiKullan → 200 { eposta }', async () => {
    const b = sahte();
    expect(await davetKullan(girdi, b)).toEqual({ durum: 200, govde: { eposta: EPOSTA } });
    expect(b.kullaniciBul).toHaveBeenCalledWith(EPOSTA);
    expect(b.kullaniciAc).toHaveBeenCalledWith(EPOSTA, 'gizli-sifre');
    expect(b.davetiKullan).toHaveBeenCalledWith('905550000010', '123456', 'yeni-hesap');
    expect(b.sifreYenile).not.toHaveBeenCalled();
  });

  it('eşzamanlı istekte hesap zaten açıldıysa → 409 tekrar_deneyin, davet tüketilmez', async () => {
    const b = sahte();
    b.kullaniciAc.mockRejectedValueOnce(new Error('hesap_zaten_var'));
    expect(await davetKullan(girdi, b)).toEqual({ durum: 409, govde: { hata: 'tekrar_deneyin' } });
    expect(b.davetiKullan).not.toHaveBeenCalled();
  });

  it('kod kontrol ile kullanım arasında tükenirse → 400 davet_gecersiz', async () => {
    const b = sahte();
    b.davetiKullan.mockRejectedValueOnce(new Error('davet_gecersiz'));
    expect(await davetKullan(girdi, b)).toEqual({ durum: 400, govde: { hata: 'davet_gecersiz' } });
  });
});

describe('davetKullan — hesap var, davetin kaydı bu hesaba bağlı değil', () => {
  it('ele geçirme: başka dükkânın açtığı kayıtla kurbanın şifresi değişmez, oturumları kapanmaz, bağlanmaz', async () => {
    // Dükkân B üyesi kurbanın telefonuyla kayıt açıp davet üretti; kendi şifresini yazıyor
    const b = sahte({
      davet: { musteriId: 'sahte-kayit', dukkanId: 'dukkan-B', hesapId: null },
      hesap: { id: 'kurban', sifre: 'kurbanin-sifresi' },
    });
    expect(await davetKullan({ ...girdi, sifre: 'saldirgan-sifresi' }, b)).toEqual({ durum: 400, govde: { hata: 'sifre_yanlis' } });
    expect(b.durum.hesap?.sifre).toBe('kurbanin-sifresi');
    expect(b.durum.oturumlarKapandi).toBe(false);
    expect(b.durum.bagli).toBeNull();
    expect(b.sifreYenile).not.toHaveBeenCalled();
    expect(b.oturumlariKapat).not.toHaveBeenCalled();
    expect(b.davetiKullan).not.toHaveBeenCalled();
    expect(b.kullaniciAc).not.toHaveBeenCalled();
  });

  it('kayıt başka bir hesaba bağlıysa da mevcut şifre istenir', async () => {
    const b = sahte({
      davet: { musteriId: 'musteri-1', dukkanId: 'dukkan-A', hesapId: 'baska-hesap' },
      hesap: { id: 'kurban', sifre: 'kurbanin-sifresi' },
    });
    expect((await davetKullan({ ...girdi, sifre: 'saldirgan-sifresi' }, b)).govde.hata).toBe('sifre_yanlis');
    expect(b.sifreYenile).not.toHaveBeenCalled();
    expect(b.davetiKullan).not.toHaveBeenCalled();
  });

  it('doğru mevcut şifre → şifre değişmeden bağlanır → 200', async () => {
    const b = sahte({ hesap: { id: 'eski-hesap', sifre: 'gizli-sifre' } });
    expect(await davetKullan(girdi, b)).toEqual({ durum: 200, govde: { eposta: EPOSTA } });
    expect(b.sifreDogrula).toHaveBeenCalledWith(EPOSTA, 'gizli-sifre');
    expect(b.davetiKullan).toHaveBeenCalledWith('905550000010', '123456', 'eski-hesap');
    expect(b.sifreYenile).not.toHaveBeenCalled();
    expect(b.oturumlariKapat).not.toHaveBeenCalled();
    expect(b.kullaniciAc).not.toHaveBeenCalled();
  });

  it('yanlış mevcut şifre → 400 sifre_yanlis, hiçbir şey bağlanmaz', async () => {
    const b = sahte({ hesap: { id: 'eski-hesap', sifre: 'dogru-sifre' } });
    expect(await davetKullan(girdi, b)).toEqual({ durum: 400, govde: { hata: 'sifre_yanlis' } });
    expect(b.durum.bagli).toBeNull();
    expect(b.davetiKullan).not.toHaveBeenCalled();
    expect(b.sifreYenile).not.toHaveBeenCalled();
  });
});

describe('davetKullan — hesap var ve davetin kaydı bu hesaba bağlı (kurtarma)', () => {
  const bagli = { musteriId: 'musteri-1', dukkanId: 'dukkan-A', hesapId: 'eski-hesap' };

  it('yalnız davet eden dükkânda → kontrol + tüketim tek çağrıda, sonra şifre yenilenir ve oturumlar kapanır', async () => {
    const b = sahte({ davet: bagli, hesap: { id: 'eski-hesap', sifre: 'unutulan-sifre' } });
    expect(await davetKullan(girdi, b)).toEqual({ durum: 200, govde: { eposta: EPOSTA } });
    expect(b.davetiKurtarmaIcinKullan).toHaveBeenCalledWith('905550000010', '123456', 'eski-hesap');
    expect(b.davetiKullan).not.toHaveBeenCalled();
    expect(b.sifreYenile).toHaveBeenCalledWith('eski-hesap', 'gizli-sifre');
    expect(b.oturumlariKapat).toHaveBeenCalledWith('eski-hesap');
    expect(b.durum.hesap?.sifre).toBe('gizli-sifre');
    expect(b.durum.oturumlarKapandi).toBe(true);
    expect(b.kullaniciAc).not.toHaveBeenCalled();
    expect(b.sifreDogrula).not.toHaveBeenCalled();
    const i = (ad: string) => b.sira.indexOf(ad);
    expect(i('davetiKurtarmaIcinKullan')).toBeGreaterThan(-1);
    expect(i('davetiKurtarmaIcinKullan')).toBeLessThan(i('sifreYenile'));
    expect(i('sifreYenile')).toBeLessThan(i('oturumlariKapat'));
  });

  it('davet tüketilemezse (yarış) şifre değişmez', async () => {
    const b = sahte({ davet: bagli, hesap: { id: 'eski-hesap', sifre: 'unutulan-sifre' } });
    b.davetiKurtarmaIcinKullan.mockRejectedValueOnce(new Error('davet_gecersiz'));
    expect((await davetKullan(girdi, b)).govde.hata).toBe('davet_gecersiz');
    expect(b.sifreYenile).not.toHaveBeenCalled();
    expect(b.oturumlariKapat).not.toHaveBeenCalled();
  });

  it('başka dükkânlarda da bağlı → 400 hesap_baska_dukkanda, hiçbir şey değişmez', async () => {
    const b = sahte({ davet: bagli, hesap: { id: 'eski-hesap', sifre: 'unutulan-sifre' }, baskaDukkanda: true });
    expect(await davetKullan(girdi, b)).toEqual({ durum: 400, govde: { hata: 'hesap_baska_dukkanda' } });
    expect(b.durum.hesap?.sifre).toBe('unutulan-sifre');
    expect(b.durum.bagli).toBeNull();
    expect(b.davetiKullan).not.toHaveBeenCalled();
    expect(b.sifreYenile).not.toHaveBeenCalled();
    expect(b.oturumlariKapat).not.toHaveBeenCalled();
  });
});

describe('sifreDenemesiReddedildiMi (Edge Function sifreDogrula)', () => {
  it('yanlış şifre ve onaylanmamış e-posta "şifre yanlış" sayılır (500 değil)', () => {
    expect(sifreDenemesiReddedildiMi({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(true);
    expect(sifreDenemesiReddedildiMi({ message: 'Invalid login credentials' })).toBe(true);
    expect(sifreDenemesiReddedildiMi({ code: 'email_not_confirmed', message: 'Email not confirmed' })).toBe(true);
    expect(sifreDenemesiReddedildiMi({ message: 'Email not confirmed' })).toBe(true);
  });
  it('başka hatalar yanlış şifre sayılmaz (sunucu hatası olarak yükselir)', () => {
    expect(sifreDenemesiReddedildiMi({ code: 'over_request_rate_limit', message: 'Too many requests' })).toBe(false);
    expect(sifreDenemesiReddedildiMi({ message: 'fetch failed' })).toBe(false);
  });
});

describe('musteriHatasiniCevir', () => {
  it('hata anahtarlarını Türkçe metne çevirir', () => {
    expect(musteriHatasiniCevir('davet_gecersiz')).toBe('Kod ya da telefon yanlış. Ustanızdan yeni kod isteyin.');
    expect(musteriHatasiniCevir('cok_deneme')).toBe('Çok fazla deneme yapıldı. 15 dakika sonra tekrar deneyin.');
    expect(musteriHatasiniCevir('sifre_kisa')).toBe('Şifre en az 8 karakter olmalı.');
    expect(musteriHatasiniCevir('sifre_yanlis')).toBe('Bu numarayla hesabınız var: mevcut şifrenizi yazın.');
    expect(musteriHatasiniCevir('hesap_baska_dukkanda')).toBe('Bu hesap birden çok dükkânda kayıtlı. Şifreniz için ustanızla görüşün.');
    expect(musteriHatasiniCevir('tekrar_deneyin')).toBe('Lütfen tekrar deneyin.');
  });
  it('Supabase giriş hatası ve bilinmeyen hata ham gösterilmez', () => {
    expect(musteriHatasiniCevir('Invalid login credentials')).toBe('Telefon ya da şifre yanlış.');
    expect(musteriHatasiniCevir('Failed to fetch')).toBe('Bağlantı yok.');
    expect(musteriHatasiniCevir('sunucu_hatasi')).toBe('Giriş yapılamadı. Tekrar deneyin.');
  });
});
