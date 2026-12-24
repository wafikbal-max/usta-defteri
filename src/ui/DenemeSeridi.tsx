import { denemeDurumu } from '../domain/deneme';
import { useOturum } from '../giris/oturum';
import { ILETISIM, telefonLinki, type Iletisim } from '../tanitim/iletisim';
import s from './DenemeSeridi.module.css';

/** Deneme dükkânında kalan gün (bitince uyarı). Ödeme ekranı yoktur; yalnız iletişim bağlantısı. */
export function DenemeSeridi({ iletisim = ILETISIM }: { iletisim?: Iletisim }) {
  const oturum = useOturum();
  const d = oturum.tur === 'usta' ? denemeDurumu(oturum.uyelik.denemeBitis, new Date()) : null;
  if (!d) return null;
  const telefon = telefonLinki(iletisim);
  return (
    <div className={d.bitti ? s.bitti : s.serit} role="status">
      <span>{d.bitti ? 'Deneme süreniz bitti. Kayıtlarınız duruyor.' : `Deneme: ${d.kalanGun} gün kaldı`}</span>
      {iletisim.whatsapp && <a href={`https://wa.me/${iletisim.whatsapp}`}>WhatsApp</a>}
      {telefon && <a href={telefon}>Ara</a>}
    </div>
  );
}
