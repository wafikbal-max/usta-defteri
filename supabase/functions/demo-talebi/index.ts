// Edge Function: demo-talebi — tanıtım sayfasındaki "Demo isteyin" formu.
// JWT istemez (verify_jwt = false): ziyaretçinin hesabı yok. Panelden yüklerken "Enforce JWT" kapatılır.
// service_role anahtarı yalnız Supabase'in kendi ortam değişkeninden okunur; koda yazılmaz.
// İsteğe bağlı gizli ayarlar: RESEND_API_KEY ve DEMO_BILDIRIM_EPOSTA (ikisi de varsa yeni talep e-postayla haber verilir).
// Ad, telefon, not ve IP ASLA loglanmaz.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { demoEpostasi, demoTalebiAl, type DemoBagimliliklari } from './mantik.ts';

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
  const imza = await crypto.subtle.sign('HMAC', k, kod.encode(`demo:${ip}`));
  return Array.from(new Uint8Array(imza), (x) => x.toString(16).padStart(2, '0')).join('');
}

const haberVer: DemoBagimliliklari['haberVer'] = async (talep) => {
  const resend = Deno.env.get('RESEND_API_KEY');
  const hedef = Deno.env.get('DEMO_BILDIRIM_EPOSTA');
  if (!resend || !hedef) return;
  try {
    const yanit = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resend}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ from: 'wafmobil <onboarding@resend.dev>', to: hedef, ...demoEpostasi(talep) }),
    });
    if (!yanit.ok) console.error('demo-talebi: e-posta gönderilemedi', yanit.status);
  } catch (e) {
    console.error('demo-talebi: e-posta gönderilemedi', e instanceof Error ? e.name : typeof e);
  }
};

Deno.serve(async (istek: Request) => {
  if (istek.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (istek.method !== 'POST') return json(405, { hata: 'yontem_gecersiz' });
  if (!admin || !anahtar) {
    console.error('demo-talebi: ortam değişkenleri eksik');
    return json(500, { hata: 'sunucu_hatasi' });
  }

  let govde: unknown;
  try {
    govde = await istek.json();
  } catch {
    return json(400, { hata: 'gecersiz_bilgi' });
  }

  try {
    const sonuc = await demoTalebiAl(govde, {
      async kaydet(talep) {
        const { data, error } = await admin.rpc('demo_talebi_kaydet', { p_ip_ozeti: await ipOzeti(istek, anahtar), p_veri: talep });
        if (error || typeof data !== 'boolean') throw new Error('kayit_hatasi');
        return data;
      },
      haberVer,
    });
    return json(sonuc.durum, sonuc.govde);
  } catch (e) {
    console.error('demo-talebi: beklenmeyen hata', e instanceof Error ? e.name : typeof e);
    return json(500, { hata: 'sunucu_hatasi' });
  }
});
