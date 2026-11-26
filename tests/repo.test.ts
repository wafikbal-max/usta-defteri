/**
 * Repo testleri. fake-indexeddb, Node ortamında IndexedDB'yi taklit eder;
 * böylece tarayıcı açmadan Dexie repo'sunu uçtan uca test edebiliyoruz.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDexieRepo } from '../src/data/dexie/dexieRepo';
import type { Repo } from '../src/data/types';

let repo: Repo;
let n = 0;

beforeEach(() => {
  // Her test kendi boş veritabanıyla başlasın
  repo = createDexieRepo(`test-${++n}`);
});

async function newVehicleWithOrder() {
  const vehicle = await repo.createVehicle({
    plate: '34 abc 123',
    brand: 'Fiat',
    model: 'Egea',
    owner: { create: { name: 'Ali Veli', phone: '0532 000 00 01', whatsappConsent: true } },
  });
  const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Fren sesi' });
  return { vehicle, wo };
}

describe('ilk açılış', () => {
  it('aynı anda gelen çağrılar tek dükkan ve 6 şablon oluşturur, hata vermez', async () => {
    const results = await Promise.all([repo.getShop(), repo.listVehicles(), repo.listTemplates(), repo.getShop()]);
    expect(results[0].id).toBe(results[3].id);
    expect(await repo.listTemplates()).toHaveLength(6);
  });

  it('aynı anda açılan iş emirleri farklı numara alır', async () => {
    const { vehicle } = await newVehicleWithOrder();
    const [a, b] = await Promise.all([
      repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'A' }),
      repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'B' }),
    ]);
    expect(a.no).not.toBe(b.no);
  });
});

describe('araç ve müşteri', () => {
  it('plakayı ve telefonu normalize ederek kaydeder', async () => {
    const { vehicle } = await newVehicleWithOrder();
    expect(vehicle.plate).toBe('34ABC123');
    const customers = await repo.listCustomers();
    expect(customers[0].phone).toBe('905320000001');
    expect(await repo.findVehicleByPlate('34abc 123')).not.toBeNull();
  });

  it('aynı plaka iki kez eklenemez', async () => {
    await newVehicleWithOrder();
    await expect(
      repo.createVehicle({
        plate: '34ABC123',
        brand: 'X',
        model: 'Y',
        owner: { create: { name: 'B', phone: '05320000002', whatsappConsent: false } },
      }),
    ).rejects.toThrow('zaten kayıtlı');
  });

  it('hatalı plaka ve telefonu reddeder', async () => {
    await expect(
      repo.createVehicle({ plate: 'abc', brand: 'X', model: 'Y', owner: { create: { name: 'B', phone: '05320000002', whatsappConsent: false } } }),
    ).rejects.toThrow('Plaka');
    await expect(
      repo.createVehicle({ plate: '06 A 1234', brand: 'X', model: 'Y', owner: { create: { name: 'B', phone: '123', whatsappConsent: false } } }),
    ).rejects.toThrow('Telefon');
  });

  it('plakaya ve müşteri adına göre arar', async () => {
    await newVehicleWithOrder();
    expect(await repo.listVehicles('34 ab')).toHaveLength(1);
    expect(await repo.listVehicles('ali')).toHaveLength(1);
    expect(await repo.listVehicles('VELİ')).toHaveLength(1);
    expect(await repo.listVehicles('06')).toHaveLength(0);
  });
});

describe('iş emri', () => {
  it('sıralı iş emri numarası verir', async () => {
    const { vehicle, wo } = await newVehicleWithOrder();
    const wo2 = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Yağ' });
    const year = new Date().getFullYear();
    expect(wo.no).toBe(`${year}-0001`);
    expect(wo2.no).toBe(`${year}-0002`);
  });

  it('kalem ekleyince toplam, KDV ve genel toplam hesaplanır', async () => {
    const { wo } = await newVehicleWithOrder();
    await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 2, unitPrice: 50000 });
    await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 100000 });
    const d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.totals).toEqual({ net: 200000, vat: 40000, gross: 240000 });
  });

  it('teslim edilince onaylı kalemler toplamı kadar borç oluşur', async () => {
    const { wo } = await newVehicleWithOrder();
    await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 1, unitPrice: 375000 });
    const customerId = wo.customerId;
    expect(await repo.getCustomerBalance(customerId)).toBe(0);

    await repo.setWorkOrderStatus(wo.id, 'hazir');
    expect(await repo.getCustomerBalance(customerId)).toBe(0); // hazır olmak borç yazmaz

    await repo.setWorkOrderStatus(wo.id, 'teslim');
    expect(await repo.getCustomerBalance(customerId)).toBe(450000); // 3.750 + %20 KDV
    const d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.workOrder.deliveredAt).not.toBeNull();
    expect(d.ledger.filter((l) => l.kind === 'borc')).toHaveLength(1);
  });

  it('teslimden sonra iş emri kilitlenir, ikinci borç oluşmaz', async () => {
    const { wo } = await newVehicleWithOrder();
    await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Filtre', qty: 1, unitPrice: 10000 });
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    await expect(repo.setWorkOrderStatus(wo.id, 'hazir')).rejects.toThrow('Teslim');
    await expect(
      repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'X', qty: 1, unitPrice: 1 }),
    ).rejects.toThrow('Teslim');
    expect(await repo.getCustomerBalance(wo.customerId)).toBe(12000);
  });

  it('ödeme alınca bakiye düşer', async () => {
    const { wo } = await newVehicleWithOrder();
    await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 1, unitPrice: 100000 });
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    await repo.addPayment({ customerId: wo.customerId, workOrderId: wo.id, amount: 50000, method: 'nakit' });
    expect(await repo.getCustomerBalance(wo.customerId)).toBe(70000);
    const d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.paidForWorkOrder).toBe(50000);
  });
});

describe('teklif ve onay', () => {
  it('teklifteki kalemler onaylanana kadar toplama girmez, onaylanınca girer', async () => {
    const { wo } = await newVehicleWithOrder();
    await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'Tespit', qty: 1, unitPrice: 50000 });
    const a = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Debriyaj seti', qty: 1, unitPrice: 650000 });
    const quote = await repo.createQuote(wo.id, [a.id]);

    let d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.workOrder.status).toBe('onay_bekliyor');
    expect(d.totals.net).toBe(50000);
    expect(d.pendingTotals.net).toBe(650000);
    expect(d.pendingQuote?.id).toBe(quote.id);

    await repo.decideQuote(quote.id, 'onaylandi', 'usta');
    d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.workOrder.status).toBe('serviste');
    expect(d.totals.net).toBe(700000);
    expect(d.quotes[0].status).toBe('onaylandi');
    expect(d.quotes[0].decidedAt).not.toBeNull();
    expect(d.quotes[0].decidedVia).toBe('usta');
  });

  it('reddedilen kalemler kayıtta kalır ama borca girmez', async () => {
    const { wo } = await newVehicleWithOrder();
    await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'Tespit', qty: 1, unitPrice: 50000 });
    const a = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Pahalı parça', qty: 1, unitPrice: 900000 });
    const q = await repo.createQuote(wo.id, [a.id]);
    await repo.decideQuote(q.id, 'reddedildi', 'usta');
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    const d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.items).toHaveLength(2);
    expect(await repo.getCustomerBalance(wo.customerId)).toBe(60000);
  });

  it('bekleyen teklif varken teslim edilemez ve ikinci teklif açılamaz', async () => {
    const { wo } = await newVehicleWithOrder();
    const a = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'P', qty: 1, unitPrice: 100 });
    await repo.createQuote(wo.id, [a.id]);
    await expect(repo.setWorkOrderStatus(wo.id, 'teslim')).rejects.toThrow('teklif');
    await expect(repo.createQuote(wo.id, [a.id])).rejects.toThrow('zaten');
  });
});

describe('sahip değişimi', () => {
  it('eski sahibin borcu yeni sahibe geçmez, yeni iş yeni sahibe yazılır', async () => {
    const { vehicle, wo } = await newVehicleWithOrder();
    await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'P', qty: 1, unitPrice: 100000 });
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    const oldOwner = wo.customerId;

    await repo.changeOwner(vehicle.id, { create: { name: 'Yeni Sahip', phone: '05320000009', whatsappConsent: true } });
    const detail = (await repo.getVehicleDetail(vehicle.id))!;
    const newOwner = detail.owner!.id;
    expect(newOwner).not.toBe(oldOwner);
    expect(detail.ownerHistory).toHaveLength(2);
    expect(detail.ownerHistory[0].to).not.toBeNull();
    expect(detail.ownerHistory[1].to).toBeNull();

    expect(await repo.getCustomerBalance(oldOwner)).toBe(120000);
    expect(await repo.getCustomerBalance(newOwner)).toBe(0);

    const wo2 = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Yağ' });
    expect(wo2.customerId).toBe(newOwner);
  });
});

describe('örnek veriler', () => {
  it('tutarlı yüklenir: 6 müşteri, 7 araç, 10 iş emri, 1 bekleyen teklif', async () => {
    await repo.loadSeed();
    expect(await repo.listCustomers()).toHaveLength(6);
    expect(await repo.listVehicles()).toHaveLength(7);
    const vehicles = await repo.listVehicles();
    let totalOrders = 0;
    for (const v of vehicles) totalOrders += (await repo.getVehicleDetail(v.vehicle.id))!.workOrders.length;
    expect(totalOrders).toBe(10);
    expect((await repo.getShop()).nextWorkOrderNo).toBe(11);
    const open = await repo.listOpenWorkOrders();
    expect(open).toHaveLength(4);
    expect(open.filter((o) => o.hasPendingQuote)).toHaveLength(1);
    expect((await repo.listTemplates()).map((t) => t.key)).toEqual([
      'arac_hazir',
      'durum_guncelleme',
      'teklif_onay',
      'parca_geldi',
      'bakim_hatirlatma',
      'borc_hatirlatma',
    ]);
  });

  it('veresiye listesi bakiyeye göre sıralı ve ortalama günler farklı', async () => {
    await repo.loadSeed();
    const debtors = await repo.listDebtors();
    const byName = Object.fromEntries(debtors.map((d) => [d.customer.name.split(' ')[0], d]));
    expect(debtors.map((d) => d.balance)).toEqual([...debtors.map((d) => d.balance)].sort((a, b) => b - a));
    expect(Object.keys(byName).sort()).toEqual(['Arslan', 'Hasan', 'Mehmet']);
    expect(byName.Mehmet.avgCollectionDays).toBe(42);
    expect(byName.Arslan.avgCollectionDays).toBe(18);
    expect(byName.Hasan.avgCollectionDays).toBeNull();
    // Hasan'ın borcu: triger 8.500 + KDV = 10.200 − 3.000 = 7.200 ₺
    expect(byName.Hasan.balance).toBe(720000);

    const customers = await repo.listCustomers();
    const ahmet = customers.find((c) => c.name.startsWith('Ahmet'))!;
    const fatma = customers.find((c) => c.name.startsWith('Fatma'))!;
    expect(await repo.getAverageCollectionDays(ahmet.id)).toBe(0);
    const ayse = customers.find((c) => c.name.startsWith('Ayşe'))!;
    expect(await repo.getAverageCollectionDays(ayse.id)).toBe(9);
    expect(await repo.getCustomerBalance(fatma.id)).toBe(0); // eski sahibin borcu ona geçmedi
  });

  it('sıfırlayınca boş dükkan ve varsayılan şablonlar kalır', async () => {
    await repo.loadSeed();
    await repo.resetAll();
    expect(await repo.listVehicles()).toHaveLength(0);
    expect(await repo.listTemplates()).toHaveLength(6);
    expect((await repo.getShop()).nextWorkOrderNo).toBe(1);
  });
});
