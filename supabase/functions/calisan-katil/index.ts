// Edge Function: calisan-katil — çalışan e-posta + 6 haneli davet kodu + şifre ile dükkâna katılır.
// JWT istemez (verify_jwt = false): çalışanın henüz hesabı olmayabilir. Panelden yüklerken "Enforce JWT" kapatılır.
// service_role anahtarı yalnız Supabase'in kendi ortam değişkeninden okunur; koda yazılmaz.
// E-posta, kod ve şifre ASLA loglanmaz.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { calisanKatil, type KatilBagimliliklari } from './mantik.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(durum: number, govde: unknown): Response {
  return new Response(JSON.stringify(govde), { status: durum, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** Yeni anahtar sistemi (JSON sözlük, 'default' anahtarı) önce; yoksa eski tek anahtar (2026 sonunda kapanıyor). */
function anahtarOku(yeni: string, eski: string): string | undefined {
  try {
    const sozluk = JSON.parse(Deno.env.get(yeni) ?? '{}') as Record<string, string>;
    if (sozluk.default) return sozluk.default;
  } catch { /* geçersiz JSON: eskiye düş */ }
  return Deno.env.get(eski);
}

const url = Deno.env.get('SUPABASE_URL');
const anahtar = anahtarOku('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const anonAnahtar = anahtarOku('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const admin = url && anahtar ? createClient(url, anahtar, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

function hataAt(e: { message?: string } | null): void {
  if (e) throw new Error(e.message ?? 'bilinmeyen_hata');
}

/** Yanlış şifre ve onaylanmamış e-posta "şifre yanlış"tır; diğer hatalar sunucu hatası */
function sifreReddi(e: { code?: string; message?: string }): boolean {
  if (e.code === 'invalid_credentials' || e.code === 'email_not_confirmed') return true;
  return /Invalid login credentials|Email not confirmed/i.test(e.message ?? '');
}

function bagimliliklar(db: NonNullable<typeof admin>): KatilBagimliliklari {
  return {
    async denemeKaydet(anahtarAdi) {
      const { data, error } = await db.rpc('davet_denemesi_kaydet', { p_telefon: anahtarAdi });
      hataAt(error);
      return Number(data);
    },
    async kodGecerliMi(eposta, kod) {
      const { data, error } = await db.rpc('calisan_davet_kontrol', { p_eposta: eposta, p_kod: kod });
      hataAt(error);
      return data === true;
    },
    async kullaniciBul(eposta) {
      const { data, error } = await db.rpc('hesap_kimligi_bul', { p_eposta: eposta });
      hataAt(error);
      return typeof data === 'string' ? { id: data } : null;
    },
    async sifreDogrula(eposta, sifre) {
      if (!anonAnahtar || !url) throw new Error('ortam_eksik');
      const deneme = createClient(url, anonAnahtar, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await deneme.auth.signInWithPassword({ email: eposta, password: sifre });
      if (error) {
        if (sifreReddi(error)) return false;
        throw new Error(error.message);
      }
      if (data.session) await deneme.auth.signOut({ scope: 'local' });
      return true;
    },
    async kullaniciAc(eposta, sifre) {
      const { data, error } = await db.auth.admin.createUser({ email: eposta, password: sifre, email_confirm: true });
      if (error && (error.code === 'email_exists' || /already (been )?registered/i.test(error.message))) throw new Error('hesap_zaten_var');
      hataAt(error);
      if (!data.user) throw new Error('hesap_acilamadi');
      return { id: data.user.id };
    },
    async davetiKullan(eposta, kod, kullaniciId) {
      const { data, error } = await db.rpc('calisan_davet_kullan', { p_eposta: eposta, p_kod: kod, p_kullanici: kullaniciId });
      hataAt(error);
      return String(data);
    },
  };
}

Deno.serve(async (istek: Request) => {
  if (istek.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (istek.method !== 'POST') return json(405, { hata: 'yontem_gecersiz' });
  if (!admin || !anonAnahtar) {
    console.error('calisan-katil: ortam değişkenleri eksik');
    return json(500, { hata: 'sunucu_hatasi' });
  }

  let govde: { eposta?: unknown; kod?: unknown; sifre?: unknown };
  try {
    govde = await istek.json();
  } catch {
    return json(400, { hata: 'istek_gecersiz' });
  }
  if (!govde || typeof govde !== 'object') return json(400, { hata: 'istek_gecersiz' });

  try {
    const sonuc = await calisanKatil(
      { eposta: String(govde.eposta ?? ''), kod: String(govde.kod ?? ''), sifre: String(govde.sifre ?? '') },
      bagimliliklar(admin),
    );
    return json(sonuc.durum, sonuc.govde);
  } catch (e) {
    // Yalnız hata türü loglanır: mesaj kişisel veri içerebilir
    console.error('calisan-katil: beklenmeyen hata', e instanceof Error ? e.name : typeof e);
    return json(500, { hata: 'sunucu_hatasi' });
  }
});
