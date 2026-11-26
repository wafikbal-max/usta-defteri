// ortam.mjs için en küçük tip tanımı (Vitest testleri kullanır; pglite köke eklenmez).
export type SqlSonucu = { rows: Record<string, unknown>[]; hata?: undefined } | { hata: string; rows?: undefined };
export interface TestOrtami {
  q(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
  olarak(kullaniciId: string | null, sql: string, params?: unknown[]): Promise<SqlSonucu>;
  anon(sql: string, params?: unknown[]): Promise<SqlSonucu>;
  servis(sql: string, params?: unknown[]): Promise<SqlSonucu>;
  kullaniciEkle(id: string, email?: string | null): Promise<unknown>;
}
export const SQL_DOSYALARI: string[];
export function kur(secenek?: { dosyalar?: string[]; tekrar?: number }): Promise<TestOrtami>;
export const engellendi: (r: SqlSonucu) => boolean;
