/**
 * Repo bölümü: bakım kayıtları, "Yaklaşanlar" ve hatırlatma (Dexie'de bakimRepo.ts'in karşılığı).
 * Sunucu aday araçları süzer (`yaklasan_kaynaklari`); durum ve sıralama src/domain/bakim.ts'te.
 */
import { bakimGirdisiHatasi, yaklasanlariKur, type Bakim, type YaklasanKaynagi } from '../../domain/bakim';
import { dayKey } from '../../lib/date';
import { RepoError, type Repo } from '../types';
import type { RpcIstemcisi } from './rpc';

export type BakimBolumu = Pick<Repo, 'listBakimlar' | 'bakimIsle' | 'bakimSil' | 'listYaklasanlar' | 'hatirlatmaKaydet'>;

export function bakimBolumu(
  rpc: RpcIstemcisi,
  dukkanId: string,
  yaz: <T>(fn: () => Promise<T>) => Promise<T>,
): BakimBolumu {
  return {
    listBakimlar: (aracId) => rpc.cagir<Bakim[]>('bakimlari_listele', { p_arac: aracId }),

    async bakimIsle(input) {
      const hata = bakimGirdisiHatasi(input, dayKey());
      if (hata) throw new RepoError(hata);
      const { aracId, ...bilgi } = input;
      await yaz(() => rpc.cagir<void>('bakim_isle', { p_arac: aracId, p_bilgi: bilgi }));
    },

    bakimSil: (bakimId) => yaz(() => rpc.cagir<void>('bakim_sil', { p_bakim: bakimId })),

    async listYaklasanlar(bugun) {
      const kaynaklar = await rpc.cagir<YaklasanKaynagi[]>('yaklasan_kaynaklari', { p_dukkan: dukkanId, p_bugun: bugun });
      return yaklasanlariKur(kaynaklar, bugun);
    },

    hatirlatmaKaydet: ({ aracId, konu, hedef }) =>
      yaz(() => rpc.cagir<void>('hatirlatma_kaydet', { p_arac: aracId, p_konu: konu, p_hedef: hedef })),
  };
}
