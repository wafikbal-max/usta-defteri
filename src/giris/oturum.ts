/** Oturum durumu: kim giriş yaptı, usta mı müşteri mi, hangi dükkân. Supabase yoksa demo. */
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { demoTalepRepoyuAyarla, hesapRepoyuAyarla, repoyuAyarla, talepRepoyuAyarla } from '../data/repo';
import { createDemoTalepRepo } from '../data/supabase/demoTalep';
import { createHesapRepo } from '../data/supabase/hesap';
import { createTalepRepo, supabaseDepolama } from '../data/supabase/talep';
import { RepoError } from '../data/types';
import { createSupabaseRepo } from '../data/supabase/supabaseRepo';
import { supabaseCanlilik } from '../data/supabase/canlilik';
import { supabaseRpc } from '../data/supabase/rpc';
import { supabase } from './istemci';

export type Uyelik = { dukkanId: string; dukkanAdi: string; rol: 'sahip' | 'calisan'; kasaGorur: boolean; ad?: string | null; denemeBitis?: string | null };
export type MusteriKaydi = {
  musteriId: string;
  dukkanId: string;
  dukkanAdi: string;
  kayitDurumu: 'aktif' | 'onay_bekliyor';
};

export type OturumDurumu =
  | { tur: 'yukleniyor' }
  | { tur: 'demo' }
  | { tur: 'girissiz'; uyari?: string; oturumVar?: boolean }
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
  if (/Failed to fetch|NetworkError|Load failed/i.test(mesaj)) return 'Bağlantı yok.';
  return 'Giriş yapılamadı. Tekrar deneyin.';
}

/** Müşteri girişi (davet-kullan hata anahtarı ya da Supabase giriş hatası) → Türkçe metin */
export function musteriHatasiniCevir(kodVeyaMesaj: string): string {
  switch (kodVeyaMesaj) {
    case 'davet_gecersiz':
      return 'Kod ya da telefon yanlış. Ustanızdan yeni kod isteyin.';
    case 'cok_deneme':
      return 'Çok fazla deneme yapıldı. 15 dakika sonra tekrar deneyin.';
    case 'sifre_kisa':
      return 'Şifre en az 8 karakter olmalı.';
    case 'telefon_gecersiz':
      return 'Telefon numarası geçersiz.';
    case 'sifre_yanlis':
      return 'Bu numarayla hesabınız var: mevcut şifrenizi yazın.';
    case 'hesap_baska_dukkanda':
      return 'Bu hesap birden çok dükkânda kayıtlı. Şifreniz için ustanızla görüşün.';
    case 'tekrar_deneyin':
      return 'Lütfen tekrar deneyin.';
  }
  if (/Invalid login credentials/i.test(kodVeyaMesaj)) return 'Telefon ya da şifre yanlış.';
  if (/Failed to fetch|NetworkError|Load failed|FunctionsFetchError/i.test(kodVeyaMesaj)) return 'Bağlantı yok.';
  return 'Giriş yapılamadı. Tekrar deneyin.';
}

/** Çalışan katılımı (calisan-katil hata anahtarı ya da Supabase giriş hatası) → Türkçe metin */
export function calisanHatasiniCevir(kodVeyaMesaj: string): string {
  switch (kodVeyaMesaj) {
    case 'eposta_gecersiz':
      return 'E-posta geçersiz.';
    case 'davet_gecersiz':
      return 'Kod ya da e-posta yanlış. Dükkân sahibinden yeni kod isteyin.';
    case 'abonelik_pasif':
      return 'Bu dükkânın kullanım süresi dolmuş. Dükkân sahibine bildirin.';
    case 'sifre_yanlis':
      return 'Bu e-postayla hesabınız var: mevcut şifrenizi yazın.';
    case 'cok_deneme':
    case 'sifre_kisa':
    case 'tekrar_deneyin':
      return musteriHatasiniCevir(kodVeyaMesaj);
  }
  if (/Invalid login credentials/i.test(kodVeyaMesaj)) return 'E-posta ya da şifre yanlış.';
  return musteriHatasiniCevir(kodVeyaMesaj);
}

export interface OturumRpc {
  cagir<T>(fonksiyon: string): Promise<T>;
}

const BEKLENMEYEN = 'Beklenmeyen bir hata oluştu.';

/**
 * Oturum açık bir kullanıcı için üyelik ve müşteri kayıtlarını yükler.
 * Hata olursa (ağ vb.) `girissiz` döner ve `oturumVar` true'dur: ekran "Tekrar dene" / "Çıkış yap" gösterir.
 * Ham hata metni asla gösterilmez; yalnız RepoError (Türkçe) iletilir.
 */
export async function oturumuYukle(
  rpc: OturumRpc,
  seciliDukkan: string | null,
): Promise<{ durum: OturumDurumu; uyelikler: Uyelik[]; kayitlar: MusteriKaydi[] }> {
  try {
    const [uyelikler, kayitlar] = await Promise.all([
      rpc.cagir<Uyelik[]>('uyeliklerim'),
      rpc.cagir<MusteriKaydi[]>('musteri_kayitlarim'),
    ]);
    let durum = oturumDurumunuBelirle(uyelikler, kayitlar, seciliDukkan);
    if (durum.tur === 'girissiz') durum = { ...durum, oturumVar: true };
    return { durum, uyelikler, kayitlar };
  } catch (e) {
    const uyari = e instanceof RepoError ? e.message : BEKLENMEYEN;
    return { durum: { tur: 'girissiz', uyari, oturumVar: true }, uyelikler: [], kayitlar: [] };
  }
}

/** Hangi kullanıcının yüklendiğini izler; başarısız yükleme kullanıcıyı "yüklenmiş" saymaz (aynı hesapla yeniden girilebilir). */
export function oturumDenetleyicisi(rpc: OturumRpc, seciliOku: () => string | null) {
  let kullanici: string | null = null;
  return {
    /** Başka bir yükleme araya girdiyse `null` */
    async yukle(kullaniciId: string) {
      kullanici = kullaniciId;
      const sonuc = await oturumuYukle(rpc, seciliOku());
      if (kullanici !== kullaniciId) return null;
      if (sonuc.durum.tur === 'girissiz') kullanici = null;
      return sonuc;
    },
    olay(olay: string, kullaniciId: string | null): 'yukle' | 'cikis' | 'yoksay' {
      if (olay === 'SIGNED_OUT' || !kullaniciId) {
        kullanici = null;
        return 'cikis';
      }
      return olay === 'SIGNED_IN' && kullaniciId !== kullanici ? 'yukle' : 'yoksay';
    },
    sifirla() {
      kullanici = null;
    },
  };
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

export type OturumBaglami = OturumDurumu & {
  /** Hesabın aktif üyelikleri (dükkân değiştirme düğmesi için) */
  uyelikler: Uyelik[];
  cikis(): Promise<void>;
  dukkanSec(id: string): void;
  /** Seçili dükkânı unutur; birden çok üyelik varsa dükkân seçimine döner */
  dukkanDegistir(): void;
  yeniden(): Promise<void>;
};

const demoBaglam: OturumBaglami = {
  tur: 'demo',
  uyelikler: [],
  cikis: async () => {},
  dukkanSec: () => {},
  dukkanDegistir: () => {},
  yeniden: async () => {},
};
const Baglam = createContext<OturumBaglami>(demoBaglam);

/** Testlerde ve önizlemede belirli bir oturum bağlamı vermek için */
export const OturumTestSaglayici = Baglam.Provider;

export function useOturum(): OturumBaglami {
  return useContext(Baglam);
}

/** Usta olarak girilince uygulamanın repo'sunu bu dükkâna bağlar (ekranlar bundan sonra çizilir). */
function ustaRepoyuKur(uyelik: Uyelik) {
  if (!supabase) return;
  repoyuAyarla(createSupabaseRepo(supabaseRpc(supabase), uyelik.dukkanId, supabaseCanlilik(supabase, uyelik.dukkanId)));
  hesapRepoyuAyarla(createHesapRepo(supabaseRpc(supabase), uyelik.dukkanId));
  demoTalepRepoyuAyarla(createDemoTalepRepo(supabaseRpc(supabase)));
  talepRepoyuAyarla(createTalepRepo(supabaseRpc(supabase), supabaseDepolama(supabase), uyelik.dukkanId));
}

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const [durum, setDurum] = useState<OturumDurumu>(supabase ? { tur: 'yukleniyor' } : { tur: 'demo' });
  const veri = useRef<{ uyelikler: Uyelik[]; kayitlar: MusteriKaydi[] }>({ uyelikler: [], kayitlar: [] });
  const uygula = useCallback((yeni: OturumDurumu) => {
    if (yeni.tur === 'usta') ustaRepoyuKur(yeni.uyelik);
    else {
      hesapRepoyuAyarla(null);
      demoTalepRepoyuAyarla(null);
      talepRepoyuAyarla(null);
    }
    setDurum(yeni);
  }, []);

  const yukleRef = useRef<(id: string) => Promise<void>>(async () => {});

  useEffect(() => {
    if (!supabase) return;
    const istemci = supabase;
    let iptal = false;
    const d = oturumDenetleyicisi(supabaseRpc(istemci), seciliDukkanOku);

    const yukle = async (kullaniciId: string) => {
      const sonuc = await d.yukle(kullaniciId);
      if (iptal || !sonuc) return;
      veri.current = { uyelikler: sonuc.uyelikler, kayitlar: sonuc.kayitlar };
      uygula(sonuc.durum);
    };
    yukleRef.current = async (id) => {
      setDurum({ tur: 'yukleniyor' });
      await yukle(id);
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
        const karar = d.olay(olay, oturum?.user.id ?? null);
        if (karar === 'cikis') {
          veri.current = { uyelikler: [], kayitlar: [] };
          seciliDukkanYaz(null);
          uygula({ tur: 'girissiz' });
        } else if (karar === 'yukle' && oturum) {
          void yukleRef.current(oturum.user.id);
        }
      }, 0);
    });

    return () => {
      iptal = true;
      abonelik.subscription.unsubscribe();
    };
  }, [uygula]);

  const yeniden = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (data.session) await yukleRef.current(data.session.user.id);
    else uygula({ tur: 'girissiz' });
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

  const dukkanDegistir = useCallback(() => {
    if (veri.current.uyelikler.length < 2) return;
    seciliDukkanYaz(null);
    uygula(oturumDurumunuBelirle(veri.current.uyelikler, veri.current.kayitlar, null));
  }, [uygula]);

  return createElement(
    Baglam.Provider,
    { value: { ...durum, uyelikler: veri.current.uyelikler, cikis, dukkanSec, dukkanDegistir, yeniden } },
    children,
  );
}
