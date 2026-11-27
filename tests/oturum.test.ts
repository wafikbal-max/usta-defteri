import { describe, expect, it, vi } from 'vitest';
import { RepoError } from '../src/data/types';
import { calisanHatasiniCevir, girisHatasiniCevir, oturumDenetleyicisi, oturumDurumunuBelirle, oturumuYukle, type MusteriKaydi, type Uyelik } from '../src/giris/oturum';

const uA: Uyelik = { dukkanId: 'dA', dukkanAdi: 'A Servis', rol: 'sahip', kasaGorur: true };
const uB: Uyelik = { dukkanId: 'dB', dukkanAdi: 'B Servis', rol: 'calisan', kasaGorur: false };
const kayit: MusteriKaydi = { musteriId: 'm1', dukkanId: 'dA', dukkanAdi: 'A Servis', kayitDurumu: 'aktif' };

describe('oturumDurumunuBelirle', () => {
  it('tek üyelik → usta', () => {
    expect(oturumDurumunuBelirle([uA], [], null)).toEqual({ tur: 'usta', uyelik: uA });
  });
  it('iki üyelik + seçim yok → dukkan_sec', () => {
    expect(oturumDurumunuBelirle([uA, uB], [], null)).toEqual({ tur: 'dukkan_sec', uyelikler: [uA, uB] });
  });
  it('iki üyelik + geçerli seçim → seçilen usta', () => {
    expect(oturumDurumunuBelirle([uA, uB], [], 'dB')).toEqual({ tur: 'usta', uyelik: uB });
  });
  it('seçim artık üye olunmayan dükkânsa → dukkan_sec', () => {
    expect(oturumDurumunuBelirle([uA, uB], [], 'dX')).toEqual({ tur: 'dukkan_sec', uyelikler: [uA, uB] });
  });
  it('tek üyelik + eski/geçersiz seçim → yine usta', () => {
    expect(oturumDurumunuBelirle([uA], [], 'dX')).toEqual({ tur: 'usta', uyelik: uA });
  });
  it('üyelik yok + müşteri kaydı → musteri', () => {
    expect(oturumDurumunuBelirle([], [kayit], null)).toEqual({ tur: 'musteri', kayitlar: [kayit] });
  });
  it('hem üyelik hem müşteri kaydı → usta', () => {
    expect(oturumDurumunuBelirle([uA], [kayit], null).tur).toBe('usta');
  });
  it('ikisi de yok → girissiz + uyarı', () => {
    expect(oturumDurumunuBelirle([], [], null)).toEqual({ tur: 'girissiz', uyari: 'Bu hesap bir dükkâna bağlı değil.' });
  });
});

describe('girisHatasiniCevir', () => {
  it('yanlış bilgi ve ağ hatası Türkçe', () => {
    expect(girisHatasiniCevir('Invalid login credentials')).toBe('E-posta ya da şifre yanlış.');
    expect(girisHatasiniCevir('TypeError: Failed to fetch')).toBe('Bağlantı yok.');
    expect(girisHatasiniCevir('Load failed')).toBe('Bağlantı yok.');
  });
});

describe('oturumuYukle ve oturumDenetleyicisi', () => {
  const rpcOlustur = (uyelikler: Uyelik[], hata?: unknown) => ({
    cagir: vi.fn(async (f: string) => {
      if (hata) throw hata;
      return (f === 'uyeliklerim' ? uyelikler : []) as never;
    }),
  });

  it('RepoError metni iletilir; başka hata sabit Türkçe metne döner (ham metin yok)', async () => {
    const a = await oturumuYukle(rpcOlustur([], new RepoError('Bağlantı yok. İnternet gelince tekrar deneyin.')), null);
    expect(a.durum).toEqual({ tur: 'girissiz', uyari: 'Bağlantı yok. İnternet gelince tekrar deneyin.', oturumVar: true });
    const b = await oturumuYukle(rpcOlustur([], new Error('TypeError: x is undefined')), null);
    expect(b.durum).toEqual({ tur: 'girissiz', uyari: 'Beklenmeyen bir hata oluştu.', oturumVar: true });
  });

  it('dükkâna bağlı olmayan hesap oturumVar ile girissiz döner', async () => {
    const r = await oturumuYukle(rpcOlustur([]), null);
    expect(r.durum).toEqual({ tur: 'girissiz', uyari: 'Bu hesap bir dükkâna bağlı değil.', oturumVar: true });
  });

  it('yükleme başarısız → girissiz; aynı kullanıcıyla yeniden girilince toparlanır', async () => {
    let bozuk = true;
    const rpc = {
      cagir: vi.fn(async (f: string) => {
        if (bozuk) throw new RepoError('Bağlantı yok.');
        return (f === 'uyeliklerim' ? [uA] : []) as never;
      }),
    };
    const d = oturumDenetleyicisi(rpc, () => null);
    expect(d.olay('SIGNED_IN', 'u1')).toBe('yukle');
    expect((await d.yukle('u1'))?.durum.tur).toBe('girissiz');
    // aynı hesapla tekrar giriş artık yok sayılmaz
    expect(d.olay('SIGNED_IN', 'u1')).toBe('yukle');
    bozuk = false;
    expect((await d.yukle('u1'))?.durum).toEqual({ tur: 'usta', uyelik: uA });
    // başarılı yüklemeden sonra aynı kullanıcının olayı yok sayılır, çıkış sıfırlar
    expect(d.olay('SIGNED_IN', 'u1')).toBe('yoksay');
    expect(d.olay('TOKEN_REFRESHED', 'u1')).toBe('yoksay');
    expect(d.olay('SIGNED_OUT', null)).toBe('cikis');
    expect(d.olay('SIGNED_IN', 'u1')).toBe('yukle');
  });

  it('araya giren yeni yükleme eskisinin sonucunu düşürür', async () => {
    const d = oturumDenetleyicisi(rpcOlustur([uA]), () => null);
    const eski = d.yukle('u1');
    const yeni = d.yukle('u2');
    expect(await eski).toBeNull();
    expect((await yeni)?.durum.tur).toBe('usta');
  });
});

describe('dükkân değiştirme', () => {
  it('iki üyelikte seçim silinince dukkan_sec', () => {
    const d = oturumDurumunuBelirle([uA, uB], [], 'dB');
    expect(d.tur).toBe('usta');
    expect(oturumDurumunuBelirle([uA, uB], [], null)).toEqual({ tur: 'dukkan_sec', uyelikler: [uA, uB] });
  });
});

describe('calisanHatasiniCevir', () => {
  it('anahtarları Türkçe metne çevirir', () => {
    expect(calisanHatasiniCevir('eposta_gecersiz')).toBe('E-posta geçersiz.');
    expect(calisanHatasiniCevir('davet_gecersiz')).toBe('Kod ya da e-posta yanlış. Dükkân sahibinden yeni kod isteyin.');
    expect(calisanHatasiniCevir('sifre_yanlis')).toBe('Bu e-postayla hesabınız var: mevcut şifrenizi yazın.');
    expect(calisanHatasiniCevir('cok_deneme')).toBe('Çok fazla deneme yapıldı. 15 dakika sonra tekrar deneyin.');
    expect(calisanHatasiniCevir('sifre_kisa')).toBe('Şifre en az 8 karakter olmalı.');
    expect(calisanHatasiniCevir('FunctionsFetchError Failed to fetch')).toBe('Bağlantı yok.');
    expect(calisanHatasiniCevir('baska')).toBe('Giriş yapılamadı. Tekrar deneyin.');
  });
});
