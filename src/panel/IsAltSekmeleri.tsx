/** Dar ekranda "İş Emirleri" sekmesinin üstündeki alt sekmeler: İş emirleri · Talepler · Randevular (yalnız bulutta) */
import { NavLink } from 'react-router-dom';
import { useYetki } from '../giris/yetki';
import { useGenisEkran } from '../hooks/useGenisEkran';
import s from '../screens/shop/shop.module.css';
import t from './talep.module.css';
import { useRozetler } from './rozetler';

export function IsAltSekmeleri() {
  const { demo } = useYetki();
  const genis = useGenisEkran();
  const r = useRozetler();
  if (demo || genis) return null;
  const sekmeler = [
    { to: '/is-emirleri', label: 'İş emirleri', rozet: r.isEmirleri },
    { to: '/talepler', label: 'Talepler', rozet: r.talepler },
    { to: '/randevular', label: 'Randevular', rozet: r.randevular },
  ];
  return (
    <nav className={s.subtabs} aria-label="İş bölümleri">
      {sekmeler.map((x) => (
        <NavLink key={x.to} to={x.to} className={({ isActive }) => (isActive ? s.subtabOn : s.subtab)}>
          <span>
            {x.label}
            {x.rozet > 0 && <span className={t.altRozet}>{x.rozet}</span>}
          </span>
        </NavLink>
      ))}
    </nav>
  );
}
