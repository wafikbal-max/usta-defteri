/** Bugün sayfası: açık iş emirlerini durumlara ayırır, uzun süredir açık olanları bulur. Saf fonksiyon. */
import type { WorkOrderSummary } from '../data/types';

export interface BugunOzeti {
  onayBekleyen: WorkOrderSummary[];
  hazir: WorkOrderSummary[];
  serviste: WorkOrderSummary[];
  kabul: WorkOrderSummary[];
  uzunSuredir: WorkOrderSummary[];
}

/** Bu kadar günden uzun süredir açık iş emri "uzun süredir açık" sayılır */
export const UZUN_SURE_GUN = 3;

const zaman = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);

export function bugunOzeti(acik: WorkOrderSummary[], simdi: Date): BugunOzeti {
  const o: BugunOzeti = { onayBekleyen: [], hazir: [], serviste: [], kabul: [], uzunSuredir: [] };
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
