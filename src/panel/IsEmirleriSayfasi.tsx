import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo, type WorkOrderQuery } from '../data/repo';
import { STATUS_LABELS } from '../domain/workOrder';
import { formatMoney, formatShortDate } from '../lib/format';
import { Button } from '../ui/Button';
import { EmptyState, Loading, Screen } from '../ui/Layout';
import { Plate } from '../ui/Plate';
import { StatusChip } from '../ui/Status';
import s from './panel.module.css';
import { useSayfali } from './useSayfali';

type Suzgec = NonNullable<WorkOrderQuery['status']>;
const SUZGECLER: { deger: Suzgec; etiket: string }[] = [
  { deger: 'acik', etiket: 'Açık' },
  { deger: 'kabul', etiket: STATUS_LABELS.kabul },
  { deger: 'serviste', etiket: STATUS_LABELS.serviste },
  { deger: 'onay_bekliyor', etiket: STATUS_LABELS.onay_bekliyor },
  { deger: 'hazir', etiket: STATUS_LABELS.hazir },
  { deger: 'teslim', etiket: 'Teslim edildi' },
];

/** Panel → İş emirleri: süzgeç, arama, tablo, sayfalı */
export function IsEmirleriSayfasi() {
  const navigate = useNavigate();
  const [durum, setDurum] = useState<Suzgec>('acik');
  const [ara, setAra] = useState('');
  const { satirlar, yukleniyor, dahaVar, dahaFazla } = useSayfali(
    (p) => repo.listWorkOrders({ ...p, status: durum, search: ara.trim() || undefined }),
    [durum, ara],
  );

  return (
    <Screen title="İş emirleri">
      <div className={s.araclar}>
        <input
          className={s.ara}
          type="search"
          value={ara}
          onChange={(e) => setAra(e.target.value)}
          placeholder="İş emri no, plaka ya da müşteri"
          aria-label="İş emri ara"
        />
        <div className={s.suzgec} role="group" aria-label="Duruma göre süz">
          {SUZGECLER.map((f) => (
            <button
              key={f.deger}
              type="button"
              className={durum === f.deger ? s.cipAktif : s.cip}
              aria-pressed={durum === f.deger}
              onClick={() => setDurum(f.deger)}
            >
              {f.etiket}
            </button>
          ))}
        </div>
      </div>

      {yukleniyor && satirlar.length === 0 ? (
        <Loading />
      ) : satirlar.length === 0 ? (
        <EmptyState title="İş emri yok" text={ara ? 'Aramanıza uyan iş emri bulunamadı.' : undefined} />
      ) : (
        <table className={s.tablo}>
          <thead>
            <tr>
              <th>No</th>
              <th>Plaka</th>
              <th>Müşteri</th>
              <th>Durum</th>
              <th className={s.sag}>Tutar</th>
              <th>Açılış</th>
            </tr>
          </thead>
          <tbody>
            {satirlar.map((r) => (
              <tr
                key={r.workOrder.id}
                tabIndex={0}
                onClick={() => navigate(`/is-emri/${r.workOrder.id}`)}
                onKeyDown={(e) => e.key === 'Enter' && navigate(`/is-emri/${r.workOrder.id}`)}
              >
                <td className="num">{r.workOrder.no}</td>
                <td>
                  <Plate plate={r.vehicle.plate} size="sm" />
                </td>
                <td>{r.customer.name}</td>
                <td>
                  <StatusChip status={r.workOrder.status} />
                </td>
                <td className={`num ${s.sag}`}>{formatMoney(r.totals.gross)}</td>
                <td className={s.soluk}>{formatShortDate(r.workOrder.createdAt)}</td>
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
    </Screen>
  );
}
