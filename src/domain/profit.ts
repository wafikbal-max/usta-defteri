/**
 * İş emri kârı (KDV hariç):
 *   parça satış toplamı − parça maliyeti + işçilik toplamı
 *
 * Parça maliyeti:
 *  - stoktan: o kalemin stok hareketlerindeki maliyet (çıkışlar − iadeler)
 *  - dışarıdan: adet × girilen alış fiyatı
 *  - alış fiyatı girilmemiş eski kayıtlar: maliyet bilinmiyor → kâra
 *    katılmaz, ayrıca sayılır (yanıltıcı yüksek kâr göstermemek için)
 *
 * Sadece onaylı kalemler hesaba girer (reddedilen/bekleyen teklif hariç).
 */
import { lineNet } from './money';
import type { Kurus, StockMovement, WorkOrderItem } from './types';

export interface Profit {
  partsSale: Kurus;
  partsCost: Kurus;
  labor: Kurus;
  profit: Kurus;
  /** Maliyeti bilinmediği için hesaba katılmayan parça kalemi sayısı */
  unknownCostCount: number;
}

type Move = Pick<StockMovement, 'workOrderItemId' | 'delta' | 'unitCost'>;

export function workOrderProfit(items: WorkOrderItem[], movements: Move[]): Profit {
  let partsSale = 0;
  let partsCost = 0;
  let labor = 0;
  let unknownCostCount = 0;

  for (const item of items) {
    if (!item.approved) continue;
    const net = lineNet(item);
    if (item.type === 'iscilik') {
      labor += net;
      continue;
    }
    const cost = itemCost(item, movements);
    if (cost === null) {
      unknownCostCount += 1;
      continue;
    }
    partsSale += net;
    partsCost += cost;
  }

  return { partsSale, partsCost, labor, profit: partsSale - partsCost + labor, unknownCostCount };
}

/** Bir parça kaleminin maliyeti; bilinmiyorsa null */
export function itemCost(item: WorkOrderItem, movements: Move[]): Kurus | null {
  if (item.source === 'stok') {
    let cost = 0;
    for (const m of movements) if (m.workOrderItemId === item.id) cost += -m.delta * m.unitCost;
    return Math.round(cost);
  }
  if (item.purchasePrice === undefined || item.purchasePrice === null) return null;
  return Math.round(item.qty * item.purchasePrice);
}
