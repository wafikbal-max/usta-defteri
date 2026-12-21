import { GECIS } from '../icerik';
import t from '../tanitim.module.css';
import s from './gecis.module.css';

export function Gecis() {
  return (
    <section className={t.bolum} aria-labelledby="gecis-baslik">
      <div className={t.kap}>
        <h2 id="gecis-baslik" className={t.bolumBaslik}>{GECIS.baslik}</h2>
        <p className={t.bolumAlt}>{GECIS.metin}</p>
        <ol className={s.adimlar}>
          {GECIS.adimlar.map((a) => (
            <li key={a.baslik}>
              <h3>{a.baslik}</h3>
              <p>{a.metin}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
