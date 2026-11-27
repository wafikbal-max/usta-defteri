import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';

const SORGU = '(min-width: 1024px)';

/** Web'de en az 1024 px genişlik: panel kabuğu. Capacitor'da (telefon uygulaması) her zaman false. */
export function useGenisEkran(): boolean {
  const destek = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !Capacitor.isNativePlatform();
  const [genis, setGenis] = useState(() => destek && window.matchMedia(SORGU).matches);
  useEffect(() => {
    if (!destek) return;
    const mq = window.matchMedia(SORGU);
    const degisti = () => setGenis(mq.matches);
    mq.addEventListener('change', degisti);
    return () => mq.removeEventListener('change', degisti);
  }, [destek]);
  return genis;
}
