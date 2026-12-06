import type { ISODate, Quote, QuoteDecider, WorkOrderStatus } from './types';
import { WORK_ORDER_STATUSES } from './types';

export const STATUS_LABELS: Record<WorkOrderStatus, string> = {
  kabul: 'Kabul',
  serviste: 'Serviste',
  onay_bekliyor: 'Onay bekliyor',
  hazir: 'Hazır',
  teslim: 'Teslim',
};

/** Açık iş emri = henüz teslim edilmemiş */
export function isOpen(status: WorkOrderStatus): boolean {
  return status !== 'teslim';
}

/**
 * Durum değişikliği kuralları:
 *  - Teslim edilmiş iş emri kilitlidir, durumu değişmez (borç kaydı oluştu).
 *  - "Onay bekliyor" durumuna elle geçilmez; teklif gönderilince otomatik olur.
 *  - Diğer durumlar arasında ileri-geri serbest (usta yanlış basabilir).
 */
export function canChangeStatus(from: WorkOrderStatus, to: WorkOrderStatus): boolean {
  if (from === to) return false;
  if (from === 'teslim') return false;
  if (to === 'onay_bekliyor') return false;
  return WORK_ORDER_STATUSES.includes(to);
}

/**
 * Durum çubuğunun altında gösterilecek son teklif kararı.
 * Teklif sonuçlanınca iş emri "serviste"ye döner; usta müşterinin kararını durum çubuğunda da görmeli.
 * Bekleyen teklif varken (onay bekleniyor kutusu zaten görünür) ve teslimden sonra gösterilmez.
 */
export function sonTeklifKarari(
  status: WorkOrderStatus,
  quotes: Quote[],
): { karar: 'onaylandi' | 'reddedildi'; tarih: ISODate; yol: QuoteDecider } | null {
  if (status === 'teslim' || quotes.some((q) => q.status === 'bekliyor')) return null;
  let son: Quote | null = null;
  for (const q of quotes) {
    if (q.status === 'bekliyor' || !q.decidedAt) continue;
    if (!son || q.decidedAt > son.decidedAt!) son = q;
  }
  if (!son) return null;
  return { karar: son.status as 'onaylandi' | 'reddedildi', tarih: son.decidedAt!, yol: son.decidedVia ?? 'usta' };
}

/** Yıl ve sıra numarasından iş emri numarası: (2026, 1) → "2026-0001" */
export function formatWorkOrderNo(year: number, seq: number): string {
  return `${year}-${String(seq).padStart(4, '0')}`;
}
