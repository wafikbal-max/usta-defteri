/** Tanıtım sayfasının çizgi ikonları: 24'lük kutu, 1,8 kalınlık, yuvarlak uç. Hepsi süs; ekran okuyucudan gizli. */
import type { ReactNode } from 'react';

function Simge({ children, boyut = 20 }: { children: ReactNode; boyut?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={boyut} height={boyut} fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const Tik = ({ boyut }: { boyut?: number }) => <Simge boyut={boyut}><path d="M5 12.5l4.2 4.2L19 7" /></Simge>;
export const Arti = () => <Simge><path d="M12 5v14M5 12h14" /></Simge>;
export const Durdur = () => <Simge boyut={16}><path d="M9 6v12M15 6v12" /></Simge>;
export const Oynat = () => <Simge boyut={16}><path d="M8 5.5v13l10-6.5z" /></Simge>;
export const Saat = () => <Simge boyut={16}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2" /></Simge>;
export const Kilit = () => <Simge boyut={12}><rect x="6" y="11" width="12" height="9" rx="2" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></Simge>;
export const Kayit = () => <Simge><path d="M4 7h16M4 12h16M4 17h10" /></Simge>;
export const Tasi = () => <Simge><path d="M4 12h13M13 7l5 5-5 5" /></Simge>;
export const Anahtar = () => (
  <Simge><path d="M14.5 4.5a4 4 0 0 0-4.9 5.2L4 15.3V20h4.7l5.6-5.6a4 4 0 0 0 5.2-4.9l-2.7 2.7-2.9-.6-.6-2.9z" /></Simge>
);

/** El çizimi kavisli ok (kenar notlarında) */
export function ElOku({ yon = 'sag' }: { yon?: 'sag' | 'asagi' }) {
  return (
    <svg viewBox="0 0 80 48" width="72" height="44" fill="none" stroke="currentColor" strokeWidth="2.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"
      style={yon === 'asagi' ? { transform: 'rotate(70deg)' } : undefined}>
      <path d="M4 38c14-2 30-10 42-24 4-5 9-8 14-9" />
      <path d="M50 4l11 1-5 10" />
    </svg>
  );
}
