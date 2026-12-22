/** Tanıtım sayfasından gelen demo talepleri: yalnız platform yöneticisi. Demo modunda ve çıkışta repo null'dır. */
import type { Page } from './types';

export const DEMO_DURUMLARI = {
  yeni: 'Yeni',
  arandi: 'Arandı',
  musteri_oldu: 'Müşteri oldu',
  ilgilenmiyor: 'İlgilenmiyor',
} as const;
export type DemoDurumu = keyof typeof DEMO_DURUMLARI;

export interface DemoTalepSatiri {
  id: string;
  adSoyad: string;
  dukkanAdi: string;
  telefon: string;
  sehir: string;
  meslek: string;
  calisanSayisi: string | null;
  not: string | null;
  durum: DemoDurumu;
  yoneticiNotu: string;
  olusturma: string;
}

export interface DemoTalepRepo {
  /** Menüyü gizlemek için; asıl denetim SQL fonksiyonlarında */
  yoneticiMi(): Promise<boolean>;
  listele(durum: DemoDurumu | null, sayfa: Page): Promise<DemoTalepSatiri[]>;
  guncelle(id: string, durum: DemoDurumu, yoneticiNotu: string): Promise<void>;
}
