/**
 * Stok formları: parça kartı ekle/düzenle, stok girişi (alış), sayım düzeltmesi.
 */
import { useEffect, useState } from 'react';
import { repo, type StockSummary } from '../../data/repo';
import type { StockItem, StockUnit } from '../../domain/types';
import { UNIT_LABELS } from '../../domain/types';
import { useClosedDayGuard } from '../../hooks/useClosedDayGuard';
import { formatMoney, kurusToInput, parseMoney } from '../../lib/format';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction } from '../../ui/feedback';
import { CheckRow, Field, MoneyInput, Row, Segmented, TextInput } from '../../ui/Fields';
import ss from '../screens.module.css';
import {
  emptySupplierChoice,
  fmtQty,
  PaymentModeFields,
  resolveSupplier,
  StockPicker,
  SupplierPicker,
  toPurchasePayment,
  type PaymentModeState,
  type SupplierChoice,
} from '../shared/PurchaseFields';

const UNIT_OPTIONS = (Object.keys(UNIT_LABELS) as StockUnit[]).map((u) => ({ value: u, label: UNIT_LABELS[u] }));
const parseQty = (v: string) => Number(v.replace(',', '.'));

export function StockItemSheet({
  open,
  onClose,
  item,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  item?: StockItem | null;
  onSaved?: (item: StockItem) => void;
}) {
  const run = useAction();
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [partCode, setPartCode] = useState('');
  const [unit, setUnit] = useState<StockUnit>('adet');
  const [buy, setBuy] = useState('');
  const [sell, setSell] = useState('');
  const [minQty, setMinQty] = useState('');
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setName(item?.name ?? '');
    setBrand(item?.brand ?? '');
    setPartCode(item?.partCode ?? '');
    setUnit(item?.unit ?? 'adet');
    setBuy(item ? kurusToInput(item.purchasePrice) : '');
    setSell(item ? kurusToInput(item.salePrice) : '');
    setMinQty(item ? fmtQty(item.minQty) : '');
    setActive(item?.active ?? true);
  }, [open, item]);

  const submit = async () => {
    const e: Record<string, string> = {};
    const buyK = parseMoney(buy || '0');
    const sellK = parseMoney(sell || '0');
    const min = parseQty(minQty || '0');
    if (!name.trim()) e.name = 'Parça adını yazın';
    if (buyK === null) e.buy = 'Hatalı';
    if (sellK === null) e.sell = 'Hatalı';
    if (!(min >= 0)) e.min = 'Hatalı';
    setErrors(e);
    if (Object.keys(e).length) return;
    let saved: StockItem | null = null;
    const ok = await run(async () => {
      saved = await repo.saveStockItem(
        { name, brand, partCode, unit, purchasePrice: buyK!, salePrice: sellK!, minQty: min, active },
        item?.id,
      );
    }, item ? 'Parça güncellendi' : 'Parça eklendi');
    if (ok) {
      onClose();
      if (saved) onSaved?.(saved);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={item ? 'Parçayı düzenle' : 'Yeni parça'}
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            Kaydet
          </Button>
        </>
      }
    >
      <Field label="Parça adı" error={errors.name}>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Örn. Yağ filtresi" data-autofocus />
      </Field>
      <Row>
        <Field label="Marka">
          <TextInput value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Mann" />
        </Field>
        <Field label="Parça no / OEM">
          <TextInput value={partCode} onChange={(e) => setPartCode(e.target.value.toLocaleUpperCase('tr-TR'))} />
        </Field>
      </Row>
      <Field label="Birim" group>
        <Segmented label="Birim" value={unit} onChange={setUnit} options={UNIT_OPTIONS} />
      </Field>
      <Row>
        <Field label="Alış fiyatı (KDV hariç)" error={errors.buy}>
          <MoneyInput value={buy} onChange={setBuy} />
        </Field>
        <Field label="Satış fiyatı (KDV hariç)" error={errors.sell}>
          <MoneyInput value={sell} onChange={setSell} />
        </Field>
      </Row>
      <Field label={`En az kaç ${UNIT_LABELS[unit]} olsun?`} error={errors.min} hint="Bunun altına düşünce “Azaldı” uyarısı çıkar.">
        <TextInput value={minQty} onChange={(e) => setMinQty(e.target.value.replace(/[^\d,]/g, ''))} inputMode="decimal" />
      </Field>
      {item && (
        <CheckRow checked={active} onChange={setActive}>
          Aktif (kapatılırsa iş emrinde seçilemez)
        </CheckRow>
      )}
    </BottomSheet>
  );
}

/** Stok girişi: parça + adet + birim maliyet + parçacı + ödeme şekli */
export function StockPurchaseSheet({ open, onClose, initialItemId }: { open: boolean; onClose: () => void; initialItemId?: string }) {
  const run = useAction();
  const guard = useClosedDayGuard();
  const [itemId, setItemId] = useState<string | null>(null);
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [supplier, setSupplier] = useState<SupplierChoice>(emptySupplierChoice());
  const [payMode, setPayMode] = useState<PaymentModeState>({ mode: 'borc', method: 'nakit' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setItemId(initialItemId ?? null);
    setQty('');
    setCost('');
    setSupplier(emptySupplierChoice());
    setPayMode({ mode: 'borc', method: 'nakit' });
    setErrors({});
    if (initialItemId)
      repo.getStockDetail(initialItemId).then((d) => d && setCost(kurusToInput(d.item.purchasePrice)));
  }, [open, initialItemId]);

  const pick = (x: StockSummary) => {
    setItemId(x.item.id);
    setCost(kurusToInput(x.item.purchasePrice));
  };

  const qtyNum = parseQty(qty);
  const costK = parseMoney(cost || '');
  const total = qtyNum > 0 && costK !== null ? Math.round(qtyNum * costK) : null;

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!itemId) e.item = 'Parça seçin';
    if (!(qtyNum > 0)) e.qty = 'Adet yazın';
    if (costK === null) e.cost = 'Maliyeti yazın';
    if (payMode.mode === 'borc' && !supplier.value) e.supplier = 'Borçlanmak için parçacı seçin';
    if (supplier.value === '__new' && !supplier.newName.trim()) e.supplier = 'Parçacının adını yazın';
    setErrors(e);
    if (Object.keys(e).length) return;
    if (payMode.mode === 'kasa' && !(await guard())) return;
    const ok = await run(async () => {
      const supplierId = await resolveSupplier(supplier);
      await repo.addStockPurchase({ stockItemId: itemId!, qty: qtyNum, unitCost: costK!, supplierId, payment: toPurchasePayment(payMode) });
    }, 'Stok girişi kaydedildi');
    if (ok) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Stok girişi"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            Kaydet
          </Button>
        </>
      }
    >
      <Field label="Parça" error={errors.item} group>
        <StockPicker selectedId={itemId} onSelect={pick} />
      </Field>
      <Row>
        <Field label="Adet" error={errors.qty}>
          <TextInput value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d,]/g, ''))} inputMode="decimal" />
        </Field>
        <Field label="Birim maliyet (KDV hariç)" error={errors.cost}>
          <MoneyInput value={cost} onChange={setCost} />
        </Field>
      </Row>
      {total !== null && (
        <div className={ss.grand} style={{ marginTop: 0 }}>
          <span>Toplam</span>
          <span className="num">{formatMoney(total)}</span>
        </div>
      )}
      <SupplierPicker value={supplier} onChange={setSupplier} optional={payMode.mode === 'kasa'} />
      {errors.supplier && <div className={ss.small} style={{ color: 'var(--red)' }}>{errors.supplier}</div>}
      <PaymentModeFields value={payMode} onChange={setPayMode} />
    </BottomSheet>
  );
}

/** Sayım düzeltmesi: rafta sayılan miktarı yaz, fark düzeltme hareketi olarak yazılsın */
export function StockAdjustSheet({ open, onClose, summary }: { open: boolean; onClose: () => void; summary: StockSummary }) {
  const run = useAction();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setCounted(fmtQty(summary.qty));
      setNote('');
      setError(undefined);
    }
  }, [open, summary.qty]);

  const submit = async () => {
    const n = parseQty(counted);
    if (counted.trim() === '' || !Number.isFinite(n) || n < 0) {
      setError('Saydığınız miktarı yazın');
      return;
    }
    if (await run(() => repo.adjustStock(summary.item.id, n, note), 'Stok düzeltildi')) onClose();
  };

  const n = parseQty(counted);
  const delta = Number.isFinite(n) ? Math.round((n - summary.qty) * 1000) / 1000 : 0;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Sayım düzelt"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            Kaydet
          </Button>
        </>
      }
    >
      <div className={ss.muted}>
        Kayıtta: <strong>{fmtQty(summary.qty)} {UNIT_LABELS[summary.item.unit]}</strong>
      </div>
      <Field label="Rafta saydığınız miktar" error={error}>
        <TextInput value={counted} onChange={(e) => setCounted(e.target.value.replace(/[^\d,]/g, ''))} inputMode="decimal" data-autofocus />
      </Field>
      {delta !== 0 && (
        <div className={ss.small}>
          Fark: {delta > 0 ? '+' : ''}
          {fmtQty(delta)} {UNIT_LABELS[summary.item.unit]} düzeltme olarak yazılacak.
        </div>
      )}
      <Field label="Not (isteğe bağlı)">
        <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="Örn. Sayım farkı" />
      </Field>
    </BottomSheet>
  );
}
