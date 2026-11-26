/**
 * 2. aşama Dexie testleri: ortak sözleşme (tests/sozlesme/) + örnek veriler.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDexieRepo } from '../src/data/dexie/dexieRepo';
import type { Repo } from '../src/data/types';
import { addDays, dayKey } from '../src/lib/date';
import { cariMesajSozlesmesi } from './sozlesme/cariMesaj';
import { stokKasaSozlesmesi } from './sozlesme/stokKasa';

let repo: Repo;
let n = 0;
beforeEach(() => {
  repo = createDexieRepo(`stage2-${++n}`);
});

const yeni = async () => createDexieRepo(`stage2-${++n}`);
cariMesajSozlesmesi(yeni);
stokKasaSozlesmesi(yeni);

const today = () => dayKey();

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
