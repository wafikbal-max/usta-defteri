/** Oturum durumu: kim giriş yaptı, usta mı müşteri mi, hangi dükkân. Supabase yoksa demo. */
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { repoyuAyarla } from '../data/repo';
import { createSupabaseRepo } from '../data/supabase/supabaseRepo';
import { supabaseCanlilik } from '../data/supabase/canlilik';
import { supabaseRpc } from '../data/supabase/rpc';
import { supabase } from './istemci';

export type Uyelik = { dukkanId: string; dukkanAdi: string; rol: 'sahip' | 'calisan'; kasaGorur: boolean };
export type MusteriKaydi = {
  musteriId: string;
  dukkanId: string;
  dukkanAdi: string;
  kayitDurumu: 'aktif' | 'onay_bekliyor';
};

export type OturumDurumu =
  | { tur: 'yukleniyor' }
  | { tur: 'demo' }
  | { tur: 'girissiz'; uyari?: string }
  | { tur: 'dukkan_sec'; uyelikler: Uyelik[] }
  | { tur: 'usta'; uyelik: Uyelik }
  | { tur: 'musteri'; kayitlar: MusteriKaydi[] };

export const DUKKAN_ANAHTARI = 'usta-defteri:dukkan';
const BAGLI_DEGIL = 'Bu hesap bir dükkâna bağlı değil.';

export function oturumDurumunuBelirle(
  uyelikler: Uyelik[],
  kayitlar: MusteriKaydi[],
  seciliDukkan: string | null,
): OturumDurumu {
  if (uyelikler.length === 1) return { tur: 'usta', uyelik: uyelikler[0] };
  if (uyelikler.length > 1) {
    const secili = uyelikler.find((u) => u.dukkanId === seciliDukkan);
    return secili ? { tur: 'usta', uyelik: secili } : { tur: 'dukkan_sec', uyelikler };
  }
  if (kayitlar.length > 0) return { tur: 'musteri', kayitlar };
  return { tur: 'girissiz', uyari: BAGLI_DEGIL };
}

/** Supabase giriş hatası → Türkçe metin */
export function girisHatasiniCevir(mesaj: string): string {
  if (/Invalid login credentials/i.test(mesaj)) return 'E-posta ya da şifre yanlış.';
  if (/Failed to fetch|NetworkError|Load failed|fetch/i.test(mesaj)) return 'Bağlantı yok.';
  return 'Giriş yapılamadı. Tekrar deneyin.';
}

function seciliDukkanOku(): string | null {
  try {
    return localStorage.getItem(DUKKAN_ANAHTARI);
  } catch {
    return null;
  }
}
function seciliDukkanYaz(id: string | null) {
  try {
    if (id) localStorage.setItem(DUKKAN_ANAHTARI, id);
    else localStorage.removeItem(DUKKAN_ANAHTARI);
  } catch {
    /* depolama kapalı: seçim hatırlanmaz */
  }
}

export type OturumBaglami = OturumDurumu & { cikis(): Promise<void>; dukkanSec(id: string): void };

const demoBaglam: OturumBaglami = { tur: 'demo', cikis: async () => {}, dukkanSec: () => {} };
const Baglam = createContext<OturumBaglami>(demoBaglam);

export function useOturum(): OturumBaglami {
  return useContext(Baglam);
}

/** Usta olarak girilince uygulamanın repo'sunu bu dükkâna bağlar (ekranlar bundan sonra çizilir). */
function ustaRepoyuKur(uyelik: Uyelik) {
  if (!supabase) return;
  repoyuAyarla(createSupabaseRepo(supabaseRpc(supabase), uyelik.dukkanId, supabaseCanlilik(supabase, uyelik.dukkanId)));
}

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const [durum, setDurum] = useState<OturumDurumu>(supabase ? { tur: 'yukleniyor' } : { tur: 'demo' });
  const veri = useRef<{ uyelikler: Uyelik[]; kayitlar: MusteriKaydi[] }>({ uyelikler: [], kayitlar: [] });
  const kullanici = useRef<string | null>(null);

  const uygula = useCallback((yeni: OturumDurumu) => {
    if (yeni.tur === 'usta') ustaRepoyuKur(yeni.uyelik);
    setDurum(yeni);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const istemci = supabase;
    let iptal = false;

    const yukle = async (kullaniciId: string) => {
      kullanici.current = kullaniciId;
      try {
        const rpc = supabaseRpc(istemci);
        const [uyelikler, kayitlar] = await Promise.all([
          rpc.cagir<Uyelik[]>('uyeliklerim'),
          rpc.cagir<MusteriKaydi[]>('musteri_kayitlarim'),
        ]);
        if (iptal || kullanici.current !== kullaniciId) return;
        veri.current = { uyelikler, kayitlar };
        uygula(oturumDurumunuBelirle(uyelikler, kayitlar, seciliDukkanOku()));
      } catch (e) {
        if (iptal || kullanici.current !== kullaniciId) return;
        uygula({ tur: 'girissiz', uyari: e instanceof Error ? e.message : 'Bağlantı yok.' });
      }
    };

    void istemci.auth.getSession().then(({ data }) => {
      if (iptal) return;
      if (data.session) void yukle(data.session.user.id);
      else uygula({ tur: 'girissiz' });
    });

    const { data: abonelik } = istemci.auth.onAuthStateChange((olay, oturum) => {
      // Geri çağrı içinde supabase çağırmak kilitlenir: bir sonraki turda çalıştır
      setTimeout(() => {
        if (iptal) return;
        if (olay === 'SIGNED_OUT' || !oturum) {
          kullanici.current = null;
          veri.current = { uyelikler: [], kayitlar: [] };
          seciliDukkanYaz(null);
          uygula({ tur: 'girissiz' });
        } else if (olay === 'SIGNED_IN' && oturum.user.id !== kullanici.current) {
          setDurum({ tur: 'yukleniyor' });
          void yukle(oturum.user.id);
        }
      }, 0);
    });

    return () => {
      iptal = true;
      abonelik.subscription.unsubscribe();
    };
  }, [uygula]);

  const cikis = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  const dukkanSec = useCallback(
    (id: string) => {
      seciliDukkanYaz(id);
      uygula(oturumDurumunuBelirle(veri.current.uyelikler, veri.current.kayitlar, id));
    },
    [uygula],
  );

  return createElement(Baglam.Provider, { value: { ...durum, cikis, dukkanSec } }, children);
}
