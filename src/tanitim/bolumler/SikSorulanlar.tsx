import { SSS } from '../icerik';
import { Arti } from '../simgeler';
import t from '../tanitim.module.css';
import s from './gecis.module.css';

export function SikSorulanlar() {
  return (
    <section id="sss" className={`${t.bolum} ${s.sss}`} aria-labelledby="sss-baslik">
      <div className={t.kap}>
        <h2 id="sss-baslik" className={t.bolumBaslik}>Sık sorulanlar</h2>
        <div>
          {SSS.map((x) => (
            <details key={x.soru} className={s.soru}>
              <summary>{x.soru}<span className={s.arti}><Arti /></span></summary>
              <p>{x.cevap}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
