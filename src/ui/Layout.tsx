import type { ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { Kurus } from '../domain/types';
import { useYetki } from '../giris/yetki';
import { formatMoney } from '../lib/format';
import s from './Layout.module.css';

/** Ekran iskeleti: üst başlık + içerik */
export function Screen({
  title,
  subtitle,
  back,
  action,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Geri butonu gösterilsin mi */
  back?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className={s.screen}>
      <header className={s.header}>
        {back && (
          <button
            className={s.back}
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            aria-label="Geri"
          >
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        )}
        <div className={s.titles}>
          <h1 className={s.title}>{title}</h1>
          {subtitle && <div className={s.subtitle}>{subtitle}</div>}
        </div>
        {action}
      </header>
      <main className={s.main}>{children}</main>
    </div>
  );
}

export function Section({ title, action, children }: { title?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={s.section}>
      {(title || action) && (
        <div className={s.sectionHead}>
          {title && <h2 className={s.sectionTitle}>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  if (onClick) {
    return (
      <button type="button" className={`${s.card} ${s.cardButton} ${className ?? ''}`} onClick={onClick}>
        {children}
      </button>
    );
  }
  return <div className={`${s.card} ${className ?? ''}`}>{children}</div>;
}

export function EmptyState({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      <div className={s.emptyTitle}>{title}</div>
      {text && <p className={s.emptyText}>{text}</p>}
      {children && <div className={s.emptyActions}>{children}</div>}
    </div>
  );
}

/** Tutar gösterimi. tone="debt" pozitif tutarı kırmızı gösterir. */
export function Money({ value, tone, className }: { value: Kurus; tone?: 'debt' | 'plain'; className?: string }) {
  const debt = tone === 'debt' && value > 0;
  return <span className={`num ${debt ? s.debt : ''} ${className ?? ''}`}>{formatMoney(value)}</span>;
}

export function Loading() {
  return <div className={s.loading}>Yükleniyor…</div>;
}

// ---------- Alt sekme çubuğu ----------

const TABS = [
  { to: '/', label: 'Araçlar', match: ['/', '/arac'], icon: <CarIcon /> },
  { to: '/is-emirleri', label: 'İş Emirleri', match: ['/is-emirleri', '/is-emri', '/talepler', '/talep', '/randevular'], icon: <ClipboardIcon /> },
  { to: '/veresiye', label: 'Veresiye', match: ['/veresiye'], icon: <BookIcon /> },
  { to: '/dukkan/kasa', label: 'Dükkan', match: ['/dukkan'], icon: <StoreIcon /> },
  { to: '/ayarlar', label: 'Ayarlar', match: ['/ayarlar'], icon: <GearIcon /> },
];

export function TabBar({ badges }: { badges?: Partial<Record<string, number>> }) {
  const { pathname } = useLocation();
  const { kasaGorur } = useYetki();
  // Kasa yetkisi yoksa Dükkan sekmesi stoğa açılır
  const tabs = TABS.map((t) => (t.to === '/dukkan/kasa' && !kasaGorur ? { ...t, to: '/dukkan/stok' } : t));
  const isActive = (match: string[]) =>
    match.some((m) => (m === '/' ? pathname === '/' : pathname === m || pathname.startsWith(m + '/')));
  return (
    <nav className={s.tabbar} aria-label="Ana menü">
      {tabs.map((t) => {
        const active = isActive(t.match);
        const badge = badges?.[t.to];
        return (
          <NavLink key={t.to} to={t.to} className={active ? s.tabOn : s.tab} aria-current={active ? 'page' : undefined}>
            <span className={s.tabIcon}>
              {t.icon}
              {badge ? <span className={s.badge}>{badge}</span> : null}
            </span>
            <span>{t.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

function CarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 17h14M5 17a2 2 0 1 1-4 0v-4l2.5-6A2 2 0 0 1 5.4 5.6h13.2a2 2 0 0 1 1.9 1.4L23 13v4a2 2 0 1 1-4 0" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
      <path d="M3 12h18" />
    </svg>
  );
}
function ClipboardIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="4" width="14" height="18" rx="2" />
      <path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3" />
    </svg>
  );
}
function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4h11a3 3 0 0 1 3 3v14H7a3 3 0 0 1-3-3V4Z" />
      <path d="M4 18a3 3 0 0 1 3-3h11M8 8h6" />
    </svg>
  );
}
function StoreIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l1.5-5h15L21 9" />
      <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
      <path d="M5 12v8h14v-8M10 20v-5h4v5" />
    </svg>
  );
}
function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  );
}
