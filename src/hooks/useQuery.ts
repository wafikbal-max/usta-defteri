import { useEffect, useRef, useState } from 'react';
import { repo } from '../data/repo';

/**
 * Repo'dan veri okur ve veri değiştikçe kendini yeniler.
 *
 *   const { data } = useQuery(() => repo.getWorkOrderDetail(id), [id]);
 *
 * Repo bir kayıt yazdığında subscribe ile haber verir; bu kanca da
 * sorguyu yeniden çalıştırır. Bileşen veritabanını hiç bilmez.
 */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  // Eski sorgunun sonucu yenisinin üstüne yazmasın diye sayaç
  const runId = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let alive = true;
    const run = () => {
      const id = ++runId.current;
      fnRef
        .current()
        .then((v) => {
          if (alive && id === runId.current) {
            setData(v);
            setError(null);
          }
        })
        .catch((e) => {
          console.error(e);
          if (alive && id === runId.current) setError(e);
        })
        .finally(() => alive && id === runId.current && setLoading(false));
    };
    setLoading(true);
    run();
    const unsubscribe = repo.subscribe(run);
    return () => {
      alive = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading };
}
