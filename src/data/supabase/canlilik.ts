/**
 * Canlılık: Supabase Realtime (dükkâna göre süzülmüş) + seyrek emniyet tazelemesi.
 * Olaylar 300 ms toplanır; bağlantı kopukken sık, bağlıyken seyrek, sekme görünmezken hiç tazelenmez
 * (gizli sekmede gelen realtime olayı ya da yeniden bağlanma yalnız bekleyen tazeleme olur; görünür olunca bir kez tazelenir).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export interface Canlilik {
  /** Veri başka yerden değişince `degisti` çağrılır. Dönen fonksiyon dinlemeyi bitirir. */
  baslat(degisti: () => void): () => void;
}

export interface Zamanlayici {
  setTimeout: typeof setTimeout;
  clearTimeout: typeof clearTimeout;
  gorunurMu(): boolean;
  gorunurlukDegisince(f: () => void): () => void;
}

/** Plan 1'de yayına eklenen, dükkâna ait tablolar. `bildirim_kayitlari` kullanıcıya özeldir, buraya girmez. */
const TABLOLAR = [
  'is_emirleri',
  'is_emri_durum_gecmisi',
  'teklifler',
  'talepler',
  'talep_cevaplari',
  'talep_mesajlari',
  'randevular',
  'acil_cagrilar',
] as const;

const TOPLAMA_MS = 300;
const BAGLI_ARALIK_MS = 300000;
const KOPUK_ARALIK_MS = 30000;

/** Emniyet tazelemesinin aralığı (ms); `null` = bekle (sekme görünmüyor). */
export function tazelemeAraligi(durum: { bagli: boolean; gorunur: boolean }): number | null {
  if (!durum.gorunur) return null;
  return durum.bagli ? BAGLI_ARALIK_MS : KOPUK_ARALIK_MS;
}

export const varsayilanZamanlayici: Zamanlayici = {
  setTimeout: ((f: () => void, ms?: number) => globalThis.setTimeout(f, ms)) as typeof setTimeout,
  clearTimeout: ((id?: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(id)) as typeof clearTimeout,
  gorunurMu: () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  gorunurlukDegisince(f) {
    if (typeof document === 'undefined') return () => {};
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  },
};

export function supabaseCanlilik(
  client: SupabaseClient,
  dukkanId: string,
  zaman: Zamanlayici = varsayilanZamanlayici,
): Canlilik {
  return {
    baslat(degisti) {
      let bagli = false;
      let birKezBagliydi = false;
      let bitti = false;
      let toplamaZamani: ReturnType<typeof setTimeout> | undefined;
      let emniyetZamani: ReturnType<typeof setTimeout> | undefined;

      const emniyetiKur = () => {
        if (emniyetZamani !== undefined) zaman.clearTimeout(emniyetZamani);
        emniyetZamani = undefined;
        if (bitti) return;
        const aralik = tazelemeAraligi({ bagli, gorunur: zaman.gorunurMu() });
        if (aralik === null) return;
        emniyetZamani = zaman.setTimeout(() => {
          emniyetZamani = undefined;
          degisti();
          emniyetiKur();
        }, aralik);
      };

      /** Görünürse hemen tazeler; gizliyse tazeleme görünür olunca yapılır (görünürlük dinleyicisi) */
      const tazele = () => {
        if (!bitti && zaman.gorunurMu()) degisti();
      };

      const olayGeldi = () => {
        if (bitti || toplamaZamani !== undefined || !zaman.gorunurMu()) return;
        toplamaZamani = zaman.setTimeout(() => {
          toplamaZamani = undefined;
          tazele();
        }, TOPLAMA_MS);
      };

      let kanal = client.channel(`dukkan-${dukkanId}`);
      for (const table of TABLOLAR) {
        kanal = kanal.on(
          'postgres_changes',
          { event: '*', schema: 'public', table, filter: `dukkan_id=eq.${dukkanId}` },
          olayGeldi,
        );
      }
      kanal.subscribe((durum: string) => {
        const yeni = durum === 'SUBSCRIBED';
        if (yeni === bagli) return;
        bagli = yeni;
        emniyetiKur();
        // Kopukken kaçan olaylar için: yeniden bağlanınca bir kez tazele (ilk bağlanışta değil; ilk okuma zaten güncel)
        if (yeni) {
          if (birKezBagliydi) tazele();
          birKezBagliydi = true;
        }
      });

      const gorunurlukBitir = zaman.gorunurlukDegisince(() => {
        if (bitti) return;
        if (zaman.gorunurMu()) degisti();
        emniyetiKur();
      });

      emniyetiKur();

      return () => {
        if (bitti) return;
        bitti = true;
        if (toplamaZamani !== undefined) zaman.clearTimeout(toplamaZamani);
        if (emniyetZamani !== undefined) zaman.clearTimeout(emniyetZamani);
        gorunurlukBitir();
        void client.removeChannel(kanal).catch(() => {});
      };
    },
  };
}
