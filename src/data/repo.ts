/**
 * Uygulamanın kullandığı tek repo örneği.
 *
 * Supabase'e geçiş günü:
 *   import { createSupabaseRepo } from './supabase/supabaseRepo';
 *   export const repo: Repo = createSupabaseRepo(...);
 * Bileşenler değişmez, çünkü hepsi buradan "repo"yu alır.
 */
import { createDexieRepo } from './dexie/dexieRepo';
import type { Repo } from './types';

/**
 * Canlı bağ: Supabase girişi tamamlanınca `repoyuAyarla` ile değiştirilir.
 * Bileşenler `repo`yu doğrudan içe aktardığı için yeni değeri görür; ekranlar yalnız giriş bitince çizilir.
 * Ortam değişkeni yoksa (demo) Dexie kalır.
 */
export let repo: Repo = createDexieRepo();

export function repoyuAyarla(r: Repo): void {
  repo = r;
}

export * from './types';
