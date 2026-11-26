import { useCallback } from 'react';
import { repo } from '../data/repo';
import { dayKey, formatDayKey } from '../lib/date';
import { useConfirm } from '../ui/feedback';

/**
 * Kapatılmış bir güne para hareketi eklenmeden önce uyarır.
 *   const guard = useClosedDayGuard();
 *   if (!(await guard())) return;   // bugün kapatıldıysa sorar
 * Devam edilecekse true döner.
 */
export function useClosedDayGuard() {
  const confirm = useConfirm();
  return useCallback(
    async (date: string = dayKey()) => {
      if (!(await repo.isDayClosed(date))) return true;
      return confirm({
        title: 'Bu günün kasası kapatıldı',
        message: `${formatDayKey(date)} için gün sonu yapılmış. Yeni kayıt eklenirse kasa sayımı tutmayabilir; gerekirse günü yeniden kapatın.`,
        confirmText: 'Yine de ekle',
      });
    },
    [confirm],
  );
}
