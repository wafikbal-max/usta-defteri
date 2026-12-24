import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { totals } from '../../domain/money';
import { formatMoney } from '../../lib/format';
import { WhatsAppIcon } from '../../ui/Button';
import { Plate } from '../../ui/Plate';
import { useEkranda, useHareketAzalt } from '../hareket';
import { ACILIS, ORNEK_ARAC, ORNEK_TEKLIF } from '../icerik';
import { Durdur, Oynat, Tik } from '../simgeler';
import { ArabaYan } from './Cizimler';
import { TelefonMaketi } from './Maketler';
import t from '../tanitim.module.css';
import s from './acilis.module.css';

const KARELER = ['gonder', 'mesaj', 'onay', 'yesil'] as const;
const ADIMLAR = ['Teklifi yazarsınız', 'WhatsApp’tan link gider', 'Müşteri onaylar', 'Araç lifte kalkar'];
const SURE = 2800; // her karenin ekranda kaldığı süre (ms)
const toplam = formatMoney(totals(ORNEK_TEKLIF).gross);
const kalemFiyatlari = ORNEK_TEKLIF.map((k) => ({ ...k, fiyat: formatMoney(totals([k]).gross) }));

/**
 * Sayfanın açılışı: dev başlık, altında dükkân (liftteki araç ve iş emri) ile müşterinin telefonu.
 * Dört karelik döngü: teklif yazılır → WhatsApp'a link düşer → müşteri onaylar → araç lifte kalkar.
 * Hareket azaltılmışsa döngü yoktur, son kare durağan gösterilir.
 */
export function AcilisSahnesi({ demoIste }: { demoIste: () => void }) {
  const sakin = useHareketAzalt();
  const [sahneRef, ekranda] = useEkranda<HTMLDivElement>();
  const [secilenKare, setKare] = useState<number | null>(null);
  const [durdu, setDurdu] = useState(false);

  // Hareket azaltılmışsa (sonradan açılsa da) son kare; kullanıcı adımlara basarak yine gezebilir
  useEffect(() => {
    if (sakin) setKare(null);
  }, [sakin]);
  const kare = secilenKare ?? (sakin ? 3 : 0);

  // Döngü yalnız sahne ekrandayken, sekme öndeyken ve kullanıcı durdurmadıysa döner
  const donuyor = !sakin && !durdu && ekranda;
  useEffect(() => {
    if (!donuyor) return;
    const id = window.setInterval(() => setKare((k) => ((k ?? 0) + 1) % KARELER.length), SURE);
    return () => window.clearInterval(id);
  }, [donuyor]);

  const onaylandi = kare === 3;
  const durum = kare === 0 ? 'Teklif hazır' : onaylandi ? 'Onaylandı' : 'Onay bekliyor';

  return (
    <section className={s.acilis} aria-labelledby="acilis-baslik">
      <div className={t.kap}>
        <h1 id="acilis-baslik" className={s.baslik}>
          <span>{ACILIS.baslik[0]}</span> <span>{ACILIS.baslik[1]}</span>
        </h1>

        <div ref={sahneRef} className={s.sahne} data-kare={KARELER[kare]}>
          <div className={s.metin}>
            <p>{ACILIS.metin}</p>
            <div className={s.eylem}>
              <Link className={`${t.dugme} ${t.lacivert}`} to="/ucretsiz-dene">14 gün ücretsiz deneyin</Link>
              <button type="button" className={`${t.dugme} ${t.cerceve}`} onClick={demoIste}>Demo isteyin</button>
              <a className={`${t.dugme} ${t.cerceve}`} href="#dene">Müşteri gibi deneyin</a>
            </div>
            <p className={s.not}>{ACILIS.not}</p>
          </div>

          <figure className={s.dukkan} aria-label="Örnek dükkân: liftteki araç ve iş emri">
            <div className={s.fis}>
              <div className={s.fisUst}>
                <Plate plate={ORNEK_ARAC.plaka} size="sm" />
                <span className={s.durum}>{onaylandi && <Tik boyut={16} />}{durum}</span>
              </div>
              <div className={s.fisAlt}>
                <span>{ORNEK_ARAC.sikayet}</span>
                <strong>{toplam}</strong>
              </div>
            </div>
            <svg viewBox="0 0 500 380" className={s.lift} aria-hidden="true" focusable="false">
              <path className={s.kolon} d="M228 34 h44 v336 h-44 Z" />
              <path className={s.ray} d="M250 46 v312" />
              <path className={s.taban} d="M184 366 h132 l12 14 h-156 Z" />
              <g className={s.kalkan}>
                <path className={s.kizak} d="M220 318 h60 v46 h-60 Z" />
                <path className={s.kollar} d="M150 360 h200 M158 360 v-8 M342 360 v-8" />
                <g transform="translate(40 240)"><ArabaYan /></g>
              </g>
            </svg>
          </figure>

          <span className={s.ulak} aria-hidden="true">{kare < 2 ? <WhatsAppIcon /> : <Tik boyut={24} />}</span>

          <div className={s.telefonYeri}>
            <TelefonMaketi etiket="Örnek müşteri telefonu" className={s.telefon}>
              {/* Bütün ekranlar DOM'da; yalnız etkin olan görünür (geçiş yumuşak, metin her zaman okunur) */}
              <div className={s.ekranKatmani} data-aktif={kare <= 1} aria-hidden={kare > 1}>
                <div className={s.wpUst}><strong>Örnek Oto Servis</strong><small>WhatsApp</small></div>
                <div className={s.sohbet}>
                  <p className={`${s.balon} ${s.giden}`}>Usta merhaba, arabada durum ne?</p>
                  <p className={`${s.balon} ${s.yeniBalon}`} data-gorunur={kare >= 1}>
                    Teklifiniz hazır, bakmak için dokunun.
                    <span className={s.linkKarti}>wafextr.xyz/takip/…</span>
                  </p>
                </div>
              </div>

              <div className={s.ekranKatmani} data-aktif={kare === 2} aria-hidden={kare !== 2}>
                <div className={s.teklifEkrani}>
                  <strong className={s.teklifBaslik}>Onayınız bekleniyor</strong>
                  <ul>
                    {kalemFiyatlari.map((k) => (
                      <li key={k.id}><span>{k.ad}</span><span>{k.fiyat}</span></li>
                    ))}
                  </ul>
                  <span className={s.teklifToplam}>{toplam}</span>
                  <span className={s.onayDugmesi}>Onaylıyorum</span>
                </div>
              </div>

              <div className={s.ekranKatmani} data-aktif={kare === 3} aria-hidden={kare !== 3}>
                <div className={s.takipEkrani}>
                  <strong className={s.teklifBaslik}>Aracınızın durumu</strong>
                  <ol>
                    <li data-hal="bitti">Kabul edildi</li>
                    <li data-hal="bitti">Onayınız alındı</li>
                    <li data-hal="simdi">Serviste</li>
                    <li>Hazır</li>
                  </ol>
                </div>
              </div>
            </TelefonMaketi>
          </div>
        </div>
      </div>

      <div className={s.zemin}>
        <div className={`${t.kap} ${s.adimCubugu}`}>
          <ol className={s.adimlar}>
            {ADIMLAR.map((a, i) => (
              <li key={a}>
                <button type="button" aria-current={kare === i ? 'step' : undefined}
                  onClick={() => { setKare(i); setDurdu(true); }}>
                  {a}
                </button>
              </li>
            ))}
          </ol>
          {!sakin && (
            <button type="button" className={s.oynat} onClick={() => setDurdu((d) => !d)}
              aria-label={durdu ? 'Canlandırmayı oynat' : 'Canlandırmayı durdur'}>
              {durdu ? <Oynat /> : <Durdur />}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
