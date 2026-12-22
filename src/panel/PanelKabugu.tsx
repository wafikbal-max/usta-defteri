import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { repo } from '../data/repo';
import { useOturum } from '../giris/oturum';
import { usePlatformYoneticisi } from '../giris/platform';
import { panelMenusu, useYetki, type MenuOgesi } from '../giris/yetki';
import { useQuery } from '../hooks/useQuery';
import s from './panel.module.css';

/** Yolun hangi menü öğesine ait olduğu: en uzun eşleşme kazanır (/ayarlar/calisanlar → Çalışanlar) */
function aktifOge(menu: MenuOgesi[], yol: string): string | null {
  let en: { yol: string; uzunluk: number } | null = null;
  for (const o of menu) {
    for (const m of o.esles) {
      const tutar = m === '/' ? yol === '/' : yol === m || yol.startsWith(m + '/');
      if (tutar && (!en || m.length > en.uzunluk)) en = { yol: o.yol, uzunluk: m.length };
    }
  }
  return en?.yol ?? null;
}

/** Geniş ekran usta paneli: solda menü, üstte dükkân adı ve hesap düğmeleri */
export function PanelKabugu({ rozetler }: { rozetler?: Partial<Record<string, number>> }) {
  const oturum = useOturum();
  const yetki = useYetki();
  const { pathname } = useLocation();
  const { data: dukkan } = useQuery(() => repo.getShop(), []);
  const menu = panelMenusu(yetki, usePlatformYoneticisi());
  const aktif = aktifOge(menu, pathname);

  return (
    <div className={s.kabuk}>
      <aside className={s.yan}>
        <div className={s.marka}>
          <span className={s.markaAd}>{dukkan?.name ?? 'wafmobil'}</span>
          <span className={s.markaAlt}>{yetki.rol === 'sahip' ? 'Sahip' : 'Çalışan'}</span>
        </div>
        <nav aria-label="Panel menüsü" className={s.menu}>
          {menu.map((o) => {
            const rozet = rozetler?.[o.yol];
            return (
              <NavLink
                key={o.yol}
                to={o.yol}
                className={aktif === o.yol ? s.ogeAktif : s.oge}
                aria-current={aktif === o.yol ? 'page' : undefined}
              >
                <span>{o.etiket}</span>
                {rozet ? <span className={s.rozet}>{rozet}</span> : null}
              </NavLink>
            );
          })}
        </nav>
        {oturum.tur === 'usta' && (
          <div className={s.hesap}>
            {oturum.uyelikler.length > 1 && (
              <button type="button" className={s.hesapDugme} onClick={oturum.dukkanDegistir}>
                Dükkân değiştir
              </button>
            )}
            <button type="button" className={s.hesapDugme} onClick={() => void oturum.cikis()}>
              Çıkış yap
            </button>
          </div>
        )}
      </aside>
      <div className={s.icerik}>
        <Outlet />
      </div>
    </div>
  );
}
