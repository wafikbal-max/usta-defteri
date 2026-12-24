// Edge Function: dukkan-ac — "14 gün ücretsiz deneyin" formu: hesap + dükkân açar.
// JWT istemez (verify_jwt = false): ziyaretçinin hesabı yok. Panelden yüklerken "Enforce JWT" kapatılır.
// Supabase'de herkese açık kayıt kapalı kalır; hesap yönetici API'siyle açılır.
// service_role anahtarı yalnız Supabase'in kendi ortam değişkeninden okunur; koda yazılmaz.
// Ad, telefon, e-posta, şifre ve IP ASLA loglanmaz.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { dukkanAc } from './mantik.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(durum: number, govde: unknown): Response {
  return new Response(JSON.stringify(govde), { status: durum, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** Yeni anahtar sistemi (JSON sözlük, 'default' anahtarı) önce; yoksa eski tek anahtar. */
function anahtarOku(yeni: string, eski: string): string | undefined {
  try {
    const sozluk = JSON.parse(Deno.env.get(yeni) ?? '{}') as Record<string, string>;
    if (sozluk.default) return sozluk.default;
  } catch { /* geçersiz JSON: eskiye düş */ }
  return Deno.env.get(eski);
}

const url = Deno.env.get('SUPABASE_URL');
const anahtar = anahtarOku('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const admin = url && anahtar ? createClient(url, anahtar, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

/** IP'nin gizli anahtarlı özeti: anahtar olmadan IP'ler tek tek denenerek geri bulunamaz */
async function ipOzeti(istek: Request, gizli: string): Promise<string> {
  const ip = istek.headers.get('cf-connecting-ip') ?? istek.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
  const kod = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', kod.encode(gizli), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const imza = await crypto.subtle.sign('HMAC', k, kod.encode(`deneme:${ip}`));
  return Array.from(new Uint8Array(imza), (x) => x.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (istek: Request) => {
  if (istek.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (istek.method !== 'POST') return json(405, { hata: 'yontem_gecersiz' });
  if (!admin || !anahtar) {
    console.error('dukkan-ac: ortam değişkenleri eksik');
    return json(500, { hata: 'sunucu_hatasi' });
  }

  let govde: unknown;
  try {
    govde = await istek.json();
  } catch {
    return json(400, { hata: 'gecersiz_bilgi' });
  }

  try {
    const sonuc = await dukkanAc(govde, {
      async istekSay() {
        const { data, error } = await admin.rpc('deneme_istek_say', { p_ip_ozeti: await ipOzeti(istek, anahtar) });
        if (error || typeof data !== 'boolean') throw new Error('sayac_hatasi');
        return data;
      },
      async hesapAc(eposta, sifre) {
        const { data, error } = await admin.auth.admin.createUser({ email: eposta, password: sifre, email_confirm: true });
        if (error && (error.code === 'email_exists' || /already (been )?registered/i.test(error.message))) throw new Error('hesap_zaten_var');
        if (error || !data.user) throw new Error('hesap_acilamadi');
        return data.user.id;
      },
      async dukkanYaz(kullaniciId, k) {
        const { error } = await admin.rpc('deneme_dukkani_ac', {
          p_kullanici: kullaniciId,
          p_veri: { dukkanAdi: k.dukkanAdi, adSoyad: k.adSoyad, telefon: k.telefon, il: k.il },
        });
        if (error) throw new Error(error.message);
      },
      async hesapSil(kullaniciId) {
        const { error } = await admin.auth.admin.deleteUser(kullaniciId);
        if (error) console.error('dukkan-ac: yarım hesap silinemedi', kullaniciId);
      },
    });
    return json(sonuc.durum, sonuc.govde);
  } catch (e) {
    console.error('dukkan-ac: beklenmeyen hata', e instanceof Error ? e.name : typeof e);
    return json(500, { hata: 'sunucu_hatasi' });
  }
});
