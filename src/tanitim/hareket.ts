import { useEffect, useRef, useState, type RefObject } from 'react';

const AZALT = '(prefers-reduced-motion: reduce)';

/** Kullanıcı işletim sisteminde "hareketi azalt" seçtiyse true */
export function hareketAzaltilsinMi(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(AZALT).matches;
}

/** "Hareketi azalt" tercihi; sayfa açıkken değişirse de güncellenir. */
export function useHareketAzalt(): boolean {
  const [azalt, setAzalt] = useState(hareketAzaltilsinMi);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(AZALT);
    const degisti = (e: { matches: boolean }) => setAzalt(e.matches);
    mq.addEventListener?.('change', degisti);
    return () => mq.removeEventListener?.('change', degisti);
  }, []);
  return azalt;
}

/**
 * Öğe şu an ekranda ve sekme önde mi (bir kez görününce kalmaz, sürekli izler).
 * IntersectionObserver yoksa yalnız sekme durumuna bakar.
 */
export function useEkranda<T extends Element>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [kesisiyor, setKesisiyor] = useState(true);
  const [onde, setOnde] = useState(() => typeof document === 'undefined' || !document.hidden);

  useEffect(() => {
    const sekme = () => setOnde(!document.hidden);
    document.addEventListener('visibilitychange', sekme);
    const el = ref.current;
    let io: IntersectionObserver | undefined;
    if (el && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(([g]) => setKesisiyor(g?.isIntersecting ?? true));
      io.observe(el);
    }
    return () => {
      document.removeEventListener('visibilitychange', sekme);
      io?.disconnect();
    };
  }, []);

  return [ref, kesisiyor && onde];
}

/**
 * Öğe ekrana bir kez girince true olur ve öyle kalır.
 * IntersectionObserver yoksa ya da hareket azaltılmışsa baştan true: içerik hiçbir zaman gizli kalmaz.
 */
export function useGorundu<T extends Element>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [gorundu, setGorundu] = useState(() => typeof IntersectionObserver === 'undefined' || hareketAzaltilsinMi());

  useEffect(() => {
    const el = ref.current;
    if (gorundu || !el) return;
    const io = new IntersectionObserver(
      ([giris]) => {
        if (giris?.isIntersecting) {
          setGorundu(true);
          io.disconnect();
        }
      },
      // Öğenin üstü ekranın ortasına gelince (yolda ilerleyen araç da orada durur)
      { rootMargin: '0px 0px -50% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [gorundu]);

  return [ref, gorundu];
}
