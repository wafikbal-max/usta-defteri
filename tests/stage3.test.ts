/**
 * 3. aşama Dexie testleri: ortak sözleşme (tests/sozlesme/takip.ts) + token + örnek veriler.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDexieRepo } from '../src/data/dexie/dexieRepo';
import type { Repo } from '../src/data/types';
import { generateToken } from '../src/domain/tracking';
import { takipSozlesmesi } from './sozlesme/takip';

let repo: Repo;
let n = 0;
beforeEach(() => {
  repo = createDexieRepo(`stage3-${++n}`);
});

takipSozlesmesi(async () => createDexieRepo(`stage3-${++n}`));

describe('token', () => {
  it('43 karakter base64url', () => {
    const t = generateToken();
    expect(t).toHaveLength(43);
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('art arda üretilen 1000 token birbirinden farklı', () => {
    const set = new Set(Array.from({ length: 1000 }, generateToken));
    expect(set.size).toBe(1000);
  });
});

describe('servis fişi (örnek veriler)', () => {
  it('fiş toplamları iş emri toplamlarıyla birebir aynı (örnek verilerdeki bütün iş emirleri)', async () => {
    await repo.loadSeed();
    const orders = [...(await repo.listOpenWorkOrders())];
    const vehicles = await repo.listVehicles();
    const ids = new Set(orders.map((o) => o.workOrder.id));
    for (const v of vehicles) for (const w of (await repo.getVehicleDetail(v.vehicle.id))!.workOrders) ids.add(w.workOrder.id);
    expect(ids.size).toBe(10);

    for (const id of ids) {
      const d = (await repo.getWorkOrderDetail(id))!;
      const r = (await repo.getReceipt(id))!;
      expect(r.totals.net).toBe(d.totals.net);
      expect(r.totals.vat).toBe(d.totals.vat);
      expect(r.totals.gross).toBe(d.totals.gross);
      expect(r.totals.paid).toBe(d.paidForWorkOrder);
      expect(r.lines.reduce((s, l) => s + l.total, 0)).toBe(d.totals.net);
      expect(r.lines).toHaveLength(d.items.filter((i) => i.approved).length);
    }
  });
});
