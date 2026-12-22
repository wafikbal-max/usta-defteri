import { useEffect, useState } from 'react';
import { demoTalepRepo } from '../data/repo';

/** Platform yöneticisi mi? Sorulurken undefined. Yalnız gösterim içindir; yetkiyi SQL fonksiyonları denetler. */
export function usePlatformYoneticisi(): boolean | undefined {
  const [sonuc, setSonuc] = useState<boolean | undefined>(demoTalepRepo ? undefined : false);
  useEffect(() => {
    if (!demoTalepRepo) return;
    let canli = true;
    demoTalepRepo.yoneticiMi().then(
      (v) => canli && setSonuc(v === true),
      () => canli && setSonuc(false),
    );
    return () => {
      canli = false;
    };
  }, []);
  return sonuc;
}
