// Edge Function: davet-kullan — müşteri telefon + 6 haneli davet kodu + yeni şifre ile hesabını açar ya da kurtarır.
// JWT istemez (verify_jwt = false): müşterinin henüz hesabı yok. Panelden yüklerken "Enforce JWT" kapatılır.
// service_role anahtarı yalnız Supabase'in kendi ortam değişkeninden okunur; koda yazılmaz.
// Telefon, kod ve şifre ASLA loglanmaz.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { davetKullan, sifreDenemesiReddedildiMi, type DavetBagimliliklari } from './mantik.ts';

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
// Mevcut şifreyi doğrulamak için (yalnız publishable anahtar; Supabase'in kendi ortam değişkeni)
const anonAnahtar = anahtarOku('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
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
    async davetBilgisi(tel, kod) {
      const { data, error } = await db.rpc('davet_kontrol', { p_telefon: tel, p_kod: kod });
      hataAt(error);
      const d = data as { gecerli?: boolean; musteriId?: string; dukkanId?: string; hesapId?: string | null } | null;
      if (!d?.gecerli || !d.musteriId || !d.dukkanId) return null;
      return { musteriId: d.musteriId, dukkanId: d.dukkanId, hesapId: d.hesapId ?? null };
    },
    async davetiKurtarmaIcinKullan(tel, kod, kullaniciId) {
      const { data, error } = await db.rpc('davet_kullan_kurtarma', { p_telefon: tel, p_kod: kod, p_kullanici: kullaniciId });
      hataAt(error);
      return String(data);
    },
    async sifreDogrula(eposta, sifre) {
      if (!anonAnahtar || !url) throw new Error('ortam_eksik');
      // Ayrı, kalıcı olmayan anon istemciyle dener; açılan oturum hemen yalnız kendisi kapatılır
      const deneme = createClient(url, anonAnahtar, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await deneme.auth.signInWithPassword({ email: eposta, password: sifre });
      if (error) {
        // Onaylanmamış e-posta (herkese açık kayıtla işgal edilmiş adres) da "şifre yanlış": 500 değil
        if (sifreDenemesiReddedildiMi(error)) return false;
        throw new Error(error.message);
      }
      if (data.session) await deneme.auth.signOut({ scope: 'local' });
      return true;
    },
    async kullaniciBul(eposta) {
      const { data, error } = await db.rpc('hesap_kimligi_bul', { p_eposta: eposta });
      hataAt(error);
      return typeof data === 'string' ? { id: data } : null;
    },
    async kullaniciAc(eposta, sifre) {
      const { data, error } = await db.auth.admin.createUser({ email: eposta, password: sifre, email_confirm: true });
      // Eşzamanlı başka istek aynı hesabı az önce açtıysa
      if (error && (error.code === 'email_exists' || /already (been )?registered/i.test(error.message))) throw new Error('hesap_zaten_var');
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
  if (!admin || !anonAnahtar) {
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
