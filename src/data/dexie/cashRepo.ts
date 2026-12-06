/**
 * Kasa: günlük görünüm, gider, gün sonu.
 */
import { expectedCash, summarizeDay } from '../../domain/cash';
import { donemOzeti, kasaToplamlari } from '../../domain/kasaDonemi';
import { customerBalance } from '../../domain/ledger';
import { stockLevel, stockQtyMap } from '../../domain/stock';
import type { CashEntry, DayClose, ID } from '../../domain/types';
import { CASH_CATEGORY_LABELS } from '../../domain/types';
import { dayKey } from '../../lib/date';
import { nowISO } from '../../lib/id';
import { RepoError, type Repo } from '../types';
import { assertAmount, type Ctx } from './context';

/** Pozitif bakiyelerin toplamı (alacak / borç toplamı) */
function sumPositiveBalances<T extends { kind: 'borc' | 'odeme'; amount: number }>(entries: T[], key: (e: T) => ID) {
  const groups = new Map<ID, T[]>();
  for (const e of entries) groups.set(key(e), [...(groups.get(key(e)) ?? []), e]);
  let total = 0;
  for (const list of groups.values()) total += Math.max(0, customerBalance(list));
  return total;
}

const GUN = /^\d{4}-\d{2}-\d{2}$/;

export function cashRepo(ctx: Ctx): Pick<Repo, 'getCashDay' | 'kasaDonemi' | 'addExpense' | 'deleteCashEntry' | 'closeDay' | 'isDayClosed'> {
  const { db, write, rw, ensureShop, base, mustGet } = ctx;

  return {
    async getCashDay(date) {
      const [cash, closes, ledger, supplierEntries, stockItems, moves] = await Promise.all([
        db.cashEntries.toArray(),
        db.dayCloses.toArray(),
        db.ledger.toArray(),
        db.supplierEntries.toArray(),
        db.stockItems.toArray(),
        db.stockMovements.toArray(),
      ]);

      const today = cash.filter((e) => dayKey(e.date) === date).sort((a, b) => a.date.localeCompare(b.date));
      const woIds = [...new Set(today.map((e) => e.workOrderId).filter(Boolean) as ID[])];
      const orders = await db.workOrders.bulkGet(woIds);
      const woNo = new Map(orders.filter(Boolean).map((o) => [o!.id, o!.no]));

      const qty = stockQtyMap(moves);
      const criticalStock = stockItems.filter((i) => i.active && stockLevel(qty.get(i.id) ?? 0, i) !== 'ok').length;

      return {
        date,
        summary: summarizeDay(cash, date),
        entries: today.map((entry) => ({
          entry,
          workOrderNo: entry.workOrderId ? woNo.get(entry.workOrderId) : undefined,
          deletable: !entry.ledgerEntryId && !entry.supplierEntryId && !entry.workOrderItemId && !entry.stockMovementId,
        })),
        expectedCash: expectedCash(cash, closes, date),
        dayClose: closes.find((c) => c.date === date) ?? null,
        receivables: sumPositiveBalances(ledger, (l) => l.customerId),
        supplierDebt: sumPositiveBalances(supplierEntries, (e) => e.supplierId),
        criticalStock,
      };
    },

    async kasaDonemi(baslangic, bitis) {
      if (!GUN.test(bitis) || (baslangic !== null && (!GUN.test(baslangic) || baslangic > bitis))) throw new RepoError('Tarih hatalı.');
      const cash = await db.cashEntries.toArray();
      const secilen = cash.filter((e) => {
        const k = dayKey(e.date);
        return k <= bitis && (baslangic === null || k >= baslangic);
      });
      return { baslangic, bitis, ...donemOzeti(kasaToplamlari(secilen)) };
    },

    addExpense: (input) =>
      write(async () => {
        assertAmount(input.amount);
        if (input.category === 'tahsilat') throw new RepoError('Tahsilat, müşteriden ödeme alınarak girilir.');
        const shop = await ensureShop();
        const entry: CashEntry = {
          ...base(shop.id),
          direction: 'cikis',
          amount: input.amount,
          method: input.method,
          category: input.category,
          description: input.description.trim() || CASH_CATEGORY_LABELS[input.category],
          date: input.date ?? nowISO(),
        };
        await db.cashEntries.add(entry);
        return entry;
      }),

    deleteCashEntry: (cashEntryId) =>
      write(async () => {
        const e = await mustGet(db.cashEntries.get(cashEntryId), 'Kasa kaydı');
        if (e.ledgerEntryId) throw new RepoError('Bu kayıt bir müşteri ödemesine bağlı. Ödemeyi iş emrinden silin.');
        if (e.supplierEntryId || e.workOrderItemId || e.stockMovementId)
          throw new RepoError('Bu kayıt bir parça alımına bağlı, buradan silinemez.');
        await db.cashEntries.delete(cashEntryId);
      }),

    closeDay: (input) =>
      write(async () => {
        assertAmount(input.countedCash, 'Sayılan para', true);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new RepoError('Tarih hatalı.');
        const shop = await ensureShop();
        return rw(async () => {
          const [cash, closes] = await Promise.all([db.cashEntries.toArray(), db.dayCloses.toArray()]);
          const expected = expectedCash(cash, closes, input.date);
          const at = nowISO();
          const existing = closes.find((c) => c.date === input.date);
          // Yeniden kapatma izi: önceki kapanış revisions başına eklenir
          const revisions = existing
            ? [
                { expectedCash: existing.expectedCash, countedCash: existing.countedCash, difference: existing.difference, note: existing.note, closedAt: existing.closedAt },
                ...(existing.revisions ?? []),
              ]
            : undefined;
          const record: DayClose = {
            ...(existing ?? base(shop.id, at)),
            ...(revisions ? { revisions } : {}),
            date: input.date,
            expectedCash: expected,
            countedCash: input.countedCash,
            difference: input.countedCash - expected,
            note: input.note.trim(),
            closedAt: at,
            updatedAt: at,
          };
          // Aynı gün yeniden kapatılırsa eski kapanışın üzerine yazılır
          await db.dayCloses.put(record);
          return record;
        });
      }),

    async isDayClosed(date) {
      return (await db.dayCloses.where('date').equals(date).count()) > 0;
    },
  };
}
