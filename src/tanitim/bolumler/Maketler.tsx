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
      <span className={s.centik} aria-hidden="true" />
      {adres && (
        <div className={s.adresCubugu} aria-hidden="true">
          <Kilit /> {adres}
        </div>
      )}
      <div className={s.ekran}>{children}</div>
    </figure>
  );
}
