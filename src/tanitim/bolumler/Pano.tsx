import type { ReactNode } from 'react';
import { totals } from '../../domain/money';
import { formatMoney } from '../../lib/format';
import { Plate } from '../../ui/Plate';
import { ORNEK_ARAC, ORNEK_PANO, ORNEK_TEKLIF, OZELLIKLER, type PanoParcasi } from '../icerik';
import t from '../tanitim.module.css';
import s from './pano.module.css';

const SIRA: PanoParcasi[] = ['isEmri', 'veresiye', 'kasa', 'stok', 'randevu'];

/** Takım panosu: dükkânın beş defteri asılı duruyor; altında kısa liste ve "Yakında" olanlar. */
export function Pano() {
  const digerleri = OZELLIKLER.filter((o) => o.durum === 'hazir' && !o.parca);
  const yakinda = OZELLIKLER.filter((o) => o.durum === 'yakinda');
  return (
    <section id="ozellikler" className={`${t.bolum} ${s.pano}`} aria-labelledby="ozellik-baslik">
      <div className={t.kap}>
        <h2 id="ozellik-baslik" className={t.bolumBaslik}>Dükkânın bütün defteri tek yerde</h2>

        <ul className={s.parcalar}>
          {SIRA.map((parca) => {
            const o = OZELLIKLER.find((x) => x.parca === parca)!;
            return (
              <li key={parca} className={s[parca]}>
                <h3>{o.baslik}</h3>
                <p>{o.metin}</p>
                {ORNEKLER[parca]}
              </li>
            );
          })}
        </ul>

        <div className={s.listeler}>
          <div>
            <h3 className={s.listeBaslik}>Bunlar da var</h3>
            <ul className={s.liste}>
              {digerleri.map((o) => <li key={o.baslik}><strong>{o.baslik}</strong>{o.metin}</li>)}
            </ul>
          </div>
          <div>
            <h3 className={s.listeBaslik}>Yolda, henüz yok</h3>
            <ul className={s.liste}>
              {yakinda.map((o) => (
                <li key={o.baslik}><strong>{o.baslik} <span className={s.etiket}>Yakında</span></strong>{o.metin}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

const { veresiye, kasa, stok, randevu } = ORNEK_PANO;

/** Her defterin küçük örnek ekranı (uydurma veri) */
const ORNEKLER: Record<PanoParcasi, ReactNode> = {
  isEmri: (
    <div className={s.fis}>
      <div className={s.fisArac}><Plate plate={ORNEK_ARAC.plaka} size="md" /><span>{ORNEK_ARAC.model}</span></div>
      <ul>
        {ORNEK_TEKLIF.map((k) => (
          <li key={k.id}><span>{k.ad}</span><span>{formatMoney(totals([k]).gross)}</span></li>
        ))}
      </ul>
      <div className={s.fisToplam}><span>Toplam, KDV dahil</span><strong>{formatMoney(totals(ORNEK_TEKLIF).gross)}</strong></div>
    </div>
  ),
  veresiye: (
    <ul className={s.defter}>
      {veresiye.map((v) => (
        <li key={v.ad}><span>{v.ad}<small>{v.tarih}</small></span><strong>{formatMoney(v.borc)}</strong></li>
      ))}
    </ul>
  ),
  kasa: (
    <div className={s.kasaKutusu}>
      <span>Kasada kalan</span>
      <strong>{formatMoney(kasa.kalan)}</strong>
      <div><span>Giren {formatMoney(kasa.giren)}</span><span>Çıkan {formatMoney(kasa.cikan)}</span></div>
    </div>
  ),
  stok: (
    <ul className={s.raf}>
      {stok.map((x) => (
        <li key={x.ad} data-az={x.az}><strong>{x.adet}</strong><span>{x.ad}</span>{x.az && <em>Azaldı</em>}</li>
      ))}
    </ul>
  ),
  randevu: (
    <div className={s.takvim}>
      <span className={s.ay}>{randevu.ay}</span>
      <strong>{randevu.gun}</strong>
      <span>{randevu.aralik}</span>
      <span>{randevu.is}</span>
    </div>
  ),
};
