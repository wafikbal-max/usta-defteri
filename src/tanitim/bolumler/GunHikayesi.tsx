import { Plate } from '../../ui/Plate';
import { useGorundu } from '../hareket';
import { HIKAYE, ORNEK_ARAC } from '../icerik';
import t from '../tanitim.module.css';
import s from './hikaye.module.css';

/** Örnek bir aracın dükkândaki günü: her adımda ustanın yaptığı ve müşterinin gördüğü yan yana. */
export function GunHikayesi() {
  return (
    <section id="gun-hikayesi" className={t.bolum} aria-labelledby="hikaye-baslik">
      <div className={s.giris}>
        <h2 id="hikaye-baslik" className={t.bolumBaslik}>Bir araç, bir gün</h2>
        <p className={t.bolumAlt}>
          Sabah bir araç geliyor: <Plate plate={ORNEK_ARAC.plaka} size="sm" /> {ORNEK_ARAC.model}, ön frenden ses var.
          Akşama kadar neler oluyor, iki taraftan bakalım.
        </p>
      </div>
      <div className={s.basliklar} aria-hidden="true">
        <span />
        <span>Usta ne yapar</span>
        <span>Müşteri ne görür</span>
      </div>
      <ol className={s.liste}>
        {HIKAYE.map((a) => (
          <Adim key={a.adim} {...a} />
        ))}
      </ol>
    </section>
  );
}

function Adim({ saat, adim, usta, musteri }: (typeof HIKAYE)[number]) {
  const [ref, gorundu] = useGorundu<HTMLLIElement>();
  return (
    <li ref={ref} className={s.adim} data-gorundu={gorundu}>
      <div className={s.zaman}>
        <span className={`${t.elYazisi} ${s.saat}`}>{saat}</span>
        <span className={s.nokta} aria-hidden="true" />
      </div>
      <div className={s.usta}>
        <h3 className={s.adimBaslik}>{adim}</h3>
        <p><span className={s.gizliEtiket}>Usta: </span>{usta}</p>
      </div>
      <p className={s.musteri}><span className={s.gizliEtiket}>Müşteri: </span>{musteri}</p>
    </li>
  );
}
