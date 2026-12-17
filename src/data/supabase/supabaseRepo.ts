/**
 * Repo'nun Supabase (RPC) uygulaması. Bölümler ayrı dosyalarda; burada birleştirilir.
 */
import { RepoError, type Repo } from '../types';
import { aracMusteriBolumu } from './aracMusteri';
import { bakimBolumu } from './bakim';
import { cariMesajBolumu } from './cariMesaj';
import type { Canlilik } from './canlilik';
import { isEmriBolumu } from './isEmri';
import { kalemTeklifBolumu } from './kalemTeklif';
import type { RpcIstemcisi } from './rpc';
import { stokKasaBolumu } from './stokKasa';

/** Canlı veride örnek veri yüklenmez ve hiçbir şey toptan silinmez (yalnız cihaz içi demo veritabanında vardır) */
const BAKIM_YOK = 'Canlı veride örnek veri yüklenemez ve silme yapılamaz.';

export function createSupabaseRepo(rpc: RpcIstemcisi, dukkanId: string, canlilik?: Canlilik): Repo {
  const dinleyiciler = new Set<() => void>();
  const bildir = () => dinleyiciler.forEach((l) => l());

  /** Yazma RPC'sini sarar: başarılı olunca ekranlara "veri değişti" der (Dexie `write` ile aynı) */
  async function yaz<T>(fn: () => Promise<T>): Promise<T> {
    const sonuc = await fn();
    bildir();
    return sonuc;
  }

  /** Canlılık yalnız dinleyen varken çalışır: ilk abonelikte başlar, son dinleyici gidince durur */
  let canlilikDurdur: (() => void) | undefined;

  return {
    subscribe(listener) {
      dinleyiciler.add(listener);
      if (canlilik && !canlilikDurdur) canlilikDurdur = canlilik.baslat(bildir);
      return () => {
        dinleyiciler.delete(listener);
        if (dinleyiciler.size === 0 && canlilikDurdur) {
          canlilikDurdur();
          canlilikDurdur = undefined;
        }
      };
    },
    ...aracMusteriBolumu(rpc, dukkanId, yaz),
    ...isEmriBolumu(rpc, dukkanId, yaz),
    ...kalemTeklifBolumu(rpc, yaz, dukkanId),
    ...cariMesajBolumu(rpc, dukkanId, yaz),
    ...stokKasaBolumu(rpc, dukkanId, yaz),
    ...bakimBolumu(rpc, dukkanId, yaz),
    async loadSeed() {
      throw new RepoError(BAKIM_YOK);
    },
    async resetAll() {
      throw new RepoError(BAKIM_YOK);
    },
  };
}
