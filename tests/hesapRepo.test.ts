import { beforeAll, describe, expect, it } from 'vitest';
import { createHesapRepo } from '../src/data/supabase/hesap';
import { RepoError } from '../src/data/types';
import { ortamKur, pgliteRpc, yeniDukkanRepo, type Ortam } from './destek/pgliteRepo';

let o: Ortam;
beforeAll(async () => {
  o = await ortamKur();
}, 60_000);

describe('HesapRepo (Supabase, PGlite)', () => {
  it('sahip davet eder, listede görür, iptal edince düşer', async () => {
    const { rpc, dukkanId } = await yeniDukkanRepo(o);
    const h = createHesapRepo(rpc, dukkanId);
    const d = await h.calisanDavetEt({ ad: 'Deneme Çalışan', eposta: 'Deneme@Ornek.test', kasaGorur: false });
    expect(d.kod).toMatch(/^[0-9]{6}$/);
    const liste = await h.calisanDavetleri();
    expect(liste).toHaveLength(1);
    expect(liste[0]).toMatchObject({ ad: 'Deneme Çalışan', eposta: 'deneme@ornek.test', kasaGorur: false });
    await h.calisanDavetiniIptalEt(liste[0].id);
    expect(await h.calisanDavetleri()).toEqual([]);
    const uyeler = await h.calisanlariListele();
    expect(uyeler).toHaveLength(1);
    expect(uyeler[0].rol).toBe('sahip');
  });

  it('çalışan davet edemez', async () => {
    const { dukkanId } = await yeniDukkanRepo(o);
    const calisan = await yeniDukkanRepo(o, { rol: 'calisan' });
    // Çalışanı ilk dükkâna da üye yap
    await o.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol) values ($1, $2, 'calisan')`, [dukkanId, calisan.kullaniciId]);
    const h = createHesapRepo(pgliteRpc(o, calisan.kullaniciId), dukkanId);
    const r = h.calisanDavetEt({ ad: 'X', eposta: 'x@ornek.test', kasaGorur: true });
    await expect(r).rejects.toThrow(RepoError);
    await expect(r).rejects.toThrow('Bu işlem için yetkiniz yok.');
  });

  it('kendini değiştirme ve geçersiz e-posta Türkçe hataya çevrilir', async () => {
    const { rpc, dukkanId, kullaniciId } = await yeniDukkanRepo(o);
    const h = createHesapRepo(rpc, dukkanId);
    await expect(h.calisanGuncelle(kullaniciId, { kasaGorur: false })).rejects.toThrow('Kendi hesabınızı buradan değiştiremezsiniz.');
    await expect(h.calisanDavetEt({ ad: 'X', eposta: 'kotu', kasaGorur: false })).rejects.toThrow('E-posta geçersiz.');
    await expect(h.calisanDavetEt({ ad: 'X', eposta: `test${0}@yok.test`, kasaGorur: false })).resolves.toBeTruthy();
  });

  it('sahip eski kayıtları aktarır; çalışan aktaramaz; tekrar aktarım mükerrer açmaz', async () => {
    const { rpc, repo, dukkanId } = await yeniDukkanRepo(o);
    const h = createHesapRepo(rpc, dukkanId);
    const girdi = [
      { kod: 'CR900001', ad: 'Aktarılan Kişi', telefon: '905559000001', adres: null, il: 'Konya', ilce: null, not: null,
        araclar: [{ plaka: '42AK901', marka: 'Fiat', model: 'Doblo', yil: 2015, yakit: 'dizel', renk: null, sasiNo: null }] },
    ];
    expect(await h.eskiKayitlariAktar(girdi)).toEqual({ yeniMusteri: 1, mevcutMusteri: 0, yeniArac: 1, atlanan: [] });
    expect(await h.eskiKayitlariAktar(girdi)).toEqual({ yeniMusteri: 0, mevcutMusteri: 1, yeniArac: 0, atlanan: [] });
    const bulunan = await repo.findCustomerByPhone('0555 900 00 01');
    expect(bulunan?.name).toBe('Aktarılan Kişi');

    const calisan = await yeniDukkanRepo(o, { rol: 'calisan' });
    await o.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol) values ($1, $2, 'calisan')`, [dukkanId, calisan.kullaniciId]);
    const hc = createHesapRepo(pgliteRpc(o, calisan.kullaniciId), dukkanId);
    await expect(hc.eskiKayitlariAktar(girdi)).rejects.toThrow('Bu işlem için yetkiniz yok.');
  });
});
