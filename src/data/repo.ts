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

export const repo: Repo = createDexieRepo();

export * from './types';
