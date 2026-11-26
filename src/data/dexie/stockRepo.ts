/**
 * Stok: kartlar, alış, sayım düzeltmesi ve iş emri kalemleriyle senkron.
 */
import { reconcileItemStock, roundQty, stockLevel, stockQty, stockQtyMap, type StockTarget } from '../../domain/stock';
import type { ID, StockItem, StockMovement, WorkOrderItem } from '../../domain/types';
import { UNIT_LABELS } from '../../domain/types';
import { nowISO } from '../../lib/id';
import { RepoError, type Repo, type StockItemInput, type StockSummary } from '../types';
import { assertAmount, type Ctx } from './context';
import { recordPurchase } from './supplierRepo';

/**
 * Kalemin stokta tutması gereken miktar.
 * Stoktan parça değilse ya da teklifte reddedildiyse stok tutmaz (null).
 */
export function stockTargetOf(item: WorkOrderItem, rejected: boolean): StockTarget | null {
  if (rejected || item.type !== 'parca' || item.source !== 'stok' || !item.stockItemId) return null;
  return { stockItemId: item.stockItemId, qty: item.qty };
}

/**
 * Kalemin stok hareketlerini hedefe getirir. Eski hareketler silinmez,
 * sadece farkı kapatan yeni hareket(ler) yazılır. Transaction içinde çağrılır.
 */
export async function syncItemStock(ctx: Ctx, item: WorkOrderItem, target: StockTarget | null, at = nowISO()) {
  const { db, base, mustGet } = ctx;
  if (target) await mustGet(db.stockItems.get(target.stockItemId), 'Stok kalemi');

  const moves = await db.stockMovements.where('workOrderItemId').equals(item.id).toArray();
  const ids = [...new Set([...moves.map((m) => m.stockItemId), ...(target ? [target.stockItemId] : [])])];
  const stockItems = await db.stockItems.bulkGet(ids);
  const cost = new Map(stockItems.filter(Boolean).map((s) => [s!.id, s!.purchasePrice]));

  const plan = reconcileItemStock(moves, item.id, target, (id) => cost.get(id) ?? 0);
  for (const p of plan) {
    await db.stockMovements.add({
      ...base(item.shopId, at),
      stockItemId: p.stockItemId,
      delta: p.delta,
      reason: p.reason,
      workOrderId: item.workOrderId,
      workOrderItemId: item.id,
      unitCost: p.unitCost,
      date: at,
      note: p.reason === 'iade' ? 'İş emrinden stoğa geri döndü' : undefined,
    });
  }
}

function validateStockInput(input: StockItemInput): StockItemInput {
  const name = input.name.trim();
  if (!name) throw new RepoError('Parça adını yazın.');
  assertAmount(input.purchasePrice, 'Alış fiyatı', true);
  assertAmount(input.salePrice, 'Satış fiyatı', true);
  if (!(input.minQty >= 0)) throw new RepoError('Minimum miktar hatalı.');
  if (!(input.unit in UNIT_LABELS)) throw new RepoError('Birim hatalı.');
  return {
    ...input,
    name,
    brand: input.brand.trim(),
    partCode: input.partCode?.trim() || undefined,
  };
}

export function stockRepo(ctx: Ctx): Pick<
  Repo,
  'listStock' | 'getStockDetail' | 'saveStockItem' | 'addStockPurchase' | 'adjustStock'
> {
  const { db, write, rw, ensureShop, base, mustGet } = ctx;

  return {
    async listStock(search = '') {
      const [items, moves] = await Promise.all([db.stockItems.toArray(), db.stockMovements.toArray()]);
      const qty = stockQtyMap(moves);
      const q = search.trim().toLocaleLowerCase('tr-TR');
      const order = { negative: 0, low: 1, ok: 2 };
      return items
        .filter(
          (i) =>
            !q ||
            [i.name, i.brand, i.partCode ?? ''].some((f) => f.toLocaleLowerCase('tr-TR').includes(q)),
        )
        .map((item): StockSummary => {
          const n = qty.get(item.id) ?? 0;
          return { item, qty: n, level: stockLevel(n, item) };
        })
        .sort((a, b) => {
          // pasifler en altta, sonra eksi, azalan, normal; aynı grupta ada göre
          if (a.item.active !== b.item.active) return a.item.active ? -1 : 1;
          if (a.level !== b.level) return order[a.level] - order[b.level];
          return a.item.name.localeCompare(b.item.name, 'tr');
        });
    },

    async getStockDetail(stockItemId) {
      const item = await db.stockItems.get(stockItemId);
      if (!item) return null;
      const moves = await db.stockMovements.where('stockItemId').equals(stockItemId).toArray();
      moves.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
      const woIds = [...new Set(moves.map((m) => m.workOrderId).filter(Boolean) as ID[])];
      const supIds = [...new Set(moves.map((m) => m.supplierId).filter(Boolean) as ID[])];
      const [orders, suppliers] = await Promise.all([db.workOrders.bulkGet(woIds), db.suppliers.bulkGet(supIds)]);
      const woMap = new Map(orders.filter(Boolean).map((o) => [o!.id, o!]));
      const vehicles = await db.vehicles.bulkGet([...new Set([...woMap.values()].map((o) => o.vehicleId))]);
      const vMap = new Map(vehicles.filter(Boolean).map((v) => [v!.id, v!]));
      const sMap = new Map(suppliers.filter(Boolean).map((s) => [s!.id, s!]));
      const qty = stockQty(moves);
      return {
        item,
        qty,
        level: stockLevel(qty, item),
        movements: moves.map((movement) => {
          const wo = movement.workOrderId ? woMap.get(movement.workOrderId) : undefined;
          return {
            movement,
            workOrderNo: wo?.no,
            plate: wo ? vMap.get(wo.vehicleId)?.plate : undefined,
            supplierName: movement.supplierId ? sMap.get(movement.supplierId)?.name : undefined,
          };
        }),
      };
    },

    saveStockItem: (input, stockItemId) =>
      write(async () => {
        const data = validateStockInput(input);
        if (stockItemId) {
          const current = await mustGet(db.stockItems.get(stockItemId), 'Stok kalemi');
          const next: StockItem = { ...current, ...data, active: data.active ?? current.active, updatedAt: nowISO() };
          await db.stockItems.put(next);
          return next;
        }
        const shop = await ensureShop();
        const item: StockItem = { ...base(shop.id), ...data, active: data.active ?? true };
        await db.stockItems.add(item);
        return item;
      }),

    addStockPurchase: (input) =>
      write(async () => {
        const shop = await ensureShop();
        if (!(input.qty > 0)) throw new RepoError('Adet sıfırdan büyük olmalı.');
        assertAmount(input.unitCost, 'Birim maliyet', true);
        return rw(async () => {
          const item = await mustGet(db.stockItems.get(input.stockItemId), 'Stok kalemi');
          if (input.supplierId) await mustGet(db.suppliers.get(input.supplierId), 'Parçacı');
          const at = input.date ?? nowISO();
          const qty = roundQty(input.qty);
          const movement: StockMovement = {
            ...base(shop.id),
            stockItemId: item.id,
            delta: qty,
            reason: 'alis',
            unitCost: input.unitCost,
            supplierId: input.supplierId,
            date: at,
          };
          await db.stockMovements.add(movement);
          // Son alış fiyatı kartta güncellenir; bundan sonraki kullanımlar bu maliyetle yazılır
          await db.stockItems.update(item.id, { purchasePrice: input.unitCost, updatedAt: nowISO() });
          await recordPurchase(ctx, {
            shopId: shop.id,
            amount: Math.round(qty * input.unitCost),
            payment: input.payment,
            supplierId: input.supplierId,
            date: at,
            description: `Stok alışı: ${item.name} × ${String(qty).replace('.', ',')}`,
            stockMovementId: movement.id,
          });
          return movement;
        });
      }),

    adjustStock: (stockItemId, countedQty, note) =>
      write(async () => {
        if (!Number.isFinite(countedQty)) throw new RepoError('Miktar hatalı.');
        await rw(async () => {
          const item = await mustGet(db.stockItems.get(stockItemId), 'Stok kalemi');
          const current = stockQty(await db.stockMovements.where('stockItemId').equals(stockItemId).toArray());
          const delta = roundQty(countedQty - current);
          if (delta === 0) return;
          const at = nowISO();
          await db.stockMovements.add({
            ...base(item.shopId, at),
            stockItemId,
            delta,
            reason: 'duzeltme',
            unitCost: item.purchasePrice,
            date: at,
            note: note.trim() || 'Sayım düzeltmesi',
          });
        });
      }),
  };
}
