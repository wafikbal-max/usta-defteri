/**
 * İş kuralları: veritabanından bağımsız saf fonksiyonlar.
 * Dexie repo'su da ileride Supabase repo'su da aynı kuralları buradan kullanır.
 */
import { approvedTotals } from './money';
import type { Kurus, Shop, Vehicle, WorkOrderItem } from './types';
import { formatWorkOrderNo } from './workOrder';

/**
 * Sıradaki iş emri numarası ve dükkanın güncellenmiş sayacı.
 * Yıl değiştiyse sayaç 1'den başlar.
 */
export function takeWorkOrderNo(shop: Pick<Shop, 'nextWorkOrderNo' | 'workOrderYear'>, now: Date) {
  const year = now.getFullYear();
  const seq = shop.workOrderYear === year ? shop.nextWorkOrderNo : 1;
  return {
    no: formatWorkOrderNo(year, seq),
    shopPatch: { nextWorkOrderNo: seq + 1, workOrderYear: year },
  };
}

/** Teslimde yazılacak borç: onaylı kalemlerin KDV dahil toplamı. 0 ise borç yazılmaz. */
export function deliveryDebtAmount(items: WorkOrderItem[]): Kurus {
  return approvedTotals(items).gross;
}

/** Araç sahibi değişince yeni sahiplik geçmişi */
export function transferOwnership(vehicle: Pick<Vehicle, 'ownerHistory'>, newOwnerId: string, at: string) {
  const history = vehicle.ownerHistory.map((p) => (p.to === null ? { ...p, to: at } : p));
  history.push({ customerId: newOwnerId, from: at, to: null });
  return { currentOwnerId: newOwnerId, ownerHistory: history };
}

/** İş emrinin kısa özeti (WhatsApp mesajlarındaki {is_ozeti}) */
export function workSummary(items: Pick<WorkOrderItem, 'description'>[], complaint = ''): string {
  const names = items.map((i) => i.description.trim()).filter(Boolean);
  if (names.length === 0) return complaint;
  return names.join(', ');
}
