import { describe, expect, it } from 'vitest';
import { expectedCash, summarizeDay } from '../src/domain/cash';
import { workOrderProfit } from '../src/domain/profit';
import { reconcileItemStock, stockLevel, stockQty } from '../src/domain/stock';
import type { CashEntry, StockMovement, WorkOrderItem } from '../src/domain/types';
import { addDays, dayKey } from '../src/lib/date';

describe('tarih yardımcıları', () => {
  it('yerel gün anahtarı ve gün ekleme', () => {
    expect(dayKey(new Date(2026, 10, 23, 23, 59))).toBe('2026-11-23');
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('stok', () => {
  it('miktar hareketlerin toplamı, küsurat birikmez', () => {
    expect(stockQty([{ delta: 10 }, { delta: -0.1 }, { delta: -0.2 }])).toBe(9.7);
  });
  it('seviye: eksi, azaldı, normal', () => {
    expect(stockLevel(-1, { minQty: 2 })).toBe('negative');
    expect(stockLevel(1, { minQty: 2 })).toBe('low');
    expect(stockLevel(2, { minQty: 2 })).toBe('ok');
  });

  const cost = () => 1000;
  type M = Pick<StockMovement, 'stockItemId' | 'delta' | 'unitCost' | 'workOrderItemId'>;

  it('yeni kalem: hedef kadar çıkış', () => {
    expect(reconcileItemStock([], 'i1', { stockItemId: 's1', qty: 2 }, cost)).toEqual([
      { stockItemId: 's1', delta: -2, reason: 'is_emri', unitCost: 1000 },
    ]);
  });
  it('adet azalınca fark kadar iade, artınca fark kadar çıkış', () => {
    const moves: M[] = [{ stockItemId: 's1', delta: -3, unitCost: 800, workOrderItemId: 'i1' }];
    expect(reconcileItemStock(moves, 'i1', { stockItemId: 's1', qty: 1 }, cost)).toEqual([
      { stockItemId: 's1', delta: 2, reason: 'iade', unitCost: 800 },
    ]);
    expect(reconcileItemStock(moves, 'i1', { stockItemId: 's1', qty: 4 }, cost)).toEqual([
      { stockItemId: 's1', delta: -1, reason: 'is_emri', unitCost: 1000 },
    ]);
  });
  it('silinince tutulan miktar iade edilir; stok kalemi değişince eskisi iade, yenisi çıkış', () => {
    const moves: M[] = [{ stockItemId: 's1', delta: -2, unitCost: 800, workOrderItemId: 'i1' }];
    expect(reconcileItemStock(moves, 'i1', null, cost)).toEqual([{ stockItemId: 's1', delta: 2, reason: 'iade', unitCost: 800 }]);
    expect(reconcileItemStock(moves, 'i1', { stockItemId: 's2', qty: 2 }, cost)).toEqual([
      { stockItemId: 's1', delta: 2, reason: 'iade', unitCost: 800 },
      { stockItemId: 's2', delta: -2, reason: 'is_emri', unitCost: 1000 },
    ]);
  });
  it('değişiklik yoksa hareket yok', () => {
    const moves: M[] = [{ stockItemId: 's1', delta: -2, unitCost: 800, workOrderItemId: 'i1' }];
    expect(reconcileItemStock(moves, 'i1', { stockItemId: 's1', qty: 2 }, cost)).toEqual([]);
  });
});

describe('iş emri kârı', () => {
  const item = (p: Partial<WorkOrderItem>): WorkOrderItem =>
    ({ id: 'x', type: 'parca', qty: 1, unitPrice: 0, vatRate: 20, approved: true, ...p }) as WorkOrderItem;

  it('stoktan, dışarıdan ve işçilik karışık', () => {
    const items = [
      // stoktan 2 adet, satış 1.250 ₺ → 2.500 ₺; maliyet 2 × 800 = 1.600 ₺
      item({ id: 'a', source: 'stok', stockItemId: 's1', qty: 2, unitPrice: 125000 }),
      // dışarıdan: satış 4.200 ₺, alış 3.100 ₺
      item({ id: 'b', source: 'disaridan', unitPrice: 420000, purchasePrice: 310000 }),
      // işçilik 1.500 ₺
      item({ id: 'c', type: 'iscilik', unitPrice: 150000 }),
      // reddedilmiş parça hesaba girmez
      item({ id: 'd', source: 'disaridan', unitPrice: 999900, purchasePrice: 1, approved: false }),
    ];
    const moves = [{ workOrderItemId: 'a', delta: -2, unitCost: 80000 }];
    expect(workOrderProfit(items, moves)).toEqual({
      partsSale: 670000,
      partsCost: 470000,
      labor: 150000,
      profit: 350000,
      unknownCostCount: 0,
    });
  });

  it('stoktan iade edilen kısım maliyetten düşer', () => {
    const items = [item({ id: 'a', source: 'stok', qty: 1, unitPrice: 100000 })];
    const moves = [
      { workOrderItemId: 'a', delta: -3, unitCost: 50000 },
      { workOrderItemId: 'a', delta: 2, unitCost: 50000 },
    ];
    expect(workOrderProfit(items, moves).profit).toBe(50000);
  });

  it('alış fiyatı bilinmeyen eski parça kâra katılmaz, sayılır', () => {
    const items = [item({ id: 'a', source: 'disaridan', unitPrice: 100000 }), item({ id: 'b', type: 'iscilik', unitPrice: 50000 })];
    const p = workOrderProfit(items, []);
    expect(p.profit).toBe(50000);
    expect(p.unknownCostCount).toBe(1);
  });
});

describe('kasa ve gün sonu', () => {
  const at = (day: string, h = 12) => `${day}T${String(h).padStart(2, '0')}:00:00`; // yerel saat
  const e = (direction: 'giris' | 'cikis', amount: number, method: CashEntry['method'], day: string) => ({
    direction,
    amount,
    method,
    date: new Date(at(day)).toISOString(),
  });

  const entries = [
    e('giris', 100000, 'nakit', '2026-11-20'),
    e('giris', 50000, 'kart', '2026-11-21'),
    e('giris', 30000, 'nakit', '2026-11-21'),
    e('cikis', 5000, 'nakit', '2026-11-21'),
    e('giris', 20000, 'nakit', '2026-11-22'),
    e('cikis', 10000, 'havale', '2026-11-23'),
    e('giris', 7000, 'nakit', '2026-11-23'),
  ];

  it('gün özeti ve yönteme göre dağılım', () => {
    const s = summarizeDay(entries, '2026-11-21');
    expect(s.income).toBe(80000);
    expect(s.expense).toBe(5000);
    expect(s.net).toBe(75000);
    expect(s.byMethod.kart.income).toBe(50000);
    expect(s.byMethod.nakit).toEqual({ income: 30000, expense: 5000 });
  });

  it('önceki gün sonu yoksa: 0 + o günün nakit hareketleri (kart/havale sayılmaz)', () => {
    expect(expectedCash(entries, [], '2026-11-21')).toBe(25000);
  });

  it('önceki gün sonu varsa: sayılan nakit + o günün nakit hareketleri', () => {
    const closes = [{ date: '2026-11-20', countedCash: 99000 }];
    expect(expectedCash(entries, closes, '2026-11-21')).toBe(99000 + 25000);
  });

  it('kapanış atlanırsa aradaki günlerin nakdi de eklenir', () => {
    // 20'si kapatıldı, 21 ve 22 kapatılmadı → 23 için 21+22+23 nakdi eklenir
    const closes = [{ date: '2026-11-20', countedCash: 99000 }];
    expect(expectedCash(entries, closes, '2026-11-23')).toBe(99000 + 25000 + 20000 + 7000);
  });

  it('seçilen günün kendi kapanışı başlangıç sayılmaz', () => {
    const closes = [
      { date: '2026-11-21', countedCash: 1 },
      { date: '2026-11-20', countedCash: 99000 },
    ];
    expect(expectedCash(entries, closes, '2026-11-21')).toBe(124000);
  });
});
