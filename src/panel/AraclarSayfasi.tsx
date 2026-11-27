import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo } from '../data/repo';
import { bitisDurumu, type BitisDurumu } from '../domain/arac';
import { dayKey, gunAyYil } from '../lib/date';
import { formatMoney } from '../lib/format';
import { AddVehicleSheet } from '../screens/vehicles/AddVehicleSheet';
import { Button } from '../ui/Button';
import { EmptyState, Loading, Screen } from '../ui/Layout';
import { Plate } from '../ui/Plate';
import { StatusChip } from '../ui/Status';
import s from './panel.module.css';
import { useSayfali } from './useSayfali';

const BITIS_SINIFI: Record<BitisDurumu, string> = { yok: s.soluk, tamam: '', yaklasti: s.yaklasti, gecti: s.borc };

/** Panel → Araçlar: arama, tablo (muayene bitişi renkli), sayfalı */
export function AraclarSayfasi() {
  const navigate = useNavigate();
  const [ara, setAra] = useState('');
  const [yeniAcik, setYeniAcik] = useState(false);
  const bugun = dayKey();
  const { satirlar, yukleniyor, dahaVar, dahaFazla } = useSayfali((p) => repo.listVehicles(ara, p), [ara]);
  const ac = (id: string) => navigate(`/arac/${id}`);

  return (
    <Screen
      title="Araçlar"
      action={
        <Button variant="primary" onClick={() => setYeniAcik(true)}>
          + Araç ekle
        </Button>
      }
    >
      <div className={s.araclar}>
        <input className={s.ara} type="search" value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Plaka ya da müşteri adı" aria-label="Araç ara" />
      </div>
      {yukleniyor && satirlar.length === 0 ? (
        <Loading />
      ) : satirlar.length === 0 ? (
        <EmptyState title="Araç yok" text={ara ? 'Aramanıza uyan araç bulunamadı.' : undefined} />
      ) : (
        <table className={s.tablo}>
          <thead>
            <tr>
              <th>Plaka</th>
              <th>Marka / model</th>
              <th>Sahibi</th>
              <th>Muayene</th>
              <th>Açık iş</th>
              <th className={s.sag}>Bakiye</th>
            </tr>
          </thead>
          <tbody>
            {satirlar.map((r) => {
              const muayene = bitisDurumu(r.vehicle.inspectionUntil, bugun);
              return (
                <tr key={r.vehicle.id} tabIndex={0} onClick={() => ac(r.vehicle.id)} onKeyDown={(e) => e.key === 'Enter' && ac(r.vehicle.id)}>
                  <td>
                    <Plate plate={r.vehicle.plate} size="sm" />
                  </td>
                  <td>
                    {r.vehicle.brand} {r.vehicle.model}
                    {r.vehicle.year ? <span className={s.soluk}> · {r.vehicle.year}</span> : null}
                  </td>
                  <td>{r.owner?.name ?? '—'}</td>
                  <td className={BITIS_SINIFI[muayene]}>{r.vehicle.inspectionUntil ? gunAyYil(r.vehicle.inspectionUntil) : '—'}</td>
                  <td>{r.openWorkOrder ? <StatusChip status={r.openWorkOrder.status} /> : <span className={s.soluk}>—</span>}</td>
                  <td className={`num ${s.sag} ${r.balance > 0 ? s.borc : ''}`}>{formatMoney(r.balance)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {dahaVar && (
        <Button className={s.dahaFazla} onClick={dahaFazla} disabled={yukleniyor}>
          Daha fazla göster
        </Button>
      )}
      <AddVehicleSheet open={yeniAcik} initialPlate="" onClose={() => setYeniAcik(false)} onCreated={(id) => ac(id)} />
    </Screen>
  );
}
