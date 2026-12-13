import { useNavigate } from 'react-router-dom';
import { WhatsAppIcon } from '../ui/Button';
import { AcilisSahnesi } from './bolumler/AcilisSahnesi';
import { Gecis } from './bolumler/Gecis';
import { GunHikayesi } from './bolumler/GunHikayesi';
import { Karsilastirma } from './bolumler/Karsilastirma';
import { Ozellikler } from './bolumler/Ozellikler';
import { SikSorulanlar } from './bolumler/SikSorulanlar';
import { TeklifDenemesi } from './bolumler/TeklifDenemesi';
import { KAPANIS } from './icerik';
import { demoWhatsAppLinki, ILETISIM, type Iletisim, telefonLinki } from './iletisim';
import s from './tanitim.module.css';

/** wafextr.xyz'yi giriş yapmadan açan web ziyaretçisine Usta Defteri'nin tanıtımı. */
export function TanitimSayfasi({ iletisim = ILETISIM }: { iletisim?: Iletisim }) {
  const git = useNavigate();
  const demo = demoWhatsAppLinki(iletisim);
  const telefon = telefonLinki(iletisim);

  return (
    <div className={s.sayfa}>
      <a className={s.atla} href="#icerik">İçeriğe geç</a>
      <header className={s.ust}>
        <div className={s.kap}>
          <span className={s.marka}>
            <img src="/icon.svg" alt="" width="36" height="36" />
            Usta Defteri
          </span>
          <nav className={s.gezinti} aria-label="Sayfa bölümleri">
            <a href="#gun-hikayesi">Nasıl çalışır</a>
            <a href="#dene">Deneyin</a>
            <a href="#ozellikler">Özellikler</a>
            <a href="#sss">Sorular</a>
          </nav>
          <button type="button" className={`${s.dugme} ${s.birincil} ${s.girisDugmesi}`} onClick={() => git('/giris')}>
            Usta girişi
          </button>
        </div>
      </header>

      <main id="icerik" className={s.kap}>
        <AcilisSahnesi demo={demo} />
        <GunHikayesi />
        <TeklifDenemesi />
        <Karsilastirma />
        <Ozellikler />
        <Gecis />
        <SikSorulanlar />

        <section className={s.kapanis} aria-labelledby="kapanis-baslik">
          <h2 id="kapanis-baslik" className={s.kapanisBaslik}>{KAPANIS.baslik}</h2>
          <p className={s.bolumAlt}>{KAPANIS.metin}</p>
          <div className={s.kapanisEylem}>
            {demo && (
              <a className={`${s.dugme} ${s.whatsapp}`} href={demo}>
                <WhatsAppIcon /> Demo isteyin
              </a>
            )}
            <button type="button" className={`${s.dugme} ${demo ? s.ikincil : s.birincil}`} onClick={() => git('/giris')}>
              Hesabınız varsa giriş yapın
            </button>
          </div>
        </section>
      </main>

      <footer className={s.alt}>
        <div className={s.kap}>
          <span className={s.marka}>
            <img src="/icon.svg" alt="" width="24" height="24" />
            {iletisim.sirketAdi}
          </span>
          <span className={s.iletisim}>
            {demo && <a href={demo}>WhatsApp</a>}
            {telefon && <a href={telefon}>+{iletisim.telefon}</a>}
            {iletisim.eposta && <a href={`mailto:${iletisim.eposta}`}>{iletisim.eposta}</a>}
          </span>
          <small>© {new Date().getFullYear()} {iletisim.sirketAdi}</small>
        </div>
      </footer>
    </div>
  );
}

export default TanitimSayfasi;
