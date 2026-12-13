import { useState } from 'react';
import { totals } from '../../domain/money';
import { formatMoney } from '../../lib/format';
import { Plate } from '../../ui/Plate';
import { ORNEK_ARAC, ORNEK_TEKLIF } from '../icerik';
import { ElOku, Tik } from '../simgeler';
import { TelefonMaketi } from './Maketler';
import t from '../tanitim.module.css';
import s from './teklif.module.css';

const toplam = formatMoney(totals(ORNEK_TEKLIF).gross);
const kalemFiyatlari = ORNEK_TEKLIF.map((k) => ({ ...k, fiyat: formatMoney(totals([k]).gross) }));

/**
 * Ziyaretçi örnek teklifi müşteri gibi onaylar. Gerçek takip ekranıyla aynı akış: teklif bütün olarak
 * onaylanır ya da onaylanmaz, onay için kutu işaretlenir. Ağ isteği yok; toplam domain'deki totals() ile.
 */
export function TeklifDenemesi() {
  const [kabul, setKabul] = useState(false);
  const [karar, setKarar] = useState<'onay' | 'red' | null>(null);

  const bastanAl = () => {
    setKabul(false);
    setKarar(null);
  };

  return (
    <section id="dene" className={`${t.bolum} ${s.deneme}`} aria-labelledby="teklif-baslik">
      <div className={s.metin}>
        <h2 id="teklif-baslik" className={t.bolumBaslik}>Teklifi kendiniz onaylayın</h2>
        <p className={t.bolumAlt}>
          Müşteriniz teklifi böyle görür: her kalem fiyatıyla, toplam KDV dahil. Onayladığında kararı sizin ekranınıza
          düşer, araç serviste görünür. Telefonla tek tek fiyat okumak yok.
        </p>
        <ul className={s.maddeler}>
          <li><Tik /> Fiyatlar KDV dahil, kalem kalem yazılı</li>
          <li><Tik /> Onaylanmayan teklif silinmez, iş emrinde kayıtlı kalır</li>
          <li><Tik /> Kararın tarihi ve saati iş emrine yazılır</li>
        </ul>
        <p className={`${t.not} ${s.not}`}>Deneyin, bir şey olmaz <ElOku /></p>
      </div>

      <TelefonMaketi etiket="Örnek teklif ekranı (deneyebilirsiniz)" adres="wafextr.xyz/takip/…" className={s.telefon}>
        {karar ? (
          <div className={s.sonuc} role="status">
            <span className={`${s.sonucDaire} ${karar === 'red' ? s.sonucRed : ''}`}>
              {karar === 'onay' ? <Tik boyut={36} /> : <Carpi />}
            </span>
            <strong>{karar === 'onay' ? 'Onaylandı' : 'Onaylanmadı'}</strong>
            <span>
              {karar === 'onay'
                ? `${toplam} tutarındaki teklif onaylandı.`
                : 'Servis kararınızı görecek ve sizinle iletişime geçecek.'}
            </span>
            <span className={s.ustaNotu}>Karar usta ekranına düştü.</span>
            <button type="button" className={s.ikincilDugme} onClick={bastanAl}>Baştan al</button>
          </div>
        ) : (
          <div className={s.teklif}>
            <div className={s.arac}>
              <Plate plate={ORNEK_ARAC.plaka} size="sm" />
              <span>{ORNEK_ARAC.model}</span>
            </div>
            <strong className={s.baslik}>Onayınız bekleniyor</strong>
            <ul className={s.kalemler}>
              {kalemFiyatlari.map((k) => (
                <li key={k.id} className={s.kalem}>
                  <span className={s.kalemAd}>{k.ad}</span>
                  <span className={s.kalemFiyat}>{k.fiyat}</span>
                </li>
              ))}
            </ul>
            <div className={s.toplam}>
              <span>Toplam (KDV dahil)</span>
              <strong data-testid="teklif-toplam">{toplam}</strong>
            </div>
            <label className={s.kabul}>
              <input type="checkbox" checked={kabul} onChange={(e) => setKabul(e.target.checked)} />
              <span>Yukarıdaki işlemleri ve {toplam} toplam tutarı onaylıyorum.</span>
            </label>
            <div className={s.kararlar}>
              <button type="button" className={s.onay} disabled={!kabul} onClick={() => setKarar('onay')}>
                Onaylıyorum
              </button>
              <button type="button" className={s.ikincilDugme} onClick={() => setKarar('red')}>
                Onaylamıyorum
              </button>
            </div>
          </div>
        )}
      </TelefonMaketi>
    </section>
  );
}

function Carpi() {
  return (
    <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M7 7l10 10M17 7L7 17" />
    </svg>
  );
}
