import { OZELLIKLER } from '../icerik';
import { Tik } from '../simgeler';
import t from '../tanitim.module.css';
import s from './bolumler.module.css';

/** Defter satırları gibi özellik listesi: bugün çalışanlar, altında "Yakında" etiketiyle yoldakiler. */
export function Ozellikler() {
  const hazir = OZELLIKLER.filter((o) => o.durum === 'hazir');
  const yakinda = OZELLIKLER.filter((o) => o.durum === 'yakinda');
  return (
    <section id="ozellikler" className={t.bolum} aria-labelledby="ozellik-baslik">
      <h2 id="ozellik-baslik" className={t.bolumBaslik}>Neler yapabilirsiniz</h2>
      <p className={t.bolumAlt}>Bugün dükkânda kullanabildikleriniz. Yolda olanları ayrıca yazdık; olmayanı var gibi göstermiyoruz.</p>
      <ul className={s.satirlar}>
        {hazir.map((o) => (
          <li key={o.baslik} className={s.satir}>
            <span className={s.satirTik}><Tik /></span>
            <span>
              <strong>{o.baslik}</strong>
              <span className={s.satirMetin}>{o.metin}</span>
            </span>
          </li>
        ))}
      </ul>

      <h3 className={s.yoldaBaslik}>Yolda olanlar</h3>
      <ul className={`${s.satirlar} ${s.yolda}`}>
        {yakinda.map((o) => (
          <li key={o.baslik} className={s.satir}>
            <span className={s.etiket}>Yakında</span>
            <span>
              <strong>{o.baslik}</strong>
              <span className={s.satirMetin}>{o.metin}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
