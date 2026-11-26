/**
 * Şema geçişi testi: 1. aşama veritabanını gerçek veriyle oluşturur,
 * yeni kodla açar ve hiçbir kaydın kaybolmadığını, dönüşümlerin doğru
 * yapıldığını kontrol eder.
 */
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { UstaDB } from '../src/data/dexie/db';
import { createDexieRepo } from '../src/data/dexie/dexieRepo';
import { LEGACY_TEMPLATE_BODIES } from '../src/data/defaultTemplates';

const V1 = {
  shops: 'id',
  customers: 'id, name, phone',
  vehicles: 'id, &plate, currentOwnerId',
  workOrders: 'id, vehicleId, customerId, status, createdAt',
  workOrderItems: 'id, workOrderId',
  quotes: 'id, workOrderId, status',
  ledger: 'id, customerId, workOrderId, date',
  messageTemplates: 'id, &key',
  messageLogs: 'id, customerId, workOrderId',
};

describe('şema geçişi 1 → 3', () => {
  it('veri kaybolmaz, eski parçalar "dışarıdan" olur, eski ödemeler kasaya girer', async () => {
    const name = 'migration-test';
    const t = '2026-10-01T10:00:00.000Z';
    const base = { shopId: 'shop', createdAt: t, updatedAt: t };

    // 1) Eski (sürüm 1) veritabanını oluştur
    const old = new Dexie(name);
    old.version(1).stores(V1);
    await old.table('shops').add({ id: 'shop', name: 'Eski Dükkan', address: '', phone: '', taxOffice: '', taxNo: '', nextWorkOrderNo: 2, workOrderYear: 2026, createdAt: t, updatedAt: t });
    await old.table('customers').add({ id: 'c1', name: 'Ali', phone: '905320000001', whatsappConsent: true, ...base });
    await old.table('workOrderItems').bulkAdd([
      { id: 'i1', workOrderId: 'w1', type: 'parca', description: 'Balata', qty: 1, unitPrice: 100000, vatRate: 20, approved: true, ...base },
      { id: 'i2', workOrderId: 'w1', type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 50000, vatRate: 20, approved: true, ...base },
    ]);
    await old.table('ledger').bulkAdd([
      { id: 'l1', customerId: 'c1', workOrderId: 'w1', kind: 'borc', amount: 180000, date: t, ...base },
      { id: 'l2', customerId: 'c1', workOrderId: 'w1', kind: 'odeme', amount: 80000, method: 'kart', date: t, ...base },
    ]);
    old.close();

    // 2) Yeni kodla aç (geçiş otomatik çalışır)
    const db = new UstaDB(name);
    await db.open();
    expect(db.verno).toBe(3);

    const items = await db.workOrderItems.toArray();
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.id === 'i1')!.source).toBe('disaridan');
    expect(items.find((i) => i.id === 'i1')!.purchasePrice).toBeUndefined();
    expect(items.find((i) => i.id === 'i2')!.source).toBeUndefined(); // işçilikte kaynak olmaz

    expect(await db.ledger.count()).toBe(2);
    const cash = await db.cashEntries.toArray();
    expect(cash).toHaveLength(1);
    expect(cash[0]).toMatchObject({ direction: 'giris', amount: 80000, method: 'kart', category: 'tahsilat', ledgerEntryId: 'l2', description: 'Ali', date: t });
    db.close();

    // 3) Repo da eski veriyi görüyor
    const repo = createDexieRepo(name);
    expect((await repo.getShop()).name).toBe('Eski Dükkan');
    expect(await repo.getCustomerBalance('c1')).toBe(100000);
  });
});

describe('şema geçişi 2 → 3', () => {
  it('durum geçmişi geriye dönük üretilir; değiştirilmemiş şablonlar {link}li olur, değiştirilmiş olana dokunulmaz', async () => {
    const name = 'migration-v2-test';
    const base = (at: string) => ({ shopId: 'shop', createdAt: at, updatedAt: at });
    const old = new Dexie(name);
    old.version(1).stores(V1);
    old.version(2).stores({
      ...V1,
      workOrderItems: 'id, workOrderId, stockItemId, supplierId',
      stockItems: 'id, name, partCode',
      stockMovements: 'id, stockItemId, workOrderItemId, workOrderId, supplierId, date',
      suppliers: 'id, name',
      supplierEntries: 'id, supplierId, workOrderItemId, stockMovementId, date',
      cashEntries: 'id, date, ledgerEntryId, supplierEntryId, workOrderItemId, stockMovementId',
      dayCloses: 'id, &date',
    });
    const wo = (id: string, status: string, extra: object) => ({
      id, no: id, vehicleId: 'v', customerId: 'c', status, complaint: '', readyAt: null, deliveredAt: null,
      ...base('2026-10-01T09:00:00.000Z'), updatedAt: '2026-10-01T11:00:00.000Z', ...extra,
    });
    await old.table('workOrders').bulkAdd([
      wo('w-teslim', 'teslim', { readyAt: '2026-10-02T15:00:00.000Z', deliveredAt: '2026-10-02T17:00:00.000Z' }),
      wo('w-serviste', 'serviste', {}),
      wo('w-kabul', 'kabul', {}),
    ]);
    await old.table('messageTemplates').bulkAdd([
      { id: 't1', key: 'arac_hazir', title: 'x', body: LEGACY_TEMPLATE_BODIES.arac_hazir, ...base('2026-01-01T00:00:00.000Z') },
      { id: 't2', key: 'teklif_onay', title: 'x', body: 'Ustanın kendi metni', ...base('2026-01-01T00:00:00.000Z') },
    ]);
    old.close();

    const db = new UstaDB(name);
    await db.open();
    expect(db.verno).toBe(3);
    const logs = await db.statusLogs.toArray();
    const of = (id: string) => logs.filter((l) => l.workOrderId === id).map((l) => `${l.status}@${l.changedAt}`).sort();
    expect(of('w-teslim')).toEqual([
      'hazir@2026-10-02T15:00:00.000Z',
      'kabul@2026-10-01T09:00:00.000Z',
      'teslim@2026-10-02T17:00:00.000Z',
    ]);
    expect(of('w-serviste')).toEqual(['kabul@2026-10-01T09:00:00.000Z', 'serviste@2026-10-01T11:00:00.000Z']);
    expect(of('w-kabul')).toEqual(['kabul@2026-10-01T09:00:00.000Z']);

    const t = await db.messageTemplates.toArray();
    expect(t.find((x) => x.key === 'arac_hazir')!.body).toContain('{link}');
    expect(t.find((x) => x.key === 'teklif_onay')!.body).toBe('Ustanın kendi metni');
    db.close();
  });
});
