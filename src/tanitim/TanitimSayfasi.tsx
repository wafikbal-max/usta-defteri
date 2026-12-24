import '@fontsource/saira-condensed/latin-800.css';
import '@fontsource/saira-condensed/latin-ext-800.css';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AcilisSahnesi } from './bolumler/AcilisSahnesi';
import { ArabaYan } from './bolumler/Cizimler';
import { DemoCekmecesi } from './bolumler/DemoCekmecesi';
import { Gecis } from './bolumler/Gecis';
import { GunHikayesi } from './bolumler/GunHikayesi';
import { Pano } from './bolumler/Pano';
import { SikSorulanlar } from './bolumler/SikSorulanlar';
import { TeklifDenemesi } from './bolumler/TeklifDenemesi';
import { KAPANIS } from './icerik';
import { demoWhatsAppLinki, ILETISIM, type Iletisim, telefonLinki } from './iletisim';
import s from './tanitim.module.css';

/** wafextr.xyz'yi giriş yapmadan açan web ziyaretçisine wafmobil'in tanıtımı. */
export function TanitimSayfasi({ iletisim = ILETISIM }: { iletisim?: Iletisim }) {
  const git = useNavigate();
  const [demoAcik, setDemoAcik] = useState(false);
  const demoIste = () => setDemoAcik(true);
  const whatsapp = demoWhatsAppLinki(iletisim);
  const telefon = telefonLinki(iletisim);

  return (
    <div className={s.sayfa}>
      <a className={s.atla} href="#icerik">İçeriğe geç</a>
      <header className={s.ust}>
        <div className={s.kap}>
          <img className={s.logo} src="/tanitim/wafmobil-yatay.svg" alt="wafmobil" width="156" height="44" />
          <nav className={s.gezinti} aria-label="Sayfa bölümleri">
            <a href="#ozellikler">Neler var</a>
            <a href="#gun-hikayesi">Nasıl çalışır</a>
            <a href="#dene">Deneyin</a>
            <a href="#sss">Sorular</a>
          </nav>
          <button type="button" className={s.girisDugmesi} onClick={() => git('/giris')}>Usta girişi</button>
          <button type="button" className={`${s.girisDugmesi} ${s.ustDemo}`} onClick={demoIste}>Demo isteyin</button>
          <Link className={s.demoDugmesi} to="/ucretsiz-dene">14 gün ücretsiz deneyin</Link>
        </div>
      </header>

      <main id="icerik">
        <AcilisSahnesi demoIste={demoIste} />
        <Pano />
        <GunHikayesi />
        <TeklifDenemesi />
        <Gecis />
        <SikSorulanlar />

        <section className={s.kapanis} aria-labelledby="kapanis-baslik">
          <div className={s.kap}>
            <h2 id="kapanis-baslik" className={s.kapanisBaslik}>{KAPANIS.baslik}</h2>
            <div className={s.kapanisEylem}>
              <Link className={`${s.dugme} ${s.amber}`} to="/ucretsiz-dene">14 gün ücretsiz deneyin</Link>
              <button type="button" className={`${s.dugme} ${s.cizgili}`} onClick={demoIste}>Demo isteyin</button>
              <button type="button" className={`${s.dugme} ${s.cizgili}`} onClick={() => git('/giris')}>
                Hesabım var, giriş yap
              </button>
            </div>
            <svg className={s.kapanisAraba} viewBox="0 0 420 142" aria-hidden="true" focusable="false"><ArabaYan /></svg>
          </div>
          <div className={s.serit} aria-hidden="true" />
        </section>
      </main>

      <footer className={s.alt}>
        <div className={s.kap}>
          <small>© {new Date().getFullYear()} {iletisim.sirketAdi}. Ekranlardaki isimler ve tutarlar örnektir.</small>
          <span className={s.iletisim}>
            <Link to="/gizlilik">Gizlilik</Link>
            {whatsapp && <a href={whatsapp}>WhatsApp</a>}
            {telefon && <a href={telefon}>+{iletisim.telefon}</a>}
            {iletisim.eposta && <a href={`mailto:${iletisim.eposta}`}>{iletisim.eposta}</a>}
          </span>
        </div>
      </footer>
      <DemoCekmecesi acik={demoAcik} kapat={() => setDemoAcik(false)} />
    </div>
  );
}

export default TanitimSayfasi;
