/** Talep ve randevu ekranlarının ortak küçük parçaları */
import { useCallback, useState } from 'react';
import { EmptyState, Screen } from '../ui/Layout';
import s from './talep.module.css';

/** Durum etiketi: renk durumdan gelir (talep.module.css → .durum_<durum>) */
export function DurumEtiketi({ durum, etiket }: { durum: string; etiket: string }) {
  return <span className={`${s.durum} ${s[`durum_${durum}`] ?? ''}`}>{etiket}</span>;
}

/** Usta kendi yazdıktan sonra ekranı beklemeden tazelemek için (canlılık olayı da ayrıca gelir) */
export function useTazele(): [number, () => void] {
  const [anahtar, setAnahtar] = useState(0);
  return [anahtar, useCallback(() => setAnahtar((a) => a + 1), [])];
}

/** talepRepo null ise (demo / giriş yok) gösterilen ekran */
export function YalnizBulutta({ baslik }: { baslik: string }) {
  return (
    <Screen title={baslik}>
      <EmptyState title="Bu bölüm canlı hesapta çalışır" text="Talepler ve randevular müşteriyle paylaşılır; dükkân hesabıyla giriş yapın." />
    </Screen>
  );
}
