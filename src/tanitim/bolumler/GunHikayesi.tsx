import { Plate } from '../../ui/Plate';
import { useGorundu } from '../hareket';
import { HIKAYE, ORNEK_ARAC } from '../icerik';
import { ArabaUst } from './Cizimler';
import t from '../tanitim.module.css';
import s from './hikaye.module.css';

/**
 * Bir aracın dükkândaki günü, yol üstünde. Yolun bir yanı usta, öbür yanı müşteri.
 * Araç ekranın ortasında asılı kalır (position: sticky); sayfa kaydıkça yolda ilerler.
 */
export function GunHikayesi() {
  return (
    <section id="gun-hikayesi" className={`${t.bolum} ${s.hikaye}`} aria-labelledby="hikaye-baslik">
      <div className={t.kap}>
        <div className={s.giris}>
          <h2 id="hikaye-baslik" className={t.bolumBaslik}>Bir araç, bir gün</h2>
          <Plate plate={ORNEK_ARAC.plaka} size="lg" />
        </div>
        <div className={s.yolAlani}>
          <div className={s.yol} aria-hidden="true"><ArabaUst className={s.araba} /></div>
          <ol className={s.liste}>
            {HIKAYE.map((a) => <Adim key={a.adim} {...a} />)}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Adim({ saat, adim, usta, musteri }: (typeof HIKAYE)[number]) {
  const [ref, gorundu] = useGorundu<HTMLLIElement>();
  return (
    <li ref={ref} className={s.adim} data-gorundu={gorundu}>
      <time className={s.saat}>{saat}</time>
      <div className={s.usta}>
        <h3>{adim}</h3>
        <p><span className={s.kim}>Siz: </span>{usta}</p>
      </div>
      <p className={s.musteri}><span className={s.kim}>Müşteriniz: </span>{musteri}</p>
    </li>
  );
}
