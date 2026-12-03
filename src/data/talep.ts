/**
 * Talep ve randevu sözleşmesi (Plan 4). Yalnız bulutta anlamlı: müşteri ile dükkân arasında.
 * Demo modunda `talepRepo` null'dır ve ilgili menü/ekranlar gizlenir.
 * Tipler SQL'in döndürdüğü JSON ile birebir (supabase/talep.sql).
 */
import type { Aralik, CevapGirdisi, CevapTuru, RandevuDurumu, TalepDurumu, TalepTuru } from '../domain/talep';

export type { Aralik, CevapGirdisi, CevapTuru, RandevuDurumu, TalepDurumu, TalepTuru };

export interface Talep {
  id: string;
  musteriId: string;
  aracId: string | null;
  tur: TalepTuru;
  aciklama: string;
  durum: TalepDurumu;
  kaynak: 'musteri' | 'dukkan';
  isEmriId: string | null;
  olusturma: string;
  guncelleme: string;
}

export interface TalepCevabi {
  id: string;
  tur: CevapTuru;
  tutar: number | null;
  altTutar: number | null;
  ustTutar: number | null;
  not: string | null;
  onerilenGun: string | null;
  onerilenAralik: Aralik | null;
  olusturma: string;
  kabulTarihi: string | null;
  kabulMetni: string | null;
}

export interface TalepMesaji {
  id: string;
  gonderenTur: 'musteri' | 'dukkan';
  metin: string;
  olusturma: string;
}

export interface TalepMedyasi {
  id: string;
  tur: 'foto' | 'video';
  yol: string;
}

export interface KisaMusteri {
  id: string;
  ad: string;
  telefon: string;
}

export interface KisaArac {
  id: string;
  plaka: string;
  marka: string;
  model: string;
}

export interface TalepSatiri {
  talep: Talep;
  musteri: KisaMusteri;
  arac: KisaArac | null;
  sonMesaj: { metin: string; gonderenTur: 'musteri' | 'dukkan'; olusturma: string } | null;
  okunmamis: boolean;
  medyaSayisi: number;
}

export interface Randevu {
  id: string;
  musteriId: string;
  aracId: string;
  talepId: string | null;
  gun: string;
  aralik: Aralik;
  durum: RandevuDurumu;
  onerilenGun: string | null;
  onerilenAralik: Aralik | null;
  not: string | null;
  isEmriId: string | null;
  olusturma: string;
  guncelleme: string;
}

export interface TalepDetayi {
  talep: Talep;
  musteri: KisaMusteri & { whatsapp: boolean };
  arac: KisaArac | null;
  cevaplar: TalepCevabi[]; // eskiden yeniye
  mesajlar: TalepMesaji[]; // eskiden yeniye
  medya: TalepMedyasi[];
  randevular: Randevu[];
}

export interface RandevuSatiri {
  randevu: Randevu;
  musteri: KisaMusteri;
  arac: KisaArac;
  talep: { id: string; aciklama: string } | null;
  gunKapali: boolean;
  kapasiteAsildi: boolean;
}

export interface RandevuAyarlari {
  sabahKapasite: number;
  ogleKapasite: number;
  kapaliGunler: number[]; // 0 = Pazar
  kapaliTarihler: string[]; // YYYY-MM-DD
}

export interface DolulukSatiri {
  gun: string;
  aralik: Aralik;
  dolu: boolean;
}

export interface TalepSorgusu {
  limit: number;
  offset: number;
  durum?: TalepDurumu | 'acik';
  arama?: string;
}

export interface TalepRepo {
  // talepler
  /** rozet: yeni ya da okunmamış talep sayısı (ikisi birden olan bir kez) */
  talepSayilari(): Promise<{ yeni: number; cevapBekleyen: number; okunmamis: number; rozet: number }>;
  talepleriListele(q: TalepSorgusu): Promise<TalepSatiri[]>;
  talepDetayi(talepId: string): Promise<TalepDetayi | null>;
  talepOkundu(talepId: string): Promise<void>;
  talepCevapla(talepId: string, g: CevapGirdisi): Promise<void>;
  talepMesajYaz(talepId: string, metin: string): Promise<void>;
  talepKapat(talepId: string): Promise<void>;
  talepIptal(talepId: string): Promise<void>;
  talepAcDukkan(g: { musteriId: string; aracId: string | null; tur: TalepTuru; aciklama: string }): Promise<string>;
  /** İş emri kimliği döner */
  talepIsEmrineCevir(talepId: string, km?: number): Promise<string>;
  /** Yol → imzalı adres (1 saat) */
  medyaAdresleri(yollar: string[]): Promise<Record<string, string>>;
  /** Fotoğraf küçültülür; video en çok 30 sn. Kayıt reddedilirse yüklenen dosya silinir. */
  medyaYukle(talepId: string, dosya: File): Promise<void>;
  medyaKullanimi(): Promise<{ bayt: number; dosya: number }>;
  // randevular
  randevuSayilari(): Promise<{ bekleyenIstek: number; bugun: number }>;
  randevulariListele(baslangic: string, bitis: string): Promise<RandevuSatiri[]>;
  /** Onay bekleyen istekler, bugün ve sonrası (sayaçla aynı kapsam; en çok 100) */
  bekleyenRandevuIstekleri(): Promise<RandevuSatiri[]>;
  randevuDoluluk(baslangic: string, bitis: string): Promise<DolulukSatiri[]>;
  randevuOnayla(id: string): Promise<void>;
  randevuBaskaZamanOner(id: string, gun: string, aralik: Aralik): Promise<void>;
  randevuGelmedi(id: string): Promise<void>;
  randevuIptal(id: string): Promise<void>;
  /** İş emri kimliği döner */
  randevudanIsEmriAc(id: string, km?: number): Promise<string>;
  randevuOlusturDukkan(g: { musteriId: string; aracId: string; gun: string; aralik: Aralik; talepId?: string; not?: string }): Promise<string>;
  randevuAyarlari(): Promise<RandevuAyarlari>;
  randevuAyarlariniGuncelle(a: RandevuAyarlari): Promise<void>;
}
