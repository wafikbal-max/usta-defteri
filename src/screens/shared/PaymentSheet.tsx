import { useEffect, useState } from 'react';
import { repo } from '../../data/repo';
import type { Customer, Kurus, PaymentMethod } from '../../domain/types';
import { formatMoney, kurusToInput, parseMoney } from '../../lib/format';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useClosedDayGuard } from '../../hooks/useClosedDayGuard';
import { hataMetni, useAction } from '../../ui/feedback';
import { Field, MoneyInput, Segmented } from '../../ui/Fields';
import s from '../screens.module.css';
import { METHOD_OPTIONS } from './options';

/** Ödeme alma formu. İş emri detayında ve Veresiye ekranında kullanılır. */
export function PaymentSheet({
  open,
  onClose,
  customer,
  workOrderId,
  suggested,
  balance,
}: {
  open: boolean;
  onClose: () => void;
  customer: Customer;
  workOrderId?: string;
  /** Tutar alanına önerilen değer */
  suggested: Kurus;
  /** Müşterinin toplam bakiyesi (bilgi için) */
  balance: Kurus;
}) {
  const run = useAction();
  const guard = useClosedDayGuard();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('nakit');
  const [error, setError] = useState<string>();

  // Her açılışta formu sıfırla
  useEffect(() => {
    if (open) {
      setAmount(suggested > 0 ? kurusToInput(suggested) : '');
      setMethod('nakit');
      setError(undefined);
    }
  }, [open, suggested]);

  const submit = async () => {
    const kurus = parseMoney(amount);
    if (!kurus || kurus <= 0) {
      setError('Tutarı yazın. Örnek: 1500 ya da 1.500,50');
      return;
    }
    // Kapalı gün sorgusu da hata verebilir (bağlantı yok vb.): düğme sessizce çalışmaz kalmasın
    try {
      if (!(await guard())) return;
    } catch (err) {
      setError(hataMetni(err));
      return;
    }
    const ok = await run(
      () => repo.addPayment({ customerId: customer.id, workOrderId, amount: kurus, method }),
      `${formatMoney(kurus)} ödeme alındı`,
    );
    if (ok) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Ödeme al"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="success">
            Ödemeyi kaydet
          </Button>
        </>
      }
    >
      <div className={s.rowTop}>
        <span className={s.name}>{customer.name}</span>
        <span className={s.muted}>
          Borç: <strong className="num">{formatMoney(Math.max(balance, 0))}</strong>
        </span>
      </div>
      <Field label="Tutar" error={error}>
        <MoneyInput value={amount} onChange={setAmount} data-autofocus />
      </Field>
      <p className={s.small} style={{ margin: 0 }}>
        Ödeme aynı yöntemle kasaya da girer.
      </p>
      <Field label="Nasıl ödedi?" group>
        <Segmented
          label="Ödeme yöntemi"
          value={method}
          onChange={setMethod}
          options={METHOD_OPTIONS}
        />
      </Field>
    </BottomSheet>
  );
}
