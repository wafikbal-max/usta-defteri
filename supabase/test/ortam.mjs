// Supabase benzeri test ortamı (PGlite). Canlı veritabanına dokunmaz.
// sema → guvenlik → islemler → uygulama → giris → izinler iki kez çalıştırılır (tekrar çalıştırılabilirlik testi).
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const kok = fileURLToPath(new URL('..', import.meta.url)); // supabase/
const oku = (f) => readFileSync(`${kok}/${f}`, 'utf8');
export const SQL_DOSYALARI = ['sema.sql', 'guvenlik.sql', 'islemler.sql', 'uygulama.sql', 'giris.sql', 'panel.sql', 'talep.sql', 'medya.sql', 'kayit.sql', 'aktarim.sql', 'bakim.sql', 'demo.sql', 'deneme.sql', 'izinler.sql'];

/**
 * Test veritabanını kurar. Varsayılan: altı dosya iki kez (tekrar çalıştırılabilirlik).
 * `dosyalar` / `tekrar` ile kurulumun bir ara anı denenir (ör. izinler.sql çalışmadan önce).
 */
export async function kur({ dosyalar = SQL_DOSYALARI, tekrar = 2 } = {}) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema extensions; create extension pgcrypto schema extensions;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb default '{}'::jsonb);
    -- Oturum taslakları (Supabase'de sessions.user_id uuid, refresh_tokens.user_id varchar)
    create table auth.sessions (id uuid primary key, user_id uuid not null);
    create table auth.refresh_tokens (id bigint generated always as identity primary key, user_id varchar(255), token text);
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
    grant usage on schema auth, extensions to anon, authenticated, service_role;
    grant execute on all functions in schema auth to anon, authenticated, service_role;
    grant execute on all functions in schema extensions to anon, authenticated, service_role;
    create publication supabase_realtime;
    -- Storage taslağı (yalnız testte; gerçek Supabase'de storage şeması hazır gelir, RLS açıktır)
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb);
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated, service_role;
    grant select, insert, delete on storage.objects to authenticated;
    grant execute on all functions in schema storage to authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated, service_role;
  `);
  await db.exec(`set search_path = public, extensions;`);
  for (let i = 0; i < tekrar; i++) for (const f of dosyalar) await db.exec(oku(f));
  await db.exec('reset role');

  let gecen = 0, kalan = 0;
  const q = async (sql, p) => (await db.query(sql, p)).rows;

  async function rolle(rol, claims, sql, params) {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims ? JSON.stringify(claims) : '']);
    await db.exec(`set role ${rol}`);
    try { return { rows: (await db.query(sql, params)).rows }; }
    catch (e) { return { hata: e.message }; }
    finally { await db.exec('reset role'); await db.query(`select set_config('request.jwt.claims', '', false)`); }
  }

  return {
    db,
    q,
    /** authenticated kullanıcı olarak çalıştır; id null ise giriş yapmamış authenticated */
    olarak: (id, sql, p) => rolle('authenticated', id ? { sub: id, role: 'authenticated' } : { role: 'authenticated' }, sql, p),
    anon: (sql, p) => rolle('anon', { role: 'anon' }, sql, p),
    servis: (sql, p) => rolle('service_role', { role: 'service_role' }, sql, p),
    kullaniciEkle: (id, email = null) => q(`insert into auth.users (id, email) values ($1, $2) on conflict do nothing`, [id, email]),
    sonuc(ad, ok, ek = '') { ok ? gecen++ : kalan++; console.log(`${ok ? 'OK  ' : 'HATA'} ${ad}${!ok && ek ? ' — ' + ek : ''}`); },
    bitir() { console.log(`${gecen} geçti, ${kalan} başarısız`); process.exit(kalan ? 1 : 0); },
  };
}

/** Bir sonucun hata ya da boş olduğunu kontrol eder (RLS bazen hata, bazen 0 satır döndürür) */
export const engellendi = (r) => !!r.hata || (r.rows?.length ?? 0) === 0;
