/**
 * Supabase repo testleri (PGlite üzerinde). Sözleşmeler sonraki görevlerde buraya eklenir.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, yeniDukkanRepo, type Ortam } from './destek/pgliteRepo';

let ortam: Ortam;
beforeAll(async () => {
  ortam = await ortamKur();
}, 60_000);

describe('test ortamı', () => {
  it('yeni dükkân sahibi kendi dükkânının üyesi, başka dükkânın değil', async () => {
    const a = await yeniDukkanRepo(ortam);
    const b = await yeniDukkanRepo(ortam);
    expect(await a.rpc.cagir<boolean>('dukkan_uyesi_mi', { p_dukkan: a.dukkanId })).toBe(true);
    expect(await a.rpc.cagir<boolean>('dukkan_uyesi_mi', { p_dukkan: b.dukkanId })).toBe(false);
  });

  it('çalışan seçenekleri üyeliğe yazılır', async () => {
    const c = await yeniDukkanRepo(ortam, { rol: 'calisan', kasaGorur: false });
    const [u] = await ortam.q(`select rol, kasa_gorur from dukkan_uyeleri where kullanici_id = $1`, [c.kullaniciId]);
    expect(u).toEqual({ rol: 'calisan', kasa_gorur: false });
  });
});
