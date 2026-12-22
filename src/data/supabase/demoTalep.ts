/** DemoTalepRepo'nun Supabase uygulaması: demo.sql fonksiyonları. */
import type { DemoTalepRepo, DemoTalepSatiri } from '../demoTalep';
import type { RpcIstemcisi } from './rpc';

export function createDemoTalepRepo(rpc: RpcIstemcisi): DemoTalepRepo {
  return {
    yoneticiMi: () => rpc.cagir<boolean>('platform_yoneticisi_mi'),
    listele: (durum, { limit, offset }) =>
      rpc.cagir<DemoTalepSatiri[]>('demo_talepleri_listele', { p_durum: durum, p_limit: limit, p_atla: offset }),
    async guncelle(id, durum, yoneticiNotu) {
      await rpc.cagir('demo_talebi_guncelle', { p_id: id, p_durum: durum, p_not: yoneticiNotu });
    },
  };
}
