/**
 * Menü rozetleri: onay bekleyen iş emri, talep (yeni ya da okunmamış), bekleyen randevu isteği.
 * Kabuk tek yerde sorgular (sayaç sorguları; liste indirilmez), alt bileşenler bağlamdan okur.
 * Canlılık olayı repo.subscribe → useQuery ile sayaçları tazeler.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { repo, talepRepo } from '../data/repo';
import { onayBekleyenSayisi } from '../domain/isEmriSayilari';
import { useQuery } from '../hooks/useQuery';

export interface Rozetler {
  isEmirleri: number;
  talepler: number;
  randevular: number;
  /** Bugün kartı için ayrıntı (aynı sorgudan) */
  yeniTalep: number;
  okunmamisTalep: number;
}

const BOS: Rozetler = { isEmirleri: 0, talepler: 0, randevular: 0, yeniTalep: 0, okunmamisTalep: 0 };
const Baglam = createContext<Rozetler>(BOS);

export function useRozetSorgusu(): Rozetler {
  const { data: isler } = useQuery(() => repo.countOpenWorkOrders(), []);
  const { data: talep } = useQuery(() => (talepRepo ? talepRepo.talepSayilari() : Promise.resolve(null)), []);
  const { data: randevu } = useQuery(() => (talepRepo ? talepRepo.randevuSayilari() : Promise.resolve(null)), []);
  return {
    isEmirleri: isler ? onayBekleyenSayisi(isler) : 0,
    talepler: talep?.rozet ?? 0,
    randevular: randevu?.bekleyenIstek ?? 0,
    yeniTalep: talep?.yeni ?? 0,
    okunmamisTalep: talep?.okunmamis ?? 0,
  };
}

export function RozetSaglayici({ deger, children }: { deger: Rozetler; children: ReactNode }) {
  return <Baglam.Provider value={deger}>{children}</Baglam.Provider>;
}

export function useRozetler(): Rozetler {
  return useContext(Baglam);
}
