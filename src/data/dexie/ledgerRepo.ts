/**
 * Müşteri carisi: ödemeler (kasa girişiyle birlikte), bakiyeler, veresiye.
 */
import { averageCollectionDays, customerBalance } from '../../domain/ledger';
import type { Customer, ID, LedgerEntry } from '../../domain/types';
import { nowISO } from '../../lib/id';
import { RepoError, type Debtor, type PaymentInput, type Repo } from '../types';
import { odemeYontemiDogrula } from '../ortak/dogrulama';
import { assertAmount, type Ctx } from './context';

export function ledgerRepo(
  ctx: Ctx,
): Pick<Repo, 'addPayment' | 'deletePayment' | 'getCustomerBalance' | 'getAverageCollectionDays' | 'listDebtors'> {
  const { db, write, rw, mustGet } = ctx;
  const ledgerOf = (customerId: ID) => db.ledger.where('customerId').equals(customerId).toArray();

  return {
    addPayment: (input) =>
      write(async () => {
        assertAmount(input.amount);
        odemeYontemiDogrula(input.method);
        return rw(async () => {
          const customer = await mustGet(db.customers.get(input.customerId), 'Müşteri');
          return writePayment(ctx, customer, input);
        });
      }),

    deletePayment: (ledgerEntryId) =>
      write(async () => {
        await rw(async () => {
          const entry = await mustGet(db.ledger.get(ledgerEntryId), 'Ödeme');
          if (entry.kind !== 'odeme') throw new RepoError('Sadece ödemeler silinebilir. Borç kaydı teslimden oluşur.');
          await db.cashEntries.where('ledgerEntryId').equals(ledgerEntryId).delete();
          await db.ledger.delete(ledgerEntryId);
        });
      }),

    async getCustomerBalance(customerId) {
      return customerBalance(await ledgerOf(customerId));
    },

    async getAverageCollectionDays(customerId) {
      return averageCollectionDays(await ledgerOf(customerId));
    },

    async listDebtors() {
      const [customers, ledger, vehicles] = await Promise.all([
        db.customers.toArray(),
        db.ledger.toArray(),
        db.vehicles.toArray(),
      ]);
      const byCustomer = new Map<ID, LedgerEntry[]>();
      for (const l of ledger) byCustomer.set(l.customerId, [...(byCustomer.get(l.customerId) ?? []), l]);
      const debtors: Debtor[] = [];
      for (const customer of customers) {
        const entries = byCustomer.get(customer.id) ?? [];
        const balance = customerBalance(entries);
        if (balance <= 0) continue;
        debtors.push({
          customer,
          balance,
          avgCollectionDays: averageCollectionDays(entries),
          vehicles: vehicles.filter((v) => v.ownerHistory.some((p) => p.customerId === customer.id)),
        });
      }
      return debtors.sort((a, b) => b.balance - a.balance);
    },
  };
}

/**
 * Ödeme + kasa girişi. Transaction içinde çağrılır (addPayment ve teslimdeki tahsilat aynı yolu kullanır).
 * Tutar önceden doğrulanmış olmalı.
 */
export async function writePayment(ctx: Ctx, customer: Customer, input: PaymentInput): Promise<LedgerEntry> {
  const { db, base } = ctx;
  const at = input.date ?? nowISO();
  const entry: LedgerEntry = {
    ...base(customer.shopId),
    customerId: customer.id,
    workOrderId: input.workOrderId,
    kind: 'odeme',
    amount: input.amount,
    method: input.method,
    date: at,
  };
  await db.ledger.add(entry);
  // KURAL: her ödeme aynı tutar ve yöntemle kasaya girer (aynı işlemde)
  await db.cashEntries.add({
    ...base(customer.shopId),
    direction: 'giris',
    amount: input.amount,
    method: input.method,
    category: 'tahsilat',
    description: customer.name,
    date: at,
    ledgerEntryId: entry.id,
    workOrderId: input.workOrderId,
  });
  return entry;
}
