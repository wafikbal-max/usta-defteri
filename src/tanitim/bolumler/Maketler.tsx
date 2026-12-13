import type { ReactNode } from 'react';
import { Kilit } from '../simgeler';
import s from './maket.module.css';

/** Telefon çerçevesi. İçerik örnektir; figure etiketi ekran okuyucuya ne olduğunu söyler. */
export function TelefonMaketi({ children, etiket, adres, className }: {
  children: ReactNode;
  etiket: string;
  adres?: string;
  className?: string;
}) {
  return (
    <figure className={`${s.telefon} ${className ?? ''}`} aria-label={etiket}>
      <div className={s.telefonUst} aria-hidden="true">
        <span>9:41</span>
        <span className={s.centik} />
        <span className={s.pil} />
      </div>
      {adres && (
        <div className={s.adresCubugu} aria-hidden="true">
          <Kilit /> {adres}
        </div>
      )}
      <div className={s.ekran}>{children}</div>
    </figure>
  );
}

/** Usta panelinin sadeleştirilmiş penceresi */
export function PanelMaketi({ children, baslik, className }: { children: ReactNode; baslik: string; className?: string }) {
  return (
    <figure className={`${s.panel} ${className ?? ''}`} aria-label="Örnek usta paneli">
      <div className={s.panelUst} aria-hidden="true">
        <img src="/icon.svg" alt="" width="18" height="18" />
        <span>Usta Defteri</span>
        <span className={s.panelYol}>{baslik}</span>
      </div>
      <div className={s.panelGovde}>{children}</div>
    </figure>
  );
}
