import { useEffect, useState } from 'react';
import { totals } from '../../domain/money';
import { formatMoney } from '../../lib/format';
import { WhatsAppIcon } from '../../ui/Button';
import { Plate } from '../../ui/Plate';
import { useEkranda, useHareketAzalt } from '../hareket';
import { ORNEK_ARAC, ORNEK_TEKLIF } from '../icerik';
import { Durdur, ElOku, Oynat, Tik } from '../simgeler';
import { PanelMaketi, TelefonMaketi } from './Maketler';
import t from '../tanitim.module.css';
import s from './acilis.module.css';

const KARELER = ['gonder', 'mesaj', 'onay', 'yesil'] as const;
const ADIMLAR = ['Teklifi gönderirsiniz', 'WhatsApp’tan link gider', 'Müşteri onaylar', 'Ekranınızda yeşil yanar'];
const SURE = 2600; // her karenin ekranda kaldığı süre (ms)
const toplam = formatMoney(totals(ORNEK_TEKLIF).gross);
const kalemFiyatlari = ORNEK_TEKLIF.map((k) => ({ ...k, fiyat: formatMoney(totals([k]).gross) }));

/**
 * Sayfanın açılışı: solda başlık, sağda usta paneli ile müşteri telefonu.
 * Dört karelik döngü: teklif gönderilir → WhatsApp'a link düşer → müşteri onaylar → panelde yeşil.
 * Hareket azaltılmışsa döngü yoktur, son kare durağan gösterilir.
 */
export function AcilisSahnesi({ demo }: { demo: string | null }) {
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
  const durum = kare === 0 ? { metin: 'Teklif hazır', tur: s.gri } : onaylandi ? { metin: 'Onaylandı', tur: s.yesil } : { metin: 'Onay bekliyor', tur: s.amber };

  return (
    <section className={s.acilis} aria-labelledby="acilis-baslik">
      <div className={s.metin}>
        <h1 id="acilis-baslik" className={s.baslik}>
          Siz işinize bakın, <em>müşteriniz arabasını telefondan izlesin</em>
        </h1>
        <p className={s.alt}>
          İş emri, teklif, veresiye ve kasa tek defterde. Müşteriniz teklifi telefonundan onaylar, aracının ne durumda
          olduğunu sormadan görür.
        </p>
        <div className={s.eylemler}>
          {demo && (
            <a className={`${t.dugme} ${t.whatsapp}`} href={demo}>
              <WhatsAppIcon /> Demo isteyin
            </a>
          )}
          <a className={`${t.dugme} ${demo ? t.ikincil : t.birincil}`} href="#gun-hikayesi">
            Nasıl çalışır?
          </a>
        </div>
        <p className={`${t.not} ${s.kenarNotu}`}>
          Müşteri uygulama indirmez, link yeter <ElOku />
        </p>
      </div>

      <div ref={sahneRef} className={s.sahne} data-kare={KARELER[kare]}>
        <PanelMaketi baslik="İş emri 2026-0142" className={s.panel}>
          <div className={s.isBasi}>
            <Plate plate={ORNEK_ARAC.plaka} size="sm" />
            <span className={s.model}>{ORNEK_ARAC.model} · Ön frenden ses</span>
            <span className={`${s.cip} ${durum.tur}`}>{onaylandi && <Tik boyut={14} />}{durum.metin}</span>
          </div>
          <ul className={s.kalemler}>
            {kalemFiyatlari.map((k) => (
              <li key={k.id}>
                <span>{k.ad}</span>
                <span>{k.fiyat}</span>
              </li>
            ))}
          </ul>
          <div className={s.panelAlt}>
            <span>Toplam <strong>{toplam}</strong></span>
            <span className={s.gonderDugmesi} aria-hidden="true">
              <WhatsAppIcon /> Teklifi gönder
            </span>
          </div>
        </PanelMaketi>

        <TelefonMaketi etiket="Örnek müşteri telefonu" className={s.telefon}>
          {/* Bütün ekranlar DOM'da; yalnız etkin olan görünür (geçiş yumuşak, metin her zaman okunur) */}
          <div className={s.ekranKatmani} data-aktif={kare <= 1} aria-hidden={kare > 1}>
            <div className={s.wpUst}>
              <span className={s.wpAvatar} aria-hidden="true">ÖO</span>
              <span>
                <strong>Örnek Oto Servis</strong>
                <small>WhatsApp</small>
              </span>
            </div>
            <div className={s.sohbet}>
              <p className={s.balon}>Aracınız kabul edildi. Durumunu bu linkten izleyebilirsiniz.<time>08:30</time></p>
              <p className={`${s.balon} ${s.yeniBalon}`} data-gorunur={kare >= 1}>
                Teklifiniz hazır, bakmak için dokunun.
                <span className={s.linkKarti}>wafextr.xyz/takip/…</span>
                <time>10:05</time>
              </p>
            </div>
          </div>

          <div className={s.ekranKatmani} data-aktif={kare === 2} aria-hidden={kare !== 2}>
            <div className={s.teklifEkrani}>
              <Plate plate={ORNEK_ARAC.plaka} size="sm" />
              <strong className={s.teklifBaslik}>Teklif</strong>
              <ul className={s.kucukKalemler}>
                {ORNEK_TEKLIF.map((k) => (
                  <li key={k.id}><Tik boyut={14} /> {k.ad}</li>
                ))}
              </ul>
              <span className={s.teklifToplam}>{toplam}</span>
              <span className={s.onayDugmesi} aria-hidden="true">Onaylıyorum</span>
            </div>
          </div>

          <div className={s.ekranKatmani} data-aktif={kare === 3} aria-hidden={kare !== 3}>
            <div className={s.onayEkrani}>
              <span className={s.onayDaire}><Tik boyut={36} /></span>
              <strong>Onaylandı</strong>
              <span>Usta işe başlıyor. Durumu bu sayfadan izleyebilirsiniz.</span>
            </div>
          </div>
        </TelefonMaketi>
      </div>

      <div className={s.adimCubugu}>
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
    </section>
  );
}
