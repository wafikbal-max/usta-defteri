/**
 * Parçacılar ve parçacı carisi. Parça alımının parası (kasadan ödendi /
 * parçacıya borç) burada yazılır; hem stok alışı hem iş emri kalemi kullanır.
 */
import { customerBalance } from '../../domain/ledger';
import type { CashEntry, ID, Kurus, Supplier, SupplierEntry, WorkOrderItem } from '../../domain/types';
import { nowISO } from '../../lib/id';
import { normalizePhone } from '../../lib/phone';
import { RepoError, type PurchasePayment, type Repo, type SupplierInput } from '../types';
import { assertAmount, type Ctx } from './context';

/** Parçacı borcu = borçlar − ödemeler (müşteri carisiyle aynı hesap) */
const supplierBalance = (entries: Pick<SupplierEntry, 'kind' | 'amount'>[]) => customerBalance(entries);

/**
 * Parça alımının parasını kaydeder (transaction içinde çağrılır):
 *  - kasa: kasadan çıkış (parca_alis)
 *  - borc: parçacıya borç (parçacı zorunlu)
 */
export async function recordPurchase(
  ctx: Ctx,
  opts: {
    shopId: ID;
    amount: Kurus;
    payment: PurchasePayment;
    supplierId?: ID;
    date: string;
    description: string;
    workOrderId?: ID;
    workOrderItemId?: ID;
    stockMovementId?: ID;
  },
) {
  const { db, base } = ctx;
  if (opts.amount <= 0) return; // bedava parça / fiyatı sıfır: para hareketi yok
  if (opts.payment.mode === 'borc') {
    if (!opts.supplierId) throw new RepoError('Borçlanmak için parçacı seçin.');
    await db.supplierEntries.add({
      ...base(opts.shopId),
      supplierId: opts.supplierId,
      kind: 'borc',
      amount: opts.amount,
      date: opts.date,
      note: opts.description,
      workOrderItemId: opts.workOrderItemId,
      stockMovementId: opts.stockMovementId,
    });
  } else {
    await db.cashEntries.add({
      ...base(opts.shopId),
      direction: 'cikis',
      amount: opts.amount,
      method: opts.payment.method,
      category: 'parca_alis',
      description: opts.description,
      date: opts.date,
      workOrderId: opts.workOrderId,
      workOrderItemId: opts.workOrderItemId,
      stockMovementId: opts.stockMovementId,
    });
  }
}

/**
 * Dışarıdan alınan kalem düzenlenince (adet, alış fiyatı, parçacı) bağlı
 * parçacı borcu ya da kasa çıkışı yeni tutara getirilir.
 * Ödeme şekli (kasa/borç) sonradan değişmez.
 */
export async function updateItemPurchase(ctx: Ctx, item: WorkOrderItem) {
  const { db } = ctx;
  if (item.purchasePrice === undefined) return;
  const amount = Math.round(item.qty * item.purchasePrice);
  const at = nowISO();
  const debt = await db.supplierEntries.where('workOrderItemId').equals(item.id).first();
  if (debt) {
    if (item.supplierId) await ctx.mustGet(db.suppliers.get(item.supplierId), 'Parçacı');
    await db.supplierEntries.update(debt.id, { amount, supplierId: item.supplierId ?? debt.supplierId, updatedAt: at });
  }
  const cash = await db.cashEntries.where('workOrderItemId').equals(item.id).first();
  if (cash) await db.cashEntries.update(cash.id, { amount, updatedAt: at });
}

function validateSupplier(input: SupplierInput): SupplierInput {
  const name = input.name.trim();
  if (!name) throw new RepoError('Parçacı adını yazın.');
  let phone = '';
  if (input.phone.trim()) {
    const p = normalizePhone(input.phone);
    if (!p) throw new RepoError('Telefon numarası hatalı. Örnek: 0532 000 00 01');
    phone = p;
  }
  return { name, phone, note: input.note.trim() };
}

export function supplierRepo(ctx: Ctx): Pick<Repo, 'listSuppliers' | 'getSupplierDetail' | 'saveSupplier' | 'paySupplier'> {
  const { db, write, rw, ensureShop, base, mustGet } = ctx;

  return {
    async listSuppliers() {
      const [suppliers, entries] = await Promise.all([db.suppliers.toArray(), db.supplierEntries.toArray()]);
      return suppliers
        .map((supplier) => ({
          supplier,
          balance: supplierBalance(entries.filter((e) => e.supplierId === supplier.id)),
        }))
        .sort((a, b) => b.balance - a.balance || a.supplier.name.localeCompare(b.supplier.name, 'tr'));
    },

    async getSupplierDetail(supplierId) {
      const supplier = await db.suppliers.get(supplierId);
      if (!supplier) return null;
      const entries = await db.supplierEntries.where('supplierId').equals(supplierId).toArray();
      entries.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
      return {
        supplier,
        balance: supplierBalance(entries),
        entries: entries.map((entry) => ({
          entry,
          label: entry.note || (entry.kind === 'borc' ? 'Parça alışı' : 'Ödeme'),
        })),
      };
    },

    saveSupplier: (input, supplierId) =>
      write(async () => {
        const data = validateSupplier(input);
        if (supplierId) {
          const current = await mustGet(db.suppliers.get(supplierId), 'Parçacı');
          const next: Supplier = { ...current, ...data, updatedAt: nowISO() };
          await db.suppliers.put(next);
          return next;
        }
        const shop = await ensureShop();
        const supplier: Supplier = { ...base(shop.id), ...data };
        await db.suppliers.add(supplier);
        return supplier;
      }),

    paySupplier: (input) =>
      write(async () => {
        assertAmount(input.amount);
        await rw(async () => {
          const supplier = await mustGet(db.suppliers.get(input.supplierId), 'Parçacı');
          const at = input.date ?? nowISO();
          const entry: SupplierEntry = {
            ...base(supplier.shopId),
            supplierId: supplier.id,
            kind: 'odeme',
            amount: input.amount,
            method: input.method,
            date: at,
            note: 'Ödeme',
          };
          await db.supplierEntries.add(entry);
          const cash: CashEntry = {
            ...base(supplier.shopId),
            direction: 'cikis',
            amount: input.amount,
            method: input.method,
            category: 'parcaci_odeme',
            description: supplier.name,
            date: at,
            supplierEntryId: entry.id,
          };
          await db.cashEntries.add(cash);
        });
      }),
  };
}
