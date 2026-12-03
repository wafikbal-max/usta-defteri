import { describe, expect, it } from 'vitest';
import { haftaAraligi, medyaAlaniOzeti, randevuEylemleri, randevulariGrupla } from '../src/domain/talep';

const r = (gun: string, aralik: 'sabah' | 'ogle', id: string) => ({ id, randevu: { gun, aralik } });

describe('randevu kuralları', () => {
  it('haftaAraligi Pazartesi–Pazar verir', () => {
    expect(haftaAraligi('2026-12-03')).toEqual({ baslangic: '2026-11-30', bitis: '2026-12-06' });
    expect(haftaAraligi('2026-11-30')).toEqual({ baslangic: '2026-11-30', bitis: '2026-12-06' });
    expect(haftaAraligi('2026-12-06')).toEqual({ baslangic: '2026-11-30', bitis: '2026-12-06' });
  });

  it('randevulariGrupla günleri artan, sabahı öğleden ayrı verir', () => {
    const g = randevulariGrupla([r('2026-12-04', 'ogle', 'a'), r('2026-12-03', 'ogle', 'b'), r('2026-12-03', 'sabah', 'c')]);
    expect(g.map((x) => x.gun)).toEqual(['2026-12-03', '2026-12-04']);
    expect(g[0].sabah.map((x) => x.id)).toEqual(['c']);
    expect(g[0].ogle.map((x) => x.id)).toEqual(['b']);
    expect(g[1].sabah).toEqual([]);
  });

  it('randevuEylemleri duruma ve güne göre', () => {
    expect(randevuEylemleri('istendi', false)).toEqual({ onayla: true, oner: true, geldi: false, gelmedi: false, iptal: true });
    expect(randevuEylemleri('onaylandi', false).gelmedi).toBe(false);
    expect(randevuEylemleri('onaylandi', true)).toEqual({ onayla: false, oner: true, geldi: true, gelmedi: true, iptal: true });
    expect(randevuEylemleri('baska_zaman_onerildi', false)).toEqual({ onayla: false, oner: false, geldi: false, gelmedi: false, iptal: true });
    expect(Object.values(randevuEylemleri('geldi', true)).some(Boolean)).toBe(false);
    expect(Object.values(randevuEylemleri('iptal', true)).some(Boolean)).toBe(false);
  });

  it('medyaAlaniOzeti %80 üstünde uyarır', () => {
    const MB = 1024 * 1024;
    expect(medyaAlaniOzeti(0)).toEqual({ mb: 0, yuzde: 0, uyari: false });
    expect(medyaAlaniOzeti(1.2 * MB)).toEqual({ mb: 2, yuzde: 0, uyari: false });
    expect(medyaAlaniOzeti(819 * MB).uyari).toBe(false);
    expect(medyaAlaniOzeti(820 * MB).uyari).toBe(true);
  });
});
