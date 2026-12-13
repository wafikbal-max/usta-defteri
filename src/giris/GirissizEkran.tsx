import { lazy, Suspense } from 'react';
import { Capacitor } from '@capacitor/core';
import { useLocation } from 'react-router-dom';
import { GirisEkrani } from './GirisEkrani';
import { tanitimGosterilsinMi } from './tanitimKarari';

const TanitimSayfasi = lazy(() => import('../tanitim/TanitimSayfasi'));

export function GirissizEkran({ uyari, oturumVar }: { uyari?: string; oturumVar?: boolean }) {
  const yol = useLocation().pathname;
  const yerelUygulama = Capacitor.isNativePlatform();
  if (!tanitimGosterilsinMi({ yerelUygulama, yol, uyari, oturumVar })) {
    return <GirisEkrani uyari={uyari} oturumVar={oturumVar} />;
  }
  return (
    <Suspense fallback={<div />}>
      <TanitimSayfasi />
    </Suspense>
  );
}
