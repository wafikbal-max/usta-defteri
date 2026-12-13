import { KARSILASTIRMA } from '../icerik';
import { Tik } from '../simgeler';
import t from '../tanitim.module.css';
import s from './bolumler.module.css';

/** Kâğıt defterin dertleri ve karşılıkları: solda el yazısı, sağda çözüm. */
export function Karsilastirma() {
  return (
    <section className={t.bolum} aria-labelledby="karsilastirma-baslik">
      <h2 id="karsilastirma-baslik" className={t.bolumBaslik}>Kâğıt defter mi, Usta Defteri mi?</h2>
      <div className={s.karsilastirma}>
        <div className={s.kBasliklar} aria-hidden="true">
          <span>Kâğıt defterde</span>
          <span>Usta Defteri’nde</span>
        </div>
        <ul className={s.kListe}>
          {KARSILASTIRMA.map((k) => (
            <li key={k.defter} className={s.kSatir}>
              <p className={`${t.elYazisi} ${s.defter}`}><span className={s.gizli}>Kâğıt defterde: </span>{k.defter}</p>
              <p className={s.cozum}>
                <span className={s.cozumSimge}><Tik /></span>
                <span><span className={s.gizli}>Usta Defteri’nde: </span>{k.usta}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
