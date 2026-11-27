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

export interface HesapRepo {
  calisanlariListele(): Promise<Calisan[]>;
  calisanDavetleri(): Promise<CalisanDaveti[]>;
  calisanDavetEt(g: { ad: string; eposta: string; kasaGorur: boolean }): Promise<UretilenDavet>;
  calisanDavetiniIptalEt(davetId: string): Promise<void>;
  calisanGuncelle(kullaniciId: string, p: { kasaGorur?: boolean; aktif?: boolean; ad?: string }): Promise<void>;
  musteriDavetiOlustur(musteriId: string): Promise<UretilenDavet>;
}
