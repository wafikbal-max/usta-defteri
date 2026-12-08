/**
 * Yalnız bulutta anlamı olan işler (çalışanlar, davetler). Demo modunda `hesapRepo` null'dır ve ilgili ekranlar gizlenir.
 */
export interface Calisan {
  kullaniciId: string;
  ad: string;
  eposta: string;
  rol: 'sahip' | 'calisan';
  kasaGorur: boolean;
  aktif: boolean;
}

export interface CalisanDaveti {
  id: string;
  ad: string;
  eposta: string;
  kasaGorur: boolean;
  sonKullanma: string;
}

/** Kod bir kez gösterilir; saklanmaz. */
export interface UretilenDavet {
  kod: string;
  sonKullanma: string;
}

/** Eski programdan aktarılacak müşteri (telefonu zorunlu) ve araçları. Bir çağrıda en çok AKTARIM_PARCASI müşteri. */
export interface AktarimGirdisi {
  kod: string;
  ad: string;
  telefon: string;
  adres: string | null;
  il: string | null;
  ilce: string | null;
  not: string | null;
  araclar: {
    plaka: string;
    marka: string | null;
    model: string | null;
    yil: number | null;
    yakit: string | null;
    renk: string | null;
    sasiNo: string | null;
  }[];
}

export interface AktarimSonucu {
  yeniMusteri: number;
  mevcutMusteri: number;
  yeniArac: number;
  /** Atlanan kayıtlar: eski programdaki kart kodu + neden */
  atlanan: { kod: string; neden: string }[];
}

export const AKTARIM_PARCASI = 200;

export interface HesapRepo {
  calisanlariListele(): Promise<Calisan[]>;
  calisanDavetleri(): Promise<CalisanDaveti[]>;
  calisanDavetEt(g: { ad: string; eposta: string; kasaGorur: boolean }): Promise<UretilenDavet>;
  calisanDavetiniIptalEt(davetId: string): Promise<void>;
  calisanGuncelle(kullaniciId: string, p: { kasaGorur?: boolean; aktif?: boolean; ad?: string }): Promise<void>;
  musteriDavetiOlustur(musteriId: string): Promise<UretilenDavet>;
  /** Yalnız dükkân sahibi. Tekrar çalıştırmak güvenli: aynı kart kodu ya da telefon yeni müşteri açmaz. */
  eskiKayitlariAktar(musteriler: AktarimGirdisi[]): Promise<AktarimSonucu>;
}
