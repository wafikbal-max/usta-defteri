/**
 * Girişsiz takip sayfasının veri kaynağı: bulut yapılandırması varsa Supabase (anon RPC), yoksa demo (Dexie) repo.
 * Oturum açılmadan da Supabase'e gitmeli (bulutta üretilen bağlantı yeni tarayıcıda açılır).
 */
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { repo, repoyuAyarla } from '../src/data/repo';
import { takipRepo } from '../src/data/takipRepo';

function sahteIstemci(yanit: unknown) {
  const rpc = vi.fn(async (_fn: string, _arg: Record<string, unknown>) => ({ data: yanit, error: null }));
  return { istemci: { rpc } as never, rpc };
}

describe('takipRepo', () => {
  it('yapılandırma varsa takip görünümü Supabase takip_goruntule ile okunur (oturum gerekmez)', async () => {
    const { istemci, rpc } = sahteIstemci(null);
    const t = takipRepo(istemci);
    expect(await t.getPublicWorkOrderView('tok-1')).toBeNull();
    expect(rpc).toHaveBeenCalledWith('takip_goruntule', { p_token: 'tok-1' });
  });

  it('yapılandırma varsa link onayı Supabase takip_teklif_karari ile gider', async () => {
    const { istemci, rpc } = sahteIstemci({ id: 'onay-1' });
    const t = takipRepo(istemci);
    await t.decideQuoteViaLink('tok-1', 'teklif-1', 'onaylandi', { userAgent: 'UA' });
    expect(rpc).toHaveBeenCalledWith('takip_teklif_karari', {
      p_token: 'tok-1',
      p_teklif: 'teklif-1',
      p_karar: 'onaylandi',
      p_kullanici_bilgisi: 'UA',
    });
  });

  it('yapılandırma yoksa (demo) canlı `repo` bağı kullanılır', async () => {
    const eski = repo;
    const getPublicWorkOrderView = vi.fn(async () => null);
    const decideQuoteViaLink = vi.fn(async () => ({}) as never);
    repoyuAyarla({ ...eski, getPublicWorkOrderView, decideQuoteViaLink });
    try {
      const t = takipRepo(null);
      await t.getPublicWorkOrderView('tok-2');
      await t.decideQuoteViaLink('tok-2', 'q', 'reddedildi');
      expect(getPublicWorkOrderView).toHaveBeenCalledWith('tok-2');
      expect(decideQuoteViaLink).toHaveBeenCalledWith('tok-2', 'q', 'reddedildi', undefined);
    } finally {
      repoyuAyarla(eski);
    }
  });
});
