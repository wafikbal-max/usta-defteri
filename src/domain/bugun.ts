/** Bugün sayfası: açık iş emirlerini durumlara ayırır, uzun süredir açık olanları bulur. Saf fonksiyon. */
import type { WorkOrderSummary } from '../data/types';
import { dayKey } from '../lib/date';

export interface BugunOzeti {
  onayBekleyen: WorkOrderSummary[];
  hazir: WorkOrderSummary[];
  serviste: WorkOrderSummary[];
  kabul: WorkOrderSummary[];
  uzunSuredir: WorkOrderSummary[];
  yeniTalepler: number;
  okunmamisTalepler: number;
  bugununRandevulari: BugunRandevusu[];
  bekleyenRandevuIstekleri: number;
}

/** Bugün kartındaki randevu satırı (ekran RandevuSatiri'ni buna çevirir) */
export type BugunRandevusu = { id: string; gun: string; aralik: 'sabah' | 'ogle'; plaka: string; musteriAdi: string };

/** Talep ve randevu sayıları yalnız bulutta gelir; demoda yok */
export interface BugunEk {
  talep?: { yeni: number; okunmamis: number };
  randevu?: { bekleyenIstek: number; liste: BugunRandevusu[] };
}

/** Bu kadar günden uzun süredir açık iş emri "uzun süredir açık" sayılır */
export const UZUN_SURE_GUN = 3;

const zaman = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);

export function bugunOzeti(acik: WorkOrderSummary[], simdi: Date, ek?: BugunEk): BugunOzeti {
  const bugun = dayKey(simdi);
  const o: BugunOzeti = {
    onayBekleyen: [],
    hazir: [],
    serviste: [],
    kabul: [],
    uzunSuredir: [],
    yeniTalepler: ek?.talep?.yeni ?? 0,
    okunmamisTalepler: ek?.talep?.okunmamis ?? 0,
    bugununRandevulari: (ek?.randevu?.liste ?? [])
      .filter((r) => r.gun === bugun)
      .sort((a, b) => (a.aralik === b.aralik ? 0 : a.aralik === 'sabah' ? -1 : 1)),
    bekleyenRandevuIstekleri: ek?.randevu?.bekleyenIstek ?? 0,
  };
  const sinir = simdi.getTime() - UZUN_SURE_GUN * 86_400_000;
  for (const x of acik) {
    const w = x.workOrder;
    if (w.status === 'teslim') continue;
    if (w.status === 'onay_bekliyor') o.onayBekleyen.push(x);
    else if (w.status === 'hazir') o.hazir.push(x);
    else if (w.status === 'serviste') o.serviste.push(x);
    else o.kabul.push(x);
    if (zaman(w.createdAt) < sinir) o.uzunSuredir.push(x);
  }
  o.hazir.sort((a, b) => zaman(a.workOrder.readyAt) - zaman(b.workOrder.readyAt));
  o.uzunSuredir.sort((a, b) => zaman(a.workOrder.createdAt) - zaman(b.workOrder.createdAt));
  return o;
}
