import { useEffect, useRef, useState } from 'react';
import { repo, type Page } from '../data/repo';

export const SAYFA_BOYU = 50;

/**
 * Sayfalı liste: ilk sayfayı yükler, "Daha fazla göster" ile sonrakileri ekler.
 * Süzgeç/arama (`deps`) değişince ya da repo veri değişti deyince baştan, o ana kadar yüklenen kadar yükler.
 */
export function useSayfali<T>(getir: (p: Page) => Promise<T[]>, deps: unknown[]) {
  const [satirlar, setSatirlar] = useState<T[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [dahaVar, setDahaVar] = useState(false);
  const [hata, setHata] = useState<unknown>(null);
  const adet = useRef(SAYFA_BOYU);
  const kosu = useRef(0);
  const getirRef = useRef(getir);
  getirRef.current = getir;

  const yukle = (limit: number) => {
    const id = ++kosu.current;
    setYukleniyor(true);
    getirRef
      .current({ limit, offset: 0 })
      .then((r) => {
        if (id !== kosu.current) return;
        setSatirlar(r);
        setDahaVar(r.length === limit);
        setHata(null);
      })
      .catch((e) => {
        console.error(e);
        if (id === kosu.current) setHata(e);
      })
      .finally(() => id === kosu.current && setYukleniyor(false));
  };

  useEffect(() => {
    adet.current = SAYFA_BOYU;
    yukle(SAYFA_BOYU);
    return repo.subscribe(() => yukle(Math.min(adet.current, 200)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  /** Sonraki sayfayı ekler (kayıt sırası kararlı olduğu için kesişme olmaz) */
  const dahaFazla = () => {
    const id = ++kosu.current;
    const offset = satirlar.length;
    setYukleniyor(true);
    getirRef
      .current({ limit: SAYFA_BOYU, offset })
      .then((r) => {
        if (id !== kosu.current) return;
        setSatirlar((once) => [...once, ...r]);
        adet.current = offset + r.length;
        setDahaVar(r.length === SAYFA_BOYU);
      })
      .catch((e) => {
        console.error(e);
        if (id === kosu.current) setHata(e);
      })
      .finally(() => id === kosu.current && setYukleniyor(false));
  };

  return { satirlar, yukleniyor, dahaVar, dahaFazla, hata };
}
