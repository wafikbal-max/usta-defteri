import type { WorkOrderStatus } from './types';

type AcikDurum = Exclude<WorkOrderStatus, 'teslim'>;

/** İş emirleri sekmesi/menüsü rozeti: müşteri onayı bekleyen iş emri sayısı */
export function onayBekleyenSayisi(sayilar: Record<AcikDurum, number>): number {
  return sayilar.onay_bekliyor;
}
