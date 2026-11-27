/** Araç kaydı yardımcıları: km geçmişi ve belge bitiş durumu (yalnız gösterim; hatırlatma sonraki sürüm) */
import type { WorkOrderSummary } from '../data/types';

export function kmGecmisi(workOrders: WorkOrderSummary[]): { date: string; km: number; workOrderNo: string }[] {
  return workOrders
    .filter((w) => typeof w.workOrder.km === 'number')
    .map((w) => ({ date: w.workOrder.createdAt, km: w.workOrder.km as number, workOrderNo: w.workOrder.no }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type BitisDurumu = 'yok' | 'gecti' | 'yaklasti' | 'tamam';

/** Muayene/sigorta/kasko bitişi: geçmişte → gecti; bugünden itibaren 30 gün içinde → yaklasti */
export function bitisDurumu(tarih: string | undefined, bugun: string): BitisDurumu {
  if (!tarih) return 'yok';
  if (tarih < bugun) return 'gecti';
  const [y, m, d] = bugun.split('-').map(Number);
  const sinir = new Date(Date.UTC(y, m - 1, d + 30)).toISOString().slice(0, 10);
  return tarih <= sinir ? 'yaklasti' : 'tamam';
}
