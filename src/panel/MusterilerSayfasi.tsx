import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { hesapRepo, repo, type AppStatus, type CustomerQuery } from '../data/repo';
import { useYetki } from '../giris/yetki';
import { formatMoney, formatShortDate } from '../lib/format';
import { formatPhone } from '../lib/phone';
import { Button } from '../ui/Button';
import { EmptyState, Loading, Screen } from '../ui/Layout';
import { MusteriFormu } from './MusteriFormu';
import s from './panel.module.css';
import { useSayfali } from './useSayfali';

export const UYGULAMA_ETIKETI: Record<AppStatus, string> = {
  yok: '—',
  davet_edildi: 'Davet edildi',
  kullaniyor: 'Kullanıyor',
};

/** Panel → Müşteriler: arama, borçlu süzgeci, tablo, sayfalı */
export function MusterilerSayfasi() {
  const navigate = useNavigate();
  const [ara, setAra] = useState('');
  const [suzgec, setSuzgec] = useState<NonNullable<CustomerQuery['filter']>>('tumu');
  const [yeniAcik, setYeniAcik] = useState(false);
  const { satirlar, yukleniyor, dahaVar, dahaFazla } = useSayfali(
    (p) => repo.listCustomerSummaries({ ...p, search: ara.trim() || undefined, filter: suzgec }),
    [ara, suzgec],
  );
  const ac = (id: string) => navigate(`/musteri/${id}`);
  const yetki = useYetki();
  const aktarabilir = !!hesapRepo && !yetki.demo && yetki.rol === 'sahip';

  return (
    <Screen
      title="Müşteriler"
      action={
        <div className={s.ustDugmeler}>
          {aktarabilir && <Button onClick={() => navigate('/musteriler/aktar')}>Eski kayıtları aktar</Button>}
          <Button variant="primary" onClick={() => setYeniAcik(true)}>
            + Yeni müşteri
          </Button>
        </div>
      }
    >
      <div className={s.araclar}>
        <input
          className={s.ara}
          type="search"
          value={ara}
          onChange={(e) => setAra(e.target.value)}
          placeholder="Ad, telefon ya da plaka"
          aria-label="Müşteri ara"
        />
        <div className={s.suzgec} role="group" aria-label="Süzgeç">
          {(
            [
              ['tumu', 'Tümü'],
              ['borclu', 'Borçlu'],
            ] as const
          ).map(([d, etiket]) => (
            <button key={d} type="button" className={suzgec === d ? s.cipAktif : s.cip} aria-pressed={suzgec === d} onClick={() => setSuzgec(d)}>
              {etiket}
            </button>
          ))}
        </div>
      </div>

      {yukleniyor && satirlar.length === 0 ? (
        <Loading />
      ) : satirlar.length === 0 ? (
        <EmptyState title="Müşteri yok" text={ara ? 'Aramanıza uyan müşteri bulunamadı.' : undefined} />
      ) : (
        <table className={s.tablo}>
          <thead>
            <tr>
              <th>Ad</th>
              <th>Telefon</th>
              <th>Araçlar</th>
              <th className={s.sag}>Bakiye</th>
              <th>Son geliş</th>
              <th>Uygulama</th>
            </tr>
          </thead>
          <tbody>
            {satirlar.map((r) => (
              <tr key={r.customer.id} tabIndex={0} onClick={() => ac(r.customer.id)} onKeyDown={(e) => e.key === 'Enter' && ac(r.customer.id)}>
                <td>
                  <strong>{r.customer.name}</strong>
                  {r.customer.companyTitle && <div className={s.soluk}>{r.customer.companyTitle}</div>}
                </td>
                <td className="num">{formatPhone(r.customer.phone)}</td>
                <td className={s.soluk}>{r.plates.join(', ') || '—'}</td>
                <td className={`num ${s.sag} ${r.balance > 0 ? s.borc : ''}`}>{formatMoney(r.balance)}</td>
                <td className={s.soluk}>{r.lastVisit ? formatShortDate(r.lastVisit) : '—'}</td>
                <td className={s.soluk}>{UYGULAMA_ETIKETI[r.appStatus]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {dahaVar && (
        <Button className={s.dahaFazla} onClick={dahaFazla} disabled={yukleniyor}>
          Daha fazla göster
        </Button>
      )}
      <MusteriFormu open={yeniAcik} onClose={() => setYeniAcik(false)} onKaydedildi={(c) => ac(c.id)} />
    </Screen>
  );
}
