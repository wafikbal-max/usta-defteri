import { describe, expect, it } from 'vitest';
import { lineVat, totals } from '../src/domain/money';
import { canChangeStatus, formatWorkOrderNo } from '../src/domain/workOrder';

describe('totals', () => {
  it('net, KDV ve genel toplamı hesaplar', () => {
    const t = totals([
      { qty: 2, unitPrice: 75000, vatRate: 20 }, // 1.500 ₺ + 300 ₺
      { qty: 1, unitPrice: 100000, vatRate: 20 }, // 1.000 ₺ + 200 ₺
    ]);
    expect(t).toEqual({ net: 250000, vat: 50000, gross: 300000 });
  });
  it('küsuratlı adet ve farklı KDV oranlarında kuruşa yuvarlar', () => {
    // 4,5 lt × 333,33 ₺ = 1499,985 ₺ → 149999 kuruş
    const item = { qty: 4.5, unitPrice: 33333, vatRate: 20 };
    expect(totals([item]).net).toBe(149999);
    expect(lineVat(item)).toBe(30000); // 29999,8 → 30000
    expect(totals([{ qty: 1, unitPrice: 1000, vatRate: 10 }]).gross).toBe(1100);
  });
  it('boş listede sıfır döner', () => {
    expect(totals([])).toEqual({ net: 0, vat: 0, gross: 0 });
  });
});

describe('canChangeStatus', () => {
  it('teslim edilmiş iş emri değişmez', () => {
    expect(canChangeStatus('teslim', 'hazir')).toBe(false);
  });
  it('onay bekliyor durumuna elle geçilmez', () => {
    expect(canChangeStatus('serviste', 'onay_bekliyor')).toBe(false);
  });
  it('ileri ve geri geçiş serbest', () => {
    expect(canChangeStatus('kabul', 'serviste')).toBe(true);
    expect(canChangeStatus('hazir', 'serviste')).toBe(true);
    expect(canChangeStatus('hazir', 'teslim')).toBe(true);
  });
});

describe('formatWorkOrderNo', () => {
  it('yıl ve 4 haneli sıra', () => {
    expect(formatWorkOrderNo(2026, 1)).toBe('2026-0001');
    expect(formatWorkOrderNo(2026, 12345)).toBe('2026-12345');
  });
});
