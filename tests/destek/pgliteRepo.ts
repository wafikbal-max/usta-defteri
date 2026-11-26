/**
 * PGlite test ortamı: gerçek SQL dosyaları + Supabase benzeri roller.
 * `pgliteRpc` bir kullanıcı olarak RPC çağırır (RLS ve yetki kontrolleri gerçekten çalışır).
 */
import { randomUUID } from 'node:crypto';
import { kur, type TestOrtami } from '../../supabase/test/ortam.mjs';
import { sqlHatasiniCevir, type RpcIstemcisi } from '../../src/data/supabase/rpc';
import { createSupabaseRepo } from '../../src/data/supabase/supabaseRepo';
import type { Repo } from '../../src/data/types';

export type Ortam = TestOrtami;

/** Dosya başına bir kez çağır (SQL dosyalarını kurmak yavaştır). */
export function ortamKur(): Promise<Ortam> {
  return kur();
}

export function pgliteRpc(o: Ortam, kullaniciId: string): RpcIstemcisi {
  return {
    async cagir<T>(fonksiyon: string, argumanlar: Record<string, unknown> = {}): Promise<T> {
      const anahtarlar = Object.keys(argumanlar);
      const liste = anahtarlar.map((a, i) => `"${a}" => $${i + 1}`).join(', ');
      const degerler = anahtarlar.map((a) => {
        const d = argumanlar[a];
        // Dizi Postgres dizisi olarak (uuid[]), nesne JSON olarak gider (supabase-js / PostgREST gibi)
        return d !== null && typeof d === 'object' && !Array.isArray(d) ? JSON.stringify(d) : d;
      });
      const s = await o.olarak(kullaniciId, `select "${fonksiyon}"(${liste}) as sonuc`, degerler);
      if (s.hata !== undefined) throw sqlHatasiniCevir(s.hata);
      return s.rows[0]?.sonuc as T;
    },
  };
}

let sayac = 0;
const kodUret = (n: number) => `T${String(n).padStart(5, '0')}`; // 6 karakter, [A-Z0-9]

/** Her çağrıda yeni auth kullanıcısı + dükkân + üyelik + o kullanıcı adına çalışan repo. */
export async function yeniDukkanRepo(
  o: Ortam,
  secenek: { kasaGorur?: boolean; rol?: 'sahip' | 'calisan' } = {},
): Promise<{ rpc: RpcIstemcisi; repo: Repo; dukkanId: string; kullaniciId: string }> {
  const kullaniciId = randomUUID();
  const dukkanId = randomUUID();
  const n = ++sayac;
  await o.kullaniciEkle(kullaniciId, `test${n}@test.test`);
  await o.q(`insert into dukkanlar (id, ad, kod) values ($1, $2, $3)`, [dukkanId, `Test Dükkân ${n}`, kodUret(n)]);
  await o.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur) values ($1, $2, $3, $4)`, [
    dukkanId,
    kullaniciId,
    secenek.rol ?? 'sahip',
    secenek.kasaGorur ?? true,
  ]);
  const rpc = pgliteRpc(o, kullaniciId);
  return { rpc, repo: createSupabaseRepo(rpc, dukkanId), dukkanId, kullaniciId };
}
