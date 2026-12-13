import { useNavigate } from 'react-router-dom';
import { Button, WhatsAppIcon } from '../ui/Button';
import dugme from '../ui/Button.module.css';
import { demoWhatsAppLinki, ILETISIM, type Iletisim, telefonLinki } from './iletisim';
import { TakipMaketi } from './TakipMaketi';
import s from './tanitim.module.css';

const ozellikler = [
  ['İş emri ve teklif', 'Yapılacak işleri yazın, teklifi müşterinizin onayına gönderin.'],
  ['Veresiye ve kasa', 'Kimden ne kadar alacağınız olduğunu ve günün tahsilatını görün.'],
  ['Stok ve parçacı', 'Raftaki parçaları ve parçacılara olan borcunuzu takip edin.'],
  ['Müşteri uygulaması', 'Müşteriniz aracını takip etsin, randevu alsın ve bakım hatırlatması alsın.'],
];

const adimlar = [
  ['Görüşelim', 'Dükkânınızın işleyişini konuşalım, uygulamayı birlikte deneyelim.'],
  ['Eski kayıtlarınızı aktaralım', 'Progratik gibi programlardaki kayıtlarınızı Usta Defteri’ne taşıyalım.'],
  ['Kullanmaya başlayın', 'İlk iş emrinizi açın ve takip bağlantısını müşterinizle paylaşın.'],
];

export function TanitimSayfasi({ iletisim = ILETISIM }: { iletisim?: Iletisim }) {
  const git = useNavigate();
  const demo = demoWhatsAppLinki(iletisim);
  const telefon = telefonLinki(iletisim);

  return (
    <div className={s.sayfa}>
      <header className={s.serit}>
        <strong className={s.marka}><img src="/icon.svg" alt="" /> Usta Defteri</strong>
        <Button variant="primary" onClick={() => git('/giris')}>Usta girişi</Button>
      </header>
      <main>
        <section className={s.giris}>
          <h1>Dükkânınızın defteri, <span>müşterinize kendi uygulamanız</span></h1>
          <p>İş emri, veresiye, stok ve kasa tek yerde. Müşteriniz arabasının durumunu telefonundan görür.</p>
          {demo && (
            <a className={`${dugme.btn} ${dugme.whatsapp} ${s.demo}`} href={demo}>
              <WhatsAppIcon /> Demo isteyin
            </a>
          )}
        </section>
        <section>
          <h2>Neler yapabilirsiniz</h2>
          <div className={s.kartlar}>
            {ozellikler.map(([baslik, metin]) => (
              <article key={baslik}><h3>{baslik}</h3><p>{metin}</p></article>
            ))}
          </div>
        </section>
        <section className={s.takip}>
          <div>
            <h2>Müşteriniz arabasını takip eder</h2>
            <p>Gönderdiğiniz bağlantıyı açan müşteriniz, tamirin hangi aşamada olduğunu telefonundan görür.</p>
          </div>
          <TakipMaketi />
        </section>
        <section>
          <h2>Nasıl başlanır</h2>
          <ol className={s.adimlar}>
            {adimlar.map(([baslik, metin]) => (
              <li key={baslik}><h3>{baslik}</h3><p>{metin}</p></li>
            ))}
          </ol>
        </section>
      </main>
      <footer className={s.serit}>
        <small>© {new Date().getFullYear()} {iletisim.sirketAdi}</small>
        {demo && <a href={demo}>WhatsApp</a>}
        {telefon && <a href={telefon}>+{iletisim.telefon}</a>}
        {iletisim.eposta && <a href={`mailto:${iletisim.eposta}`}>{iletisim.eposta}</a>}
      </footer>
    </div>
  );
}

export default TanitimSayfasi;
