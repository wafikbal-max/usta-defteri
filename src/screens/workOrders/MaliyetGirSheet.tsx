import { useEffect, useState } from 'react';
import { repo } from '../../data/repo';
import type { WorkOrderItem } from '../../domain/types';
import { useClosedDayGuard } from '../../hooks/useClosedDayGuard';
import { parseMoney } from '../../lib/format';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction } from '../../ui/feedback';
import { Field, MoneyInput } from '../../ui/Fields';
import s from '../screens.module.css';
import {
  emptySupplierChoice,
  PaymentModeFields,
  resolveSupplier,
  SupplierPicker,
  toPurchasePayment,
  type PaymentModeState,
  type SupplierChoice,
} from '../shared/PurchaseFields';

/** Çalışanın alış fiyatsız eklediği dışarıdan parçaya maliyet ve parasını girme (kasa yetkisi gerekir) */
export function MaliyetGirSheet({ item, onClose }: { item: WorkOrderItem | null; onClose: () => void }) {
  const [alis, setAlis] = useState('');
  const [parcaci, setParcaci] = useState<SupplierChoice>(emptySupplierChoice());
  const [odeme, setOdeme] = useState<PaymentModeState>({ mode: 'kasa', method: 'nakit' });
  const [hata, setHata] = useState<Record<string, string>>({});
  const run = useAction();
  const guard = useClosedDayGuard();

  useEffect(() => {
    if (!item) return;
    setAlis('');
    setParcaci(emptySupplierChoice(item.supplierId ?? ''));
    setOdeme({ mode: 'kasa', method: 'nakit' });
    setHata({});
  }, [item]);

  const kaydet = async () => {
    if (!item) return;
    const kurus = parseMoney(alis);
    const e: Record<string, string> = {};
    if (kurus === null) e.alis = 'Kaça aldığınızı yazın';
    if (odeme.mode === 'borc' && !parcaci.value) e.parcaci = 'Borçlanmak için parçacı seçin';
    if (parcaci.value === '__new' && !parcaci.newName.trim()) e.parcaci = 'Parçacının adını yazın';
    setHata(e);
    if (Object.keys(e).length) return;
    if (odeme.mode === 'kasa' && !(await guard())) return;
    const ok = await run(async () => {
      const supplierId = await resolveSupplier(parcaci);
      await repo.completeItemCost(item.id, { purchasePrice: kurus!, supplierId, purchasePayment: toPurchasePayment(odeme) });
    }, 'Alış fiyatı girildi');
    if (ok) onClose();
  };

  return (
    <BottomSheet
      open={!!item}
      title="Alış fiyatını gir"
      onClose={onClose}
      onSubmit={kaydet}
      footer={
        <Button type="submit" variant="primary" block>
          Kaydet
        </Button>
      }
    >
      <div className={s.small}>{item ? `${item.description} · ${String(item.qty).replace('.', ',')} adet` : ''}</div>
      <Field label="Kaça aldınız? (birim, KDV hariç)" error={hata.alis}>
        <MoneyInput value={alis} onChange={setAlis} />
      </Field>
      <SupplierPicker value={parcaci} onChange={setParcaci} optional={odeme.mode === 'kasa'} />
      {hata.parcaci && <div className={s.small} style={{ color: 'var(--red)' }}>{hata.parcaci}</div>}
      <PaymentModeFields value={odeme} onChange={setOdeme} />
    </BottomSheet>
  );
}
