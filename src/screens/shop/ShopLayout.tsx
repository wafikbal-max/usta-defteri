import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useYetki } from '../../giris/yetki';
import { Screen } from '../../ui/Layout';
import s from './shop.module.css';

const SUBTABS = [
  { to: '/dukkan/kasa', label: 'Kasa', kasa: true },
  { to: '/dukkan/stok', label: 'Stok' },
  { to: '/dukkan/parcacilar', label: 'Parçacılar' },
];

/** Dükkan sekmesinin iskeleti: başlık + üstte Kasa / Stok / Parçacılar alt sekmeleri */
export function ShopLayout({ action, children }: { action?: ReactNode; children: ReactNode }) {
  const { kasaGorur } = useYetki();
  const sekmeler = SUBTABS.filter((t) => kasaGorur || !('kasa' in t));
  return (
    <Screen title="Dükkan" action={action}>
      <nav className={s.subtabs} aria-label="Dükkan bölümleri">
        {sekmeler.map((t) => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => (isActive ? s.subtabOn : s.subtab)}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      {children}
    </Screen>
  );
}
