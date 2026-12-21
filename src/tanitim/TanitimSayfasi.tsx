import '@fontsource/saira-condensed/latin-800.css';
import '@fontsource/saira-condensed/latin-ext-800.css';
import { useNavigate } from 'react-router-dom';
import { WhatsAppIcon } from '../ui/Button';
import { AcilisSahnesi } from './bolumler/AcilisSahnesi';
import { ArabaYan } from './bolumler/Cizimler';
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
  const demo = demoWhatsAppLinki(iletisim);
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
        </div>
      </header>

      <main id="icerik">
        <AcilisSahnesi demo={demo} />
        <Pano />
        <GunHikayesi />
        <TeklifDenemesi />
        <Gecis />
        <SikSorulanlar />

        <section className={s.kapanis} aria-labelledby="kapanis-baslik">
          <div className={s.kap}>
            <h2 id="kapanis-baslik" className={s.kapanisBaslik}>{demo ? KAPANIS.baslik : KAPANIS.iletisimsizBaslik}</h2>
            <div className={s.kapanisEylem}>
              {demo ? (
                <a className={`${s.dugme} ${s.amber}`} href={demo}><WhatsAppIcon /> Demo isteyin</a>
              ) : (
                <a className={`${s.dugme} ${s.amber}`} href="#dene">Teklifi onaylamayı deneyin</a>
              )}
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
            {demo && <a href={demo}>WhatsApp</a>}
            {telefon && <a href={telefon}>+{iletisim.telefon}</a>}
            {iletisim.eposta && <a href={`mailto:${iletisim.eposta}`}>{iletisim.eposta}</a>}
          </span>
        </div>
      </footer>
    </div>
  );
}

export default TanitimSayfasi;
