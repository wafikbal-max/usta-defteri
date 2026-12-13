import { Anahtar, Kayit, Tasi } from '../simgeler';
import t from '../tanitim.module.css';
import s from './bolumler.module.css';

const ADIMLAR = [
  { simge: <Kayit />, baslik: 'Görüşelim', metin: 'Dükkânınıza gelir, işleyişinizi dinleriz. Uygulamayı birlikte deneriz.' },
  { simge: <Tasi />, baslik: 'Kayıtlarınızı taşıyalım', metin: 'Eski programdan müşteri ve araç listenizi alır, Usta Defteri’ne aktarırız.' },
  { simge: <Anahtar />, baslik: 'Kullanmaya başlayın', metin: 'İlk iş emrini açın, takip linkini müşterinize gönderin.' },
];

export function Gecis() {
  return (
    <section className={`${t.bolum} ${s.gecis}`} aria-labelledby="gecis-baslik">
      <div className={s.gecisMetin}>
        <h2 id="gecis-baslik" className={t.bolumBaslik}>Eski programınızdan geçiş</h2>
        <p className={t.bolumAlt}>
          Kayıtlarınızı baştan yazmanız gerekmez, biz taşırız. Progratik’ten telefonu kayıtlı müşterileri ve
          araçlarını aktarabiliyoruz.
        </p>
      </div>
      <ol className={s.gecisAdimlar}>
        {ADIMLAR.map((a) => (
          <li key={a.baslik}>
            <span className={s.gecisSimge}>{a.simge}</span>
            <h3>{a.baslik}</h3>
            <p>{a.metin}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
