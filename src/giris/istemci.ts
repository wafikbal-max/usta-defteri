/** Supabase istemcisi. Ortam değişkenleri yoksa `null`: uygulama demo (Dexie) olarak çalışır. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anahtar = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && anahtar ? createClient(url, anahtar, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
