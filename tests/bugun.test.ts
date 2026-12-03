import { describe, expect, it } from 'vitest';
import type { WorkOrderSummary } from '../src/data/types';
import type { WorkOrderStatus } from '../src/domain/types';
import { bugunOzeti } from '../src/domain/bugun';

const SIMDI = new Date('2026-11-27T12:00:00Z');
const gunOnce = (n: number) => new Date(SIMDI.getTime() - n * 86_400_000).toISOString();

function is(id: string, status: WorkOrderStatus, acilis = gunOnce(0), readyAt: string | null = null): WorkOrderSummary {
  return { workOrder: { id, status, createdAt: acilis, readyAt } } as unknown as WorkOrderSummary;
}

describe('bugunOzeti', () => {
  it('dört durum birer gruba ayrılır', () => {
    const o = bugunOzeti([is('a', 'kabul'), is('b', 'serviste'), is('c', 'onay_bekliyor'), is('d', 'hazir', gunOnce(0), gunOnce(0))], SIMDI);
    expect([o.kabul.length, o.serviste.length, o.onayBekleyen.length, o.hazir.length]).toEqual([1, 1, 1, 1]);
  });

  it('hazırda readyAt eski olan önde', () => {
    const o = bugunOzeti([is('yeni', 'hazir', gunOnce(1), gunOnce(0)), is('eski', 'hazir', gunOnce(1), gunOnce(1))], SIMDI);
    expect(o.hazir.map((x) => x.workOrder.id)).toEqual(['eski', 'yeni']);
  });

  it('3 günden uzun süredir açık olanlar, en eski önde', () => {
    const o = bugunOzeti([is('bir', 'serviste', gunOnce(1)), is('dort', 'kabul', gunOnce(4)), is('bes', 'hazir', gunOnce(5), gunOnce(1))], SIMDI);
    expect(o.uzunSuredir.map((x) => x.workOrder.id)).toEqual(['bes', 'dort']);
  });

  it('teslim edilenler sayılmaz; boş girdi boş döner', () => {
    const o = bugunOzeti([is('t', 'teslim', gunOnce(10))], SIMDI);
    const listeler = (x: ReturnType<typeof bugunOzeti>) => [x.onayBekleyen, x.hazir, x.serviste, x.kabul, x.uzunSuredir, x.bugununRandevulari];
    expect(listeler(o).every((g) => g.length === 0)).toBe(true);
    expect(listeler(bugunOzeti([], SIMDI)).every((g) => g.length === 0)).toBe(true);
  });

  it('ek yokken talep/randevu alanları boş (demo)', () => {
    const o = bugunOzeti([], SIMDI);
    expect([o.yeniTalepler, o.okunmamisTalepler, o.bekleyenRandevuIstekleri, o.bugununRandevulari]).toEqual([0, 0, 0, []]);
  });

  it('bugünün randevuları yalnız bugünü içerir, sabah önce', () => {
    const r = (id: string, gun: string, aralik: 'sabah' | 'ogle') => ({ id, gun, aralik, plaka: '42TST042', musteriAdi: 'Deneme' });
    const o = bugunOzeti([], SIMDI, {
      talep: { yeni: 2, okunmamis: 1 },
      randevu: { bekleyenIstek: 3, liste: [r('o', '2026-11-27', 'ogle'), r('y', '2026-11-28', 'sabah'), r('s', '2026-11-27', 'sabah')] },
    });
    expect(o.bugununRandevulari.map((x) => x.id)).toEqual(['s', 'o']);
    expect([o.yeniTalepler, o.okunmamisTalepler, o.bekleyenRandevuIstekleri]).toEqual([2, 1, 3]);
  });
});
