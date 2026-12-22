/**
 * Uygulamanın kullandığı tek repo örneği.
 *
 * Supabase'e geçiş günü:
 *   import { createSupabaseRepo } from './supabase/supabaseRepo';
 *   export const repo: Repo = createSupabaseRepo(...);
 * Bileşenler değişmez, çünkü hepsi buradan "repo"yu alır.
 */
import { createDexieRepo } from './dexie/dexieRepo';
import type { DemoTalepRepo } from './demoTalep';
import type { HesapRepo } from './hesap';
import type { TalepRepo } from './talep';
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

/** Çalışanlar ve davetler: yalnız bulutta (usta girişinde ayarlanır). Demo ve çıkışta null. */
export let hesapRepo: HesapRepo | null = null;

export function hesapRepoyuAyarla(r: HesapRepo | null): void {
  hesapRepo = r;
}

/** Talepler ve randevular: yalnız bulutta (usta girişinde ayarlanır). Demo ve çıkışta null. */
export let talepRepo: TalepRepo | null = null;

export function talepRepoyuAyarla(r: TalepRepo | null): void {
  talepRepo = r;
}

/** Demo talepleri: yalnız bulutta ve platform yöneticisine. Demo ve çıkışta null. */
export let demoTalepRepo: DemoTalepRepo | null = null;

export function demoTalepRepoyuAyarla(r: DemoTalepRepo | null): void {
  demoTalepRepo = r;
}

export * from './types';
export type { AktarimGirdisi, AktarimSonucu, Calisan, CalisanDaveti, HesapRepo, UretilenDavet } from './hesap';
export { AKTARIM_PARCASI } from './hesap';
export type * from './talep';
