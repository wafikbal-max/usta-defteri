import { useState } from 'react';
import type { Profit } from '../../domain/profit';
import { useYetki } from '../../giris/yetki';
import { formatMoney } from '../../lib/format';
import s from '../screens.module.css';

/**
 * Kâr satırı. Müşteri yanındayken görmesin diye varsayılan gizli;
 * göz ikonuna dokununca açılır. (Tercih saklanmaz: ekran her açıldığında gizli başlar.)
 */
export function ProfitRow({ profit }: { profit: Profit }) {
  const [visible, setVisible] = useState(false);
  // Kâr kasa yetkisine bağlı (alış fiyatları gizli olduğu için hesap da eksik olurdu)
  if (!useYetki().kasaGorur) return null;
  return (
    <div className={s.totalRow} style={{ alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
      <span>Kâr (KDV hariç)</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span className="num" style={{ fontWeight: 600, color: visible ? (profit.profit >= 0 ? 'var(--green)' : 'var(--red)') : undefined }}>
          {visible ? formatMoney(profit.profit) : '••••'}
        </span>
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Kârı gizle' : 'Kârı göster'}
          aria-pressed={visible}
          style={{ width: 44, height: 44, border: 0, background: 'transparent', color: 'var(--muted)', display: 'grid', placeItems: 'center' }}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </span>
      {visible && profit.unknownCostCount > 0 && (
        <span className={s.small} style={{ flexBasis: '100%', textAlign: 'right' }}>
          {profit.unknownCostCount} parçanın alış fiyatı girilmemiş, hesaba katılmadı.
        </span>
      )}
    </div>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.2A9.8 9.8 0 0 1 12 5c7 0 11 7 11 7a18.6 18.6 0 0 1-2.2 3.2M1 1l22 22" />
      <path d="M14.1 14.1a3 3 0 1 1-4.2-4.2" />
    </svg>
  );
}
