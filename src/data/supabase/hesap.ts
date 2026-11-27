/** HesapRepo'nun Supabase uygulaması: panel.sql çalışan ve davet fonksiyonları. */
import type { Calisan, CalisanDaveti, HesapRepo, UretilenDavet } from '../hesap';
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
  };
}
