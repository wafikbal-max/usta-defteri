import type { WorkOrderStatus } from './types';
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

/** Yıl ve sıra numarasından iş emri numarası: (2026, 1) → "2026-0001" */
export function formatWorkOrderNo(year: number, seq: number): string {
  return `${year}-${String(seq).padStart(4, '0')}`;
}
