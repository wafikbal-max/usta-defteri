import { WORK_ORDER_STATUSES, type WorkOrderStatus } from '../domain/types';
import { canChangeStatus, STATUS_LABELS } from '../domain/workOrder';
import s from './Status.module.css';

/** Küçük renkli durum etiketi */
export function StatusChip({ status }: { status: WorkOrderStatus }) {
  return <span className={`${s.chip} ${s[status]}`}>{STATUS_LABELS[status]}</span>;
}

/**
 * Durum adımları: kabul → serviste → onay bekliyor → hazır → teslim.
 * Geçilebilen adımlara dokunulunca onChange çağrılır.
 */
export function StatusSteps({
  status,
  onChange,
  disabled,
}: {
  status: WorkOrderStatus;
  onChange: (to: WorkOrderStatus) => void;
  disabled?: boolean;
}) {
  const currentIndex = WORK_ORDER_STATUSES.indexOf(status);
  return (
    <ol className={s.steps}>
      {WORK_ORDER_STATUSES.map((st, i) => {
        const state = i < currentIndex ? s.done : i === currentIndex ? s.current : s.todo;
        const clickable = !disabled && canChangeStatus(status, st);
        return (
          <li key={st} className={`${s.step} ${state} ${s['c_' + st]}`}>
            <button
              type="button"
              className={s.stepBtn}
              disabled={!clickable}
              onClick={() => onChange(st)}
              aria-current={i === currentIndex ? 'step' : undefined}
            >
              <span className={s.dot}>{i < currentIndex ? '✓' : i + 1}</span>
              <span className={s.stepLabel}>{STATUS_LABELS[st]}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
