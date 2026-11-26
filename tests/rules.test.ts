import { describe, expect, it } from 'vitest';
import { deliveryDebtAmount, takeWorkOrderNo, transferOwnership, workSummary } from '../src/domain/rules';
import type { WorkOrderItem } from '../src/domain/types';

describe('takeWorkOrderNo', () => {
  it('aynı yılda sayacı kullanır ve bir artırır', () => {
    const r = takeWorkOrderNo({ nextWorkOrderNo: 7, workOrderYear: 2026 }, new Date(2026, 5, 1));
    expect(r.no).toBe('2026-0007');
    expect(r.shopPatch).toEqual({ nextWorkOrderNo: 8, workOrderYear: 2026 });
  });
  it('yıl değişince 1’den başlar', () => {
    const r = takeWorkOrderNo({ nextWorkOrderNo: 245, workOrderYear: 2026 }, new Date(2027, 0, 2));
    expect(r.no).toBe('2027-0001');
    expect(r.shopPatch).toEqual({ nextWorkOrderNo: 2, workOrderYear: 2027 });
  });
});

describe('deliveryDebtAmount', () => {
  const item = (unitPrice: number, approved: boolean) => ({ qty: 1, unitPrice, vatRate: 20, approved }) as WorkOrderItem;
  it('sadece onaylı kalemleri KDV dahil toplar', () => {
    expect(deliveryDebtAmount([item(100000, true), item(50000, false)])).toBe(120000);
  });
  it('kalem yoksa 0', () => {
    expect(deliveryDebtAmount([])).toBe(0);
  });
});

describe('transferOwnership', () => {
  it('açık dönemi kapatır, yeni sahibi ekler', () => {
    const r = transferOwnership({ ownerHistory: [{ customerId: 'a', from: '2020', to: null }] }, 'b', '2026');
    expect(r.currentOwnerId).toBe('b');
    expect(r.ownerHistory).toEqual([
      { customerId: 'a', from: '2020', to: '2026' },
      { customerId: 'b', from: '2026', to: null },
    ]);
  });
});

describe('workSummary', () => {
  it('kalemleri virgülle birleştirir, kalem yoksa şikayeti döner', () => {
    expect(workSummary([{ description: 'Balata' }, { description: ' Disk ' }])).toBe('Balata, Disk');
    expect(workSummary([], 'Fren sesi')).toBe('Fren sesi');
  });
});
