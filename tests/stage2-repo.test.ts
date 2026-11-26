/**
 * 2. aşama repo testleri: stok, dışarıdan alım, parçacı, kasa, gün sonu, kâr.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDexieRepo } from '../src/data/dexie/dexieRepo';
import type { Repo } from '../src/data/types';
import { addDays, dayKey } from '../src/lib/date';

let repo: Repo;
let n = 0;
beforeEach(() => {
  repo = createDexieRepo(`stage2-${++n}`);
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

const qtyOf = async (id: string) => (await repo.getStockDetail(id))!.qty;
const supplierBalance = async (id: string) => (await repo.getSupplierDetail(id))!.balance;
const today = () => dayKey();

describe('stok ve iş emri', () => {
  it('stoktan kalem eklemek miktarı düşürür', async () => {
    const { wo, filter } = await setup();
    expect(await qtyOf(filter.id)).toBe(5);
    await repo.addItem({ workOrderId: wo.id, type: 'parca', source: 'stok', stockItemId: filter.id, description: 'Yağ filtresi', qty: 2, unitPrice: 35000 });
    expect(await qtyOf(filter.id)).toBe(3);
  });

  it('adedi azaltmak ve silmek miktarı geri getirir, eski hareketler silinmez', async () => {
    const { wo, filter } = await setup();
    const item = await repo.addItem({ workOrderId: wo.id, type: 'parca', source: 'stok', stockItemId: filter.id, description: 'Yağ filtresi', qty: 3, unitPrice: 35000 });
    await repo.updateItem(item.id, { qty: 1 });
    expect(await qtyOf(filter.id)).toBe(4);
    await repo.updateItem(item.id, { qty: 2 });
    expect(await qtyOf(filter.id)).toBe(3);
    await repo.deleteItem(item.id);
    expect(await qtyOf(filter.id)).toBe(5);

    const reasons = (await repo.getStockDetail(filter.id))!.movements.map((m) => m.movement.reason).reverse();
    expect(reasons).toEqual(['alis', 'is_emri', 'iade', 'is_emri', 'iade']);
  });

  it('stok eksiye düşebilir (engellenmez)', async () => {
    const { wo, filter } = await setup();
    await repo.addItem({ workOrderId: wo.id, type: 'parca', source: 'stok', stockItemId: filter.id, description: 'Yağ filtresi', qty: 7, unitPrice: 35000 });
    const d = (await repo.getStockDetail(filter.id))!;
    expect(d.qty).toBe(-2);
    expect(d.level).toBe('negative');
  });

  it('teklif reddedilince stoktan ayrılan parça geri döner', async () => {
    const { wo, filter } = await setup();
    const item = await repo.addItem({ workOrderId: wo.id, type: 'parca', source: 'stok', stockItemId: filter.id, description: 'Yağ filtresi', qty: 2, unitPrice: 35000 });
    const quote = await repo.createQuote(wo.id, [item.id]);
    expect(await qtyOf(filter.id)).toBe(3); // teklifteyken parça ayrılmış durur
    await repo.decideQuote(quote.id, 'reddedildi', 'usta');
    expect(await qtyOf(filter.id)).toBe(5);
  });

  it('kalem stoktan dışarıdana çevrilince stoğa iade yazılır', async () => {
    const { wo, filter } = await setup();
    const item = await repo.addItem({ workOrderId: wo.id, type: 'parca', source: 'stok', stockItemId: filter.id, description: 'Yağ filtresi', qty: 2, unitPrice: 35000 });
    await repo.updateItem(item.id, { source: 'disaridan', purchasePrice: 20000 });
    expect(await qtyOf(filter.id)).toBe(5);
  });

  it('stok girişi parçacıya borçlanınca parçacı bakiyesi artar, kasadan ödenince kasadan çıkar', async () => {
    const { filter, supplier } = await setup();
    expect(await supplierBalance(supplier.id)).toBe(90000); // 5 × 180 ₺
    await repo.addStockPurchase({ stockItemId: filter.id, qty: 2, unitCost: 20000, supplierId: supplier.id, payment: { mode: 'kasa', method: 'nakit' } });
    expect(await supplierBalance(supplier.id)).toBe(90000);
    expect(await qtyOf(filter.id)).toBe(7);
    const day = await repo.getCashDay(today());
    expect(day.summary.expense).toBe(40000);
    expect(day.entries[0].entry.category).toBe('parca_alis');
    // Son alış fiyatı kartta güncellenir
    expect((await repo.getStockDetail(filter.id))!.item.purchasePrice).toBe(20000);
  });

  it('sayım düzeltmesi miktarı verilen değere getirir', async () => {
    const { filter } = await setup();
    await repo.adjustStock(filter.id, 3, 'Sayım');
    expect(await qtyOf(filter.id)).toBe(3);
  });
});

describe('dışarıdan alınan parça', () => {
  it('"parçacıya borçlandım" parçacı bakiyesini artırır, kasayı etkilemez', async () => {
    const { wo, supplier } = await setup();
    const before = await supplierBalance(supplier.id);
    await repo.addItem({
      workOrderId: wo.id,
      type: 'parca',
      source: 'disaridan',
      description: 'Triger seti',
      qty: 1,
      unitPrice: 420000,
      purchasePrice: 310000,
      supplierId: supplier.id,
      purchasePayment: { mode: 'borc' },
    });
    expect(await supplierBalance(supplier.id)).toBe(before + 310000);
    const day = await repo.getCashDay(today());
    expect(day.entries).toHaveLength(0);
  });

  it('"şimdi ödedim" kasadan çıkış yazar, parçacı bakiyesi değişmez', async () => {
    const { wo, supplier } = await setup();
    const before = await supplierBalance(supplier.id);
    await repo.addItem({
      workOrderId: wo.id,
      type: 'parca',
      source: 'disaridan',
      description: 'Cam motoru',
      qty: 1,
      unitPrice: 145000,
      purchasePrice: 105000,
      supplierId: supplier.id,
      purchasePayment: { mode: 'kasa', method: 'nakit' },
    });
    expect(await supplierBalance(supplier.id)).toBe(before);
    const day = await repo.getCashDay(today());
    expect(day.entries[0].entry).toMatchObject({ direction: 'cikis', amount: 105000, method: 'nakit', category: 'parca_alis' });
    expect(day.entries[0].deletable).toBe(false);
  });

  it('borçlanmak için parçacı zorunlu', async () => {
    const { wo } = await setup();
    await expect(
      repo.addItem({ workOrderId: wo.id, type: 'parca', source: 'disaridan', description: 'X', qty: 1, unitPrice: 1000, purchasePrice: 500, purchasePayment: { mode: 'borc' } }),
    ).rejects.toThrow('parçacı');
  });

  it('adet ya da alış fiyatı değişince parçacı borcu güncellenir', async () => {
    const { wo, supplier } = await setup();
    const before = await supplierBalance(supplier.id);
    const item = await repo.addItem({
      workOrderId: wo.id, type: 'parca', source: 'disaridan', description: 'Disk', qty: 1, unitPrice: 125000,
      purchasePrice: 80000, supplierId: supplier.id, purchasePayment: { mode: 'borc' },
    });
    await repo.updateItem(item.id, { qty: 2 });
    expect(await supplierBalance(supplier.id)).toBe(before + 160000);
  });
});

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

describe('gün sonu', () => {
  const at = (key: string, h: number) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d, h).toISOString();
  };

  it('önceki gün sonu yokken: beklenen = o günün nakit girişi − nakit çıkışı, fark doğru', async () => {
    const { wo } = await setup();
    const d1 = addDays(today(), -1);
    await repo.addPayment({ customerId: wo.customerId, amount: 100000, method: 'nakit', date: at(d1, 10) });
    await repo.addPayment({ customerId: wo.customerId, amount: 50000, method: 'kart', date: at(d1, 11) });
    await repo.addExpense({ amount: 20000, method: 'nakit', category: 'kira', description: '', date: at(d1, 12) });

    const view = await repo.getCashDay(d1);
    expect(view.expectedCash).toBe(80000);
    const close = await repo.closeDay({ date: d1, countedCash: 75000, note: '' });
    expect(close.expectedCash).toBe(80000);
    expect(close.difference).toBe(-5000);
    expect(await repo.isDayClosed(d1)).toBe(true);
  });

  it('önceki gün sonu varken: sayılan nakit devreder', async () => {
    const { wo } = await setup();
    const d1 = addDays(today(), -1);
    await repo.addPayment({ customerId: wo.customerId, amount: 100000, method: 'nakit', date: at(d1, 10) });
    await repo.closeDay({ date: d1, countedCash: 99000, note: '' });

    await repo.addPayment({ customerId: wo.customerId, amount: 30000, method: 'nakit', date: at(today(), 10) });
    await repo.addExpense({ amount: 5000, method: 'nakit', category: 'yemek_cay', description: '', date: at(today(), 11) });
    const view = await repo.getCashDay(today());
    expect(view.expectedCash).toBe(99000 + 30000 - 5000);

    const close = await repo.closeDay({ date: today(), countedCash: 124000, note: 'tam' });
    expect(close.difference).toBe(0);
  });

  it('aynı gün yeniden kapatılırsa üzerine yazılır', async () => {
    const d = today();
    await repo.closeDay({ date: d, countedCash: 1000, note: '' });
    const again = await repo.closeDay({ date: d, countedCash: 2000, note: '' });
    expect(again.countedCash).toBe(2000);
    expect((await repo.getCashDay(d)).dayClose!.countedCash).toBe(2000);
  });
});

describe('iş emri kârı', () => {
  it('stoktan, dışarıdan ve işçilik karışık', async () => {
    const { wo, filter, supplier } = await setup();
    // stoktan 2 × (satış 350 ₺, maliyet 180 ₺) → kâr 340 ₺
    await repo.addItem({ workOrderId: wo.id, type: 'parca', source: 'stok', stockItemId: filter.id, description: 'Yağ filtresi', qty: 2, unitPrice: 35000 });
    // dışarıdan satış 4.200 ₺, alış 3.100 ₺ → kâr 1.100 ₺
    await repo.addItem({
      workOrderId: wo.id, type: 'parca', source: 'disaridan', description: 'Triger seti', qty: 1, unitPrice: 420000,
      purchasePrice: 310000, supplierId: supplier.id, purchasePayment: { mode: 'borc' },
    });
    // işçilik 1.500 ₺
    await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 150000 });

    const p = (await repo.getWorkOrderDetail(wo.id))!.profit;
    expect(p.partsSale).toBe(70000 + 420000);
    expect(p.partsCost).toBe(36000 + 310000);
    expect(p.labor).toBe(150000);
    expect(p.profit).toBe(34000 + 110000 + 150000);
    expect(p.unknownCostCount).toBe(0);
  });
});

describe('örnek veriler (2. aşama)', () => {
  it('stok, parçacı, kasa ve gün sonu tutarlı yüklenir', async () => {
    await repo.loadSeed();
    const stock = await repo.listStock();
    expect(stock).toHaveLength(15);
    expect(stock.filter((s) => s.level === 'negative').map((s) => s.item.name)).toEqual(['Ateşleme bobini']);
    expect(stock.filter((s) => s.level === 'low').length).toBeGreaterThanOrEqual(3);

    const suppliers = await repo.listSuppliers();
    expect(suppliers).toHaveLength(3);
    expect(suppliers[0].supplier.name).toBe('Başkent Oto Yedek Parça');
    expect(suppliers[0].balance).toBeGreaterThan(0);

    const closedDay = addDays(today(), -2);
    const view = await repo.getCashDay(closedDay);
    expect(view.dayClose).not.toBeNull();
    expect(view.dayClose!.difference).toBe(-5000);
    expect(view.expectedCash).toBe(view.dayClose!.expectedCash);
    expect(view.criticalStock).toBe(stock.filter((s) => s.level !== 'ok').length);
    // Kapanıştan sonraki günlerde kasa eksiye düşmemeli (gerçekçi örnek)
    expect((await repo.getCashDay(today())).expectedCash).toBeGreaterThan(0);

    // 1. aşama kontrolleri bozulmadı
    const debtors = await repo.listDebtors();
    expect(debtors.map((d) => d.customer.name.split(' ')[0]).sort()).toEqual(['Arslan', 'Hasan', 'Mehmet']);
    expect(debtors.find((d) => d.customer.name.startsWith('Mehmet'))!.avgCollectionDays).toBe(42);
  });
});
