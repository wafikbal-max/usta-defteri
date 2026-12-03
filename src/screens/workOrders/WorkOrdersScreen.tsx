import { useNavigate } from 'react-router-dom';
import { IsAltSekmeleri } from '../../panel/IsAltSekmeleri';
import { repo, type WorkOrderSummary } from '../../data/repo';
import type { WorkOrderStatus } from '../../domain/types';
import { STATUS_LABELS } from '../../domain/workOrder';
import { useQuery } from '../../hooks/useQuery';
import { formatDateTime } from '../../lib/format';
import { Card, EmptyState, Loading, Money, Screen, Section } from '../../ui/Layout';
import { Plate } from '../../ui/Plate';
import s from '../screens.module.css';

/** Açık iş emirlerinin gösterim sırası */
const GROUPS: WorkOrderStatus[] = ['onay_bekliyor', 'hazir', 'serviste', 'kabul'];

/** İş Emirleri: açık işler duruma göre gruplu */
export function WorkOrdersScreen() {
  const navigate = useNavigate();
  const { data, loading } = useQuery(() => repo.listOpenWorkOrders(), []);

  if (loading && !data) return <Screen title="İş Emirleri"><IsAltSekmeleri /><Loading /></Screen>;
  const list = data ?? [];
  const waiting = list.filter((o) => o.workOrder.status === 'onay_bekliyor').length;
  const ready = list.filter((o) => o.workOrder.status === 'hazir').length;

  return (
    <Screen title="İş Emirleri" subtitle={`${list.length} açık iş`}>
      <IsAltSekmeleri />
      <div className={s.actions}>
        <div className={`${s.stat} ${waiting ? s.statAmber : s.statNeutral}`}>
          <span className={s.statLabel}>Onay bekleyen</span>
          <span className={s.statValue}>{waiting}</span>
        </div>
        <div className={`${s.stat} ${s.statNeutral}`}>
          <span className={s.statLabel}>Hazır</span>
          <span className={s.statValue} style={{ color: ready ? 'var(--green)' : undefined }}>
            {ready}
          </span>
        </div>
      </div>

      {list.length === 0 && (
        <EmptyState title="Açık iş yok" text="Araçlar sekmesinden bir araç seçip yeni iş emri açabilirsiniz." />
      )}

      {GROUPS.map((status) => {
        const group = list.filter((o) => o.workOrder.status === status);
        if (group.length === 0) return null;
        return (
          <Section key={status} title={`${STATUS_LABELS[status]} (${group.length})`}>
            <div className={s.list}>
              {group.map((o) => (
                <OrderCard key={o.workOrder.id} o={o} onClick={() => navigate(`/is-emri/${o.workOrder.id}`)} />
              ))}
            </div>
          </Section>
        );
      })}
    </Screen>
  );
}

function OrderCard({ o, onClick }: { o: WorkOrderSummary; onClick: () => void }) {
  return (
    <Card onClick={onClick}>
      <div className={s.rowTop}>
        <Plate plate={o.vehicle.plate} size="sm" />
        <Money value={o.totals.gross} />
      </div>
      <div className={s.rowBottom} style={{ marginTop: 8 }}>
        <div className={s.grow}>
          <div className={s.name}>{o.customer.name}</div>
          <div className={`${s.muted} ${s.ellipsis}`}>{o.workOrder.complaint || `${o.vehicle.brand} ${o.vehicle.model}`}</div>
        </div>
        <div className={`${s.small} ${s.right}`}>
          {o.workOrder.no}
          <br />
          {formatDateTime(o.workOrder.updatedAt)}
        </div>
      </div>
    </Card>
  );
}
