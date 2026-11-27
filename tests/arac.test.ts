import { describe, expect, it } from 'vitest';
import { bitisDurumu, kmGecmisi } from '../src/domain/arac';
import type { WorkOrderSummary } from '../src/data/types';

const ozet = (no: string, createdAt: string, km?: number) =>
  ({ workOrder: { no, createdAt, km } } as unknown as WorkOrderSummary);

describe('kmGecmisi', () => {
  it('km olmayan iş emrini atlar, eskiden yeniye sıralar', () => {
    const r = kmGecmisi([
      ozet('2026-0003', '2026-11-20T10:00:00Z', 152000),
      ozet('2026-0002', '2026-06-01T10:00:00Z'),
      ozet('2026-0001', '2026-01-10T10:00:00Z', 140000),
    ]);
    expect(r).toEqual([
      { date: '2026-01-10T10:00:00Z', km: 140000, workOrderNo: '2026-0001' },
      { date: '2026-11-20T10:00:00Z', km: 152000, workOrderNo: '2026-0003' },
    ]);
  });
});

describe('bitisDurumu', () => {
  it('30 gün içinde yaklaştı, geçmişte geçti, yoksa yok, uzaksa tamam', () => {
    expect(bitisDurumu('2026-12-10', '2026-11-27')).toBe('yaklasti');
    expect(bitisDurumu('2026-11-26', '2026-11-27')).toBe('gecti');
    expect(bitisDurumu(undefined, '2026-11-27')).toBe('yok');
    expect(bitisDurumu('2027-06-01', '2026-11-27')).toBe('tamam');
    expect(bitisDurumu('2026-11-27', '2026-11-27')).toBe('yaklasti');
  });
});
