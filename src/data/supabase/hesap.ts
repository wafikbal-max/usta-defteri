/** HesapRepo'nun Supabase uygulaması: panel.sql çalışan ve davet fonksiyonları. */
import { AKTARIM_PARCASI, type AktarimSonucu, type Calisan, type CalisanDaveti, type HesapRepo, type UretilenDavet } from '../hesap';
import { RepoError } from '../types';
import type { RpcIstemcisi } from './rpc';

export function createHesapRepo(rpc: RpcIstemcisi, dukkanId: string): HesapRepo {
  return {
    calisanlariListele: () => rpc.cagir<Calisan[]>('calisanlari_listele', { p_dukkan: dukkanId }),
    calisanDavetleri: () => rpc.cagir<CalisanDaveti[]>('calisan_davetleri_listele', { p_dukkan: dukkanId }),
    async calisanDavetEt(g) {
      const r = await rpc.cagir<{ kod: string; sonKullanma: string }>('calisan_davet_et', {
        p_dukkan: dukkanId,
        p_ad: g.ad,
        p_eposta: g.eposta,
        p_kasa_gorur: g.kasaGorur,
      });
      return { kod: r.kod, sonKullanma: r.sonKullanma };
    },
    async calisanDavetiniIptalEt(davetId) {
      await rpc.cagir('calisan_daveti_iptal', { p_davet: davetId });
    },
    async calisanGuncelle(kullaniciId, p) {
      await rpc.cagir('calisan_guncelle', { p_dukkan: dukkanId, p_kullanici: kullaniciId, p_bilgi: p });
    },
    async musteriDavetiOlustur(musteriId): Promise<UretilenDavet> {
      const r = await rpc.cagir<{ kod: string; sonKullanma: string }>('musteri_daveti_olustur', { p_musteri: musteriId });
      return { kod: r.kod, sonKullanma: r.sonKullanma };
    },
    async eskiKayitlariAktar(musteriler): Promise<AktarimSonucu> {
      if (musteriler.length > AKTARIM_PARCASI) throw new RepoError('Parça çok büyük.');
      // Önizlemedeki ek alanlar (kaynak satırlar) gönderilmez
      const parca = musteriler.map(({ kod, ad, telefon, adres, il, ilce, not, araclar }) => ({
        kod, ad, telefon, adres, il, ilce, not,
        araclar: araclar.map(({ plaka, marka, model, yil, yakit, renk, sasiNo }) => ({ plaka, marka, model, yil, yakit, renk, sasiNo })),
      }));
      return rpc.cagir<AktarimSonucu>('eski_kayitlari_aktar', { p_dukkan: dukkanId, p_parca: { musteriler: parca } });
    },
  };
}
