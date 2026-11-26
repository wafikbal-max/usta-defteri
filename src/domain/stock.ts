/**
 * Stok kuralları (saf fonksiyonlar).
 */
import type { Kurus, StockItem, StockMovement } from './types';

type Move = Pick<StockMovement, 'stockItemId' | 'delta' | 'unitCost' | 'workOrderItemId'>;

/**
 * Küsuratlı adetlerde (4,5 litre) kayan nokta artıkları birikmesin diye
 * miktarları binde bire yuvarlarız: 0.1 + 0.2 = 0.30000000000000004 → 0.3
 */
export function roundQty(q: number): number {
  return Math.round(q * 1000) / 1000;
}

/** Stok miktarı = hareketlerin toplamı */
export function stockQty(movements: Pick<StockMovement, 'delta'>[]): number {
  return roundQty(movements.reduce((s, m) => s + m.delta, 0));
}

/** Bütün stok kalemlerinin miktarı tek seferde: stockItemId → miktar */
export function stockQtyMap(movements: Pick<StockMovement, 'stockItemId' | 'delta'>[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const m of movements) map.set(m.stockItemId, (map.get(m.stockItemId) ?? 0) + m.delta);
  for (const [k, v] of map) map.set(k, roundQty(v));
  return map;
}

export type StockLevel = 'ok' | 'low' | 'negative';

/** Eksi: kırmızı uyarı. Minimumun altı: "Azaldı". */
export function stockLevel(qty: number, item: Pick<StockItem, 'minQty'>): StockLevel {
  if (qty < 0) return 'negative';
  if (qty < item.minQty) return 'low';
  return 'ok';
}

/**
 * Bir iş emri kaleminin stoktan şu an tuttuğu miktar, stok kalemine göre.
 * (çıkışlar − iadeler). Kalem değişince hedefle bu farkı kapatan hareket yazılır.
 */
export function heldByItem(movements: Move[], workOrderItemId: string): Map<string, number> {
  const held = new Map<string, number>();
  for (const m of movements) {
    if (m.workOrderItemId !== workOrderItemId) continue;
    held.set(m.stockItemId, (held.get(m.stockItemId) ?? 0) - m.delta);
  }
  for (const [k, v] of held) held.set(k, roundQty(v));
  return held;
}

export interface StockTarget {
  stockItemId: string;
  qty: number;
}

/**
 * Kalemin stokta tutması gereken miktara (target) ulaşmak için yazılacak
 * hareketler. Hiçbir eski hareket silinmez, sadece fark yazılır.
 *
 *  - Adet 2 → 3: −1 (is_emri)
 *  - Adet 3 → 1: +2 (iade)
 *  - Kalem silindi / teklif reddedildi (target null): tuttuğu kadar + (iade)
 *  - Stok kalemi değişti: eskisine iade, yenisinden çıkış
 *
 * İadede maliyet, o kalemin daha önceki çıkışlarının ortalama maliyetidir;
 * böylece kâr hesabında iade, çıkışı tam olarak sıfırlar.
 */
export function reconcileItemStock(
  movements: Move[],
  workOrderItemId: string,
  target: StockTarget | null,
  currentCost: (stockItemId: string) => Kurus,
): { stockItemId: string; delta: number; reason: 'is_emri' | 'iade'; unitCost: Kurus }[] {
  const held = heldByItem(movements, workOrderItemId);
  const ids = new Set<string>([...held.keys(), ...(target ? [target.stockItemId] : [])]);
  const out: { stockItemId: string; delta: number; reason: 'is_emri' | 'iade'; unitCost: Kurus }[] = [];

  for (const id of ids) {
    const want = target && target.stockItemId === id ? target.qty : 0;
    const have = held.get(id) ?? 0;
    const diff = roundQty(want - have); // pozitif: daha fazla çıkış gerekiyor
    if (diff === 0) continue;
    if (diff > 0) {
      out.push({ stockItemId: id, delta: -diff, reason: 'is_emri', unitCost: currentCost(id) });
    } else {
      out.push({ stockItemId: id, delta: -diff, reason: 'iade', unitCost: averageOutCost(movements, workOrderItemId, id) });
    }
  }
  return out;
}

/** Kalemin bir stok kaleminden yaptığı çıkışların ortalama birim maliyeti */
function averageOutCost(movements: Move[], workOrderItemId: string, stockItemId: string): Kurus {
  let qty = 0;
  let cost = 0;
  for (const m of movements) {
    if (m.workOrderItemId !== workOrderItemId || m.stockItemId !== stockItemId || m.delta >= 0) continue;
    qty += -m.delta;
    cost += -m.delta * m.unitCost;
  }
  return qty === 0 ? 0 : Math.round(cost / qty);
}
