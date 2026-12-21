/** Tanıtım sayfasının çizgi ikonları: 24'lük kutu, yuvarlak uç. Hepsi süs; ekran okuyucudan gizli. */
import type { ReactNode } from 'react';

function Simge({ children, boyut = 20 }: { children: ReactNode; boyut?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={boyut} height={boyut} fill="none" stroke="currentColor" strokeWidth="2.4"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const Tik = ({ boyut }: { boyut?: number }) => <Simge boyut={boyut}><path d="M5 12.5l4.2 4.2L19 7" /></Simge>;
export const Carpi = ({ boyut }: { boyut?: number }) => <Simge boyut={boyut}><path d="M7 7l10 10M17 7L7 17" /></Simge>;
export const Arti = () => <Simge boyut={26}><path d="M12 5v14M5 12h14" /></Simge>;
export const Durdur = () => <Simge><path d="M9 6v12M15 6v12" /></Simge>;
export const Oynat = () => <Simge><path d="M8 5.5v13l10-6.5z" /></Simge>;
export const Kilit = () => <Simge boyut={13}><rect x="6" y="11" width="12" height="9" rx="2" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></Simge>;
