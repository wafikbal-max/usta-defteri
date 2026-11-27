import { useEffect, useState } from 'react';
import { repo, type StockSummary } from '../../data/repo';
import { lineNet, lineVat } from '../../domain/money';
import type { ItemSource, ItemType, WorkOrderItem } from '../../domain/types';
import { useYetki } from '../../giris/yetki';
import { useClosedDayGuard } from '../../hooks/useClosedDayGuard';
import { formatMoney, kurusToInput, parseMoney } from '../../lib/format';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction, useConfirm } from '../../ui/feedback';
import { Field, MoneyInput, Row, Segmented, TextInput } from '../../ui/Fields';
import s from '../screens.module.css';
import {
  emptySupplierChoice,
  PaymentModeFields,
  resolveSupplier,
  StockPicker,
  SupplierPicker,
  toPurchasePayment,
  type PaymentModeState,
  type SupplierChoice,
} from '../shared/PurchaseFields';

/**
 * Kalem ekleme / düzenleme formu. item verilirse düzenleme modunda açılır.
 *
 * Parça için iki yol:
 *  - Stoktan: stok kalemi seçilir, satış fiyatı gelir; kayıtla stoktan düşer.
 *  - Dışarıdan aldım: alış fiyatı + parçacı; "Şimdi ödedim" kasadan çıkış,
 *    "Parçacıya borçlandım" parçacı borcu yazar (sadece eklerken sorulur).
 */
export function ItemSheet({
  open,
  onClose,
  workOrderId,
  item,
  locked,
}: {
  open: boolean;
  onClose: () => void;
  workOrderId: string;
  item?: WorkOrderItem | null;
  /** Kalem bekleyen teklifteyse silinemez */
  locked?: boolean;
}) {
  const run = useAction();
  const confirm = useConfirm();
  const guard = useClosedDayGuard();
  // Kasa yetkisi yoksa alış fiyatı/parçacı/ödeme sorulmaz: kalem maliyetsiz eklenir, sahip sonra girer
  const maliyetGorunur = useYetki().kasaGorur;
  const [type, setType] = useState<ItemType>('parca');
  const [source, setSource] = useState<ItemSource>('stok');
  const [stockItemId, setStockItemId] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [purchase, setPurchase] = useState('');
  const [supplier, setSupplier] = useState<SupplierChoice>(emptySupplierChoice());
  const [payMode, setPayMode] = useState<PaymentModeState>({ mode: 'kasa', method: 'nakit' });
  const [vat, setVat] = useState('20');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setPayMode({ mode: 'kasa', method: 'nakit' });
    if (item) {
      setType(item.type);
      setSource(item.source ?? 'disaridan');
      setStockItemId(item.stockItemId ?? null);
      setDescription(item.description);
      setQty(String(item.qty).replace('.', ','));
      setPrice(kurusToInput(item.unitPrice));
      setPurchase(item.purchasePrice !== undefined ? kurusToInput(item.purchasePrice) : '');
      setSupplier(emptySupplierChoice(item.supplierId ?? ''));
      setVat(String(item.vatRate));
    } else {
      setType('parca');
      setSource('stok');
      setStockItemId(null);
      setDescription('');
      setQty('1');
      setPrice('');
      setPurchase('');
      setSupplier(emptySupplierChoice());
      setVat('20');
    }
  }, [open, item]);

  const isPart = type === 'parca';
  const fromStock = isPart && source === 'stok';
  const disaridan = isPart && source === 'disaridan';
  const external = disaridan && maliyetGorunur;
  const isNew = !item;

  const qtyNum = Number(qty.replace(',', '.'));
  const priceKurus = parseMoney(price);
  const purchaseKurus = purchase.trim() ? parseMoney(purchase) : null;
  const vatNum = Number(vat);
  const preview =
    qtyNum > 0 && priceKurus !== null ? { qty: qtyNum, unitPrice: priceKurus, vatRate: vatNum || 0 } : null;

  /** Stoktan seçilince ad ve satış fiyatı otomatik dolar (fiyat değiştirilebilir) */
  const pickStock = (x: StockSummary) => {
    setStockItemId(x.item.id);
    setDescription(x.item.name);
    setPrice(kurusToInput(x.item.salePrice));
  };

  const submit = async () => {
    const e: Record<string, string> = {};
    if (fromStock && !stockItemId) e.stock = 'Stoktan bir parça seçin.';
    if (!description.trim()) e.description = 'Ne yapıldığını ya da hangi parça olduğunu yazın.';
    if (!(qtyNum > 0)) e.qty = 'Adet hatalı';
    if (priceKurus === null) e.price = 'Fiyatı yazın';
    if (!(vatNum >= 0 && vatNum <= 100)) e.vat = 'Hatalı';
    if (external && purchase.trim() && purchaseKurus === null) e.purchase = 'Alış fiyatı hatalı';
    if (external && isNew && purchaseKurus === null) e.purchase = 'Kaça aldığınızı yazın';
    if (external && isNew && payMode.mode === 'borc' && !supplier.value) e.supplier = 'Borçlanmak için parçacı seçin';
    if (supplier.value === '__new' && !supplier.newName.trim()) e.supplier = 'Parçacının adını yazın';
    setErrors(e);
    if (Object.keys(e).length) return;

    // Kasadan ödenen dışarıdan alım bugünün kasasına yazılır
    if (external && isNew && payMode.mode === 'kasa' && !(await guard())) return;

    const ok = await run(async () => {
      const supplierId = external ? await resolveSupplier(supplier) : undefined;
      const data = {
        type,
        description,
        qty: qtyNum,
        unitPrice: priceKurus!,
        vatRate: vatNum,
        source: isPart ? source : undefined,
        stockItemId: fromStock ? stockItemId! : undefined,
        purchasePrice: external ? (purchaseKurus ?? undefined) : undefined,
        supplierId,
      };
      if (item) await repo.updateItem(item.id, data);
      else
        await repo.addItem({
          workOrderId,
          ...data,
          purchasePayment: external ? toPurchasePayment(payMode) : undefined,
        });
    }, item ? 'Kalem güncellendi' : 'Kalem eklendi');
    if (ok) onClose();
  };

  const remove = async () => {
    if (!item) return;
    const note =
      item.source === 'stok'
        ? 'Parça stoğa geri döner.'
        : item.source === 'disaridan'
          ? 'Parçanın kasa çıkışı ya da parçacı borcu silinmez (parça alınmış sayılır).'
          : undefined;
    const yes = await confirm({
      title: 'Kalem silinsin mi?',
      message: (
        <>
          {item.description}
          {note && (
            <>
              <br />
              {note}
            </>
          )}
        </>
      ),
      confirmText: 'Sil',
      danger: true,
    });
    if (yes && (await run(() => repo.deleteItem(item.id), 'Kalem silindi'))) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={item ? 'Kalemi düzenle' : 'Kalem ekle'}
      onSubmit={submit}
      footer={
        <>
          {item && !locked ? (
            <Button variant="secondary" onClick={remove} style={{ color: 'var(--red)' }}>
              Sil
            </Button>
          ) : (
            <Button onClick={onClose}>Vazgeç</Button>
          )}
          <Button type="submit" variant="primary">
            {item ? 'Kaydet' : 'Ekle'}
          </Button>
        </>
      }
    >
      <Segmented
        label="Kalem türü"
        value={type}
        onChange={setType}
        options={[
          { value: 'parca', label: 'Parça' },
          { value: 'iscilik', label: 'İşçilik' },
        ]}
      />

      {isPart && (
        <Segmented
          label="Parça nereden"
          value={source}
          onChange={setSource}
          options={[
            { value: 'stok', label: 'Stoktan' },
            { value: 'disaridan', label: 'Dışarıdan aldım' },
          ]}
        />
      )}

      {fromStock && (
        <Field label="Stoktaki parça" error={errors.stock} group>
          <StockPicker selectedId={stockItemId} onSelect={pickStock} requestedQty={qtyNum > 0 ? qtyNum - (item?.stockItemId === stockItemId ? item!.qty : 0) : undefined} />
        </Field>
      )}

      <Field label="Açıklama" error={errors.description}>
        <TextInput
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={isPart ? 'Örn. Ön balata takımı' : 'Örn. Fren işçiliği'}
          data-autofocus={fromStock ? undefined : true}
        />
      </Field>
      <Row>
        <Field label="Adet" error={errors.qty}>
          <TextInput value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d,]/g, ''))} inputMode="decimal" />
        </Field>
        <Field label="Satış fiyatı (KDV hariç)" error={errors.price}>
          <MoneyInput value={price} onChange={setPrice} />
        </Field>
      </Row>

      {disaridan && !maliyetGorunur && <div className={s.small}>Alış fiyatını dükkân sahibi girecek.</div>}
      {external && (
        <>
          <Field label="Kaça aldınız? (birim, KDV hariç)" error={errors.purchase} hint={!isNew ? 'Değişirse parçacı borcu da güncellenir.' : undefined}>
            <MoneyInput value={purchase} onChange={setPurchase} />
          </Field>
          <SupplierPicker value={supplier} onChange={setSupplier} optional={isNew ? payMode.mode === 'kasa' : true} />
          {errors.supplier && <div className={s.small} style={{ color: 'var(--red)' }}>{errors.supplier}</div>}
          {isNew ? (
            <PaymentModeFields value={payMode} onChange={setPayMode} />
          ) : (
            <div className={s.small}>Ödeme şekli (kasa / parçacı borcu) sonradan değiştirilemez.</div>
          )}
        </>
      )}

      <Field label="KDV oranı (%)" error={errors.vat} group>
        <Segmented
          label="KDV oranı"
          value={vat}
          onChange={setVat}
          options={[
            { value: '20', label: '%20' },
            { value: '10', label: '%10' },
            { value: '1', label: '%1' },
            { value: '0', label: 'Yok' },
          ]}
        />
      </Field>
      {preview && (
        <div className={s.totals}>
          <div className={s.totalRow}>
            <span>Tutar</span>
            <span className="num">{formatMoney(lineNet(preview))}</span>
          </div>
          <div className={s.totalRow}>
            <span>KDV</span>
            <span className="num">{formatMoney(lineVat(preview))}</span>
          </div>
          <div className={s.grand}>
            <span>Toplam</span>
            <span className="num">{formatMoney(lineNet(preview) + lineVat(preview))}</span>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
