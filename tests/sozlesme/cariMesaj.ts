/**
 * Cari (müşteri/parçacı ödemeleri) ve kasa girişi sözleşmesi.
 * Dexie ve Supabase repo'ları aynı sözleşmeyi koşar: `yeni` her çağrıda boş bir dükkânlık repo verir.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Repo } from '../../src/data/types';
import { dayKey } from '../../src/lib/date';

export function cariMesajSozlesmesi(yeni: () => Promise<Repo>): void {
  let repo: Repo;
  beforeEach(async () => {
    repo = await yeni();
  });

  async function setup() {
    const vehicle = await repo.createVehicle({
      plate: '06 ABC 42',
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Ali Veli', phone: '05320000001', whatsappConsent: true } },
    });
    const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Bakım' });
    const filter = await repo.saveStockItem({
      name: 'Yağ filtresi',
      brand: 'Mann',
      unit: 'adet',
      purchasePrice: 18000,
      salePrice: 35000,
      minQty: 2,
    });
    const supplier = await repo.saveSupplier({ name: 'Başkent Oto', phone: '0532 000 00 11', note: '' });
    await repo.addStockPurchase({ stockItemId: filter.id, qty: 5, unitCost: 18000, supplierId: supplier.id, payment: { mode: 'borc' } });
    return { vehicle, wo, filter, supplier };
  }

  const supplierBalance = async (id: string) => (await repo.getSupplierDetail(id))!.balance;
  const today = () => dayKey();

  describe('ödeme ve kasa', () => {
    it('müşteri ödemesi kasaya aynı tutar ve yöntemle girer; ödeme silinince kasa girişi de silinir', async () => {
      const { wo } = await setup();
      const p = await repo.addPayment({ customerId: wo.customerId, workOrderId: wo.id, amount: 150000, method: 'kart' });
      let day = await repo.getCashDay(today());
      expect(day.entries).toHaveLength(1);
      expect(day.entries[0].entry).toMatchObject({ direction: 'giris', amount: 150000, method: 'kart', category: 'tahsilat', ledgerEntryId: p.id });
      expect(day.summary.byMethod.kart.income).toBe(150000);

      await expect(repo.deleteCashEntry(day.entries[0].entry.id)).rejects.toThrow('ödemesine bağlı');

      await repo.deletePayment(p.id);
      day = await repo.getCashDay(today());
      expect(day.entries).toHaveLength(0);
      expect(await repo.getCustomerBalance(wo.customerId)).toBe(0);
    });

    it('borç kaydı ödeme gibi silinemez', async () => {
      const { wo } = await setup();
      await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 1000 });
      await repo.setWorkOrderStatus(wo.id, 'teslim');
      const debt = (await repo.getWorkOrderDetail(wo.id))!.ledger[0];
      await expect(repo.deletePayment(debt.id)).rejects.toThrow('Sadece ödemeler');
    });

    it('parçacıya ödeme: parçacı borcu düşer, kasadan çıkar', async () => {
      const { supplier } = await setup();
      await repo.paySupplier({ supplierId: supplier.id, amount: 40000, method: 'havale' });
      expect(await supplierBalance(supplier.id)).toBe(50000);
      const day = await repo.getCashDay(today());
      expect(day.entries[0].entry).toMatchObject({ direction: 'cikis', category: 'parcaci_odeme', amount: 40000, method: 'havale' });
      expect(day.supplierDebt).toBe(50000);
    });

    it('elle girilen gider silinebilir', async () => {
      const e = await repo.addExpense({ amount: 12000, method: 'nakit', category: 'yemek_cay', description: '' });
      expect(e.description).toBe('Yemek / çay');
      await repo.deleteCashEntry(e.id);
      expect((await repo.getCashDay(today())).entries).toHaveLength(0);
    });
  });
}
