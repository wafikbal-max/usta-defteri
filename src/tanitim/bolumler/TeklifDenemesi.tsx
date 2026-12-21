import { useEffect, useRef, useState } from 'react';
import { totals } from '../../domain/money';
import { formatMoney } from '../../lib/format';
import { Plate } from '../../ui/Plate';
import { hareketAzaltilsinMi } from '../hareket';
import { ORNEK_ARAC, ORNEK_TEKLIF } from '../icerik';
import { Carpi, Tik } from '../simgeler';
import { TelefonMaketi } from './Maketler';
import t from '../tanitim.module.css';
import s from './teklif.module.css';

const toplam = formatMoney(totals(ORNEK_TEKLIF).gross);
const kalemFiyatlari = ORNEK_TEKLIF.map((k) => ({ ...k, fiyat: formatMoney(totals([k]).gross) }));
const saatYaz = (d: Date) => new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(d);

type Karar = { tur: 'onay' | 'red'; saat: string };

/**
 * Ziyaretçi örnek teklifi müşteri gibi onaylar; kararı yandaki iş emrine damga olarak düşer.
 * Gerçek takip ekranıyla aynı akış: teklif bütün olarak onaylanır ya da onaylanmaz, onay için kutu
 * işaretlenir. Ağ isteği yok; toplam domain'deki totals() ile.
 */
export function TeklifDenemesi() {
  const [kabul, setKabul] = useState(false);
  const [karar, setKarar] = useState<Karar | null>(null);
  const sonucRef = useRef<HTMLDivElement>(null);

  const isEmriRef = useRef<HTMLElement>(null);

  // Basılan düğme ekrandan kalkar: klavye odağı sonuca geçsin. Telefonda damga ekranın altında kalmasın.
  useEffect(() => {
    if (!karar) return;
    sonucRef.current?.focus({ preventScroll: true });
    isEmriRef.current?.scrollIntoView?.({ block: 'nearest', behavior: hareketAzaltilsinMi() ? 'auto' : 'smooth' });
  }, [karar]);

  const kararVer = (tur: Karar['tur']) => setKarar({ tur, saat: saatYaz(new Date()) });
  const bastanAl = () => {
    setKabul(false);
    setKarar(null);
  };

  return (
    <section id="dene" className={`${t.bolum} ${s.deneme}`} aria-labelledby="teklif-baslik">
      <div className={`${t.kap} ${s.duzen}`}>
        <div className={s.metin}>
          <h2 id="teklif-baslik" className={t.bolumBaslik}>Teklifi kendiniz onaylayın</h2>
          <p className={t.bolumAlt}>Müşterinizin telefonu elinizde. Onaylayın, dükkândaki iş emrine ne olduğuna bakın.</p>
        </div>

        <TelefonMaketi etiket="Örnek teklif ekranı (deneyebilirsiniz)" adres="wafextr.xyz/takip/…" className={s.telefon}>
          {karar ? (
            <div ref={sonucRef} tabIndex={-1} className={s.sonuc} role="status">
              <span className={s.sonucDaire} data-tur={karar.tur}>
                {karar.tur === 'onay' ? <Tik boyut={52} /> : <Carpi boyut={52} />}
              </span>
              <strong>{karar.tur === 'onay' ? 'Onaylandı' : 'Onaylanmadı'}</strong>
              <span>{karar.tur === 'onay' ? 'Usta onayınızı gördü.' : 'Servis kararınızı görecek ve sizinle iletişime geçecek.'}</span>
              <button type="button" className={s.ikincilDugme} onClick={bastanAl}>Baştan al</button>
            </div>
          ) : (
            <div className={s.teklif}>
              <strong className={s.baslik}>Onayınız bekleniyor</strong>
              <ul className={s.kalemler}>
                {kalemFiyatlari.map((k) => <li key={k.id}><span>{k.ad}</span><span>{k.fiyat}</span></li>)}
              </ul>
              <div className={s.toplam}>
                <span>Toplam (KDV dahil)</span>
                <strong data-testid="teklif-toplam">{toplam}</strong>
              </div>
              <label className={s.kabul}>
                <input type="checkbox" checked={kabul} onChange={(e) => setKabul(e.target.checked)} />
                <span>Yukarıdaki işlemleri ve {toplam} toplam tutarı onaylıyorum.</span>
              </label>
              <button type="button" className={s.onay} disabled={!kabul} onClick={() => kararVer('onay')}>Onaylıyorum</button>
              <button type="button" className={s.ikincilDugme} onClick={() => kararVer('red')}>Onaylamıyorum</button>
            </div>
          )}
        </TelefonMaketi>

        <figure ref={isEmriRef} className={s.isEmri} aria-label="Dükkândaki örnek iş emri">
          <figcaption>Dükkândaki iş emri</figcaption>
          <Plate plate={ORNEK_ARAC.plaka} size="lg" />
          <p>{ORNEK_ARAC.model}, {ORNEK_ARAC.sikayet.toLocaleLowerCase('tr-TR')}</p>
          {karar ? (
            <div className={s.damga} data-tur={karar.tur}>
              {karar.tur === 'onay' ? 'Müşteri onayladı' : 'Müşteri onaylamadı'}
              <span>Bugün {karar.saat}</span>
            </div>
          ) : (
            <div className={s.bekliyor}>Müşterinin onayı bekleniyor</div>
          )}
        </figure>
      </div>
    </section>
  );
}
