// Edge Function: davet-kullan — müşteri telefon + 6 haneli davet kodu + yeni şifre ile hesabını açar ya da kurtarır.
// JWT istemez (verify_jwt = false): müşterinin henüz hesabı yok. Panelden yüklerken "Enforce JWT" kapatılır.
// service_role anahtarı yalnız Supabase'in kendi ortam değişkeninden okunur; koda yazılmaz.
// Telefon, kod ve şifre ASLA loglanmaz.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { davetKullan, type DavetBagimliliklari } from './mantik.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(durum: number, govde: unknown): Response {
  return new Response(JSON.stringify(govde), { status: durum, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

const url = Deno.env.get('SUPABASE_URL');
const anahtar = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const admin = url && anahtar ? createClient(url, anahtar, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

/** supabase-js hatasını içeriksiz bir Error'a çevirir (SQL hata anahtarı mesajda kalır: davet_gecersiz vb.) */
function hataAt(e: { message?: string } | null): void {
  if (e) throw new Error(e.message ?? 'bilinmeyen_hata');
}

function bagimliliklar(db: NonNullable<typeof admin>): DavetBagimliliklari {
  return {
    async denemeKaydet(tel) {
      const { data, error } = await db.rpc('davet_denemesi_kaydet', { p_telefon: tel });
      hataAt(error);
      return Number(data);
    },
    async kodGecerliMi(tel, kod) {
      const { data, error } = await db.rpc('davet_kontrol', { p_telefon: tel, p_kod: kod });
      hataAt(error);
      return data === true;
    },
    async kullaniciBul(eposta) {
      const { data, error } = await db.rpc('hesap_kimligi_bul', { p_eposta: eposta });
      hataAt(error);
      return typeof data === 'string' ? { id: data } : null;
    },
    async kullaniciAc(eposta, sifre) {
      const { data, error } = await db.auth.admin.createUser({ email: eposta, password: sifre, email_confirm: true });
      hataAt(error);
      if (!data.user) throw new Error('hesap_acilamadi');
      return { id: data.user.id };
    },
    async sifreYenile(id, sifre) {
      const { error } = await db.auth.admin.updateUserById(id, { password: sifre });
      hataAt(error);
    },
    async oturumlariKapat(id) {
      const { error } = await db.rpc('hesap_oturumlarini_kapat', { p_kullanici: id });
      hataAt(error);
    },
    async davetiKullan(tel, kod, kullaniciId) {
      const { data, error } = await db.rpc('davet_kullan', { p_telefon: tel, p_kod: kod, p_kullanici: kullaniciId });
      hataAt(error);
      return String(data);
    },
  };
}

Deno.serve(async (istek: Request) => {
  if (istek.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (istek.method !== 'POST') return json(405, { hata: 'yontem_gecersiz' });
  if (!admin) {
    console.error('davet-kullan: ortam değişkenleri eksik');
    return json(500, { hata: 'sunucu_hatasi' });
  }

  let govde: { telefon?: unknown; kod?: unknown; sifre?: unknown };
  try {
    govde = await istek.json();
  } catch {
    return json(400, { hata: 'istek_gecersiz' });
  }
  if (!govde || typeof govde !== 'object') return json(400, { hata: 'istek_gecersiz' });

  try {
    const sonuc = await davetKullan(
      { telefon: String(govde.telefon ?? ''), kod: String(govde.kod ?? ''), sifre: String(govde.sifre ?? '') },
      bagimliliklar(admin),
    );
    return json(sonuc.durum, sonuc.govde);
  } catch (e) {
    // Yalnız hata türü loglanır: mesaj kişisel veri içerebilir
    console.error('davet-kullan: beklenmeyen hata', e instanceof Error ? e.name : typeof e);
    return json(500, { hata: 'sunucu_hatasi' });
  }
});
