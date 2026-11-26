/**
 * Girişsiz takip sayfasının (/takip/:token) veri kaynağı.
 * Bulut yapılandırması varsa oturumdan bağımsız Supabase RPC'leri (anon: takip_goruntule, takip_teklif_karari);
 * böylece bulutta üretilen bağlantı, giriş yapılmamış yeni bir tarayıcıda da açılır ve onay buluta gider.
 * Yapılandırma yoksa (demo) cihazdaki repo kullanılır.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { repo } from './repo';
import { supabaseRpc } from './supabase/rpc';
import { createSupabaseRepo } from './supabase/supabaseRepo';
import type { Repo } from './types';

export type TakipRepo = Pick<Repo, 'getPublicWorkOrderView' | 'decideQuoteViaLink'>;

export function takipRepo(istemci: SupabaseClient | null): TakipRepo {
  if (istemci) {
    // Dükkân kimliği gerekmez: yalnız token'la çalışan iki fonksiyon kullanılır
    const bulut = createSupabaseRepo(supabaseRpc(istemci), '');
    return { getPublicWorkOrderView: bulut.getPublicWorkOrderView, decideQuoteViaLink: bulut.decideQuoteViaLink };
  }
  // Demo: canlı `repo` bağı her çağrıda okunur
  return {
    getPublicWorkOrderView: (token) => repo.getPublicWorkOrderView(token),
    decideQuoteViaLink: (token, quoteId, decision, meta) => repo.decideQuoteViaLink(token, quoteId, decision, meta),
  };
}
