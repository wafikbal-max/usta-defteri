/**
 * Parça alımı formlarının ortak parçaları:
 *  - SupplierPicker: parçacı seç ya da yeni parçacı adı yaz
 *  - PaymentModeFields: "Kasadan ödedim" / "Parçacıya borçlandım" (+ yöntem)
 *  - StockPicker: stok kalemi ara ve seç
 */
import { useMemo, useState } from 'react';
import { repo, type PurchasePayment, type StockSummary } from '../../data/repo';
import type { PaymentMethod } from '../../domain/types';
import { UNIT_LABELS } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { formatMoney } from '../../lib/format';
import { Field, Segmented, Select, TextInput } from '../../ui/Fields';
import s from '../screens.module.css';
import { METHOD_OPTIONS } from './options';

// ---------- Parçacı seçimi ----------

export interface SupplierChoice {
  /** "" seçilmedi, "__new" yeni parçacı, diğerleri parçacı id */
  value: string;
  newName: string;
}

export const emptySupplierChoice = (id = ''): SupplierChoice => ({ value: id, newName: '' });

/**
 * Seçimi parçacı id'sine çevirir. "Yeni parçacı" ise önce parçacıyı kaydeder.
 * (Parçacı kaydı alım işleminden ayrı yazılır; alım başarısız olsa bile
 * eklenen parçacı listede kalır, zararı yok.)
 */
export async function resolveSupplier(choice: SupplierChoice): Promise<string | undefined> {
  if (choice.value === '__new') {
    const s = await repo.saveSupplier({ name: choice.newName, phone: '', note: '' });
    return s.id;
  }
  return choice.value || undefined;
}

export function SupplierPicker({
  value,
  onChange,
  label = 'Parçacı',
  optional,
}: {
  value: SupplierChoice;
  onChange: (v: SupplierChoice) => void;
  label?: string;
  optional?: boolean;
}) {
  const { data: suppliers = [] } = useQuery(() => repo.listSuppliers(), []);
  return (
    <>
      <Field label={label}>
        <Select value={value.value} onChange={(e) => onChange({ ...value, value: e.target.value })}>
          <option value="">{optional ? 'Seçilmedi' : 'Parçacı seçin'}</option>
          {suppliers.map(({ supplier }) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.name}
            </option>
          ))}
          <option value="__new">+ Yeni parçacı ekle</option>
        </Select>
      </Field>
      {value.value === '__new' && (
        <Field label="Yeni parçacının adı">
          <TextInput value={value.newName} onChange={(e) => onChange({ ...value, newName: e.target.value })} />
        </Field>
      )}
    </>
  );
}

// ---------- Ödeme şekli ----------

export interface PaymentModeState {
  mode: 'kasa' | 'borc';
  method: PaymentMethod;
}

export const toPurchasePayment = (p: PaymentModeState): PurchasePayment =>
  p.mode === 'kasa' ? { mode: 'kasa', method: p.method } : { mode: 'borc' };

export function PaymentModeFields({ value, onChange }: { value: PaymentModeState; onChange: (v: PaymentModeState) => void }) {
  return (
    <>
      <Field label="Parasını nasıl ödediniz?" group>
        <Segmented
          label="Ödeme şekli"
          value={value.mode}
          onChange={(mode) => onChange({ ...value, mode })}
          options={[
            { value: 'kasa', label: 'Şimdi ödedim' },
            { value: 'borc', label: 'Parçacıya borçlandım' },
          ]}
        />
      </Field>
      {value.mode === 'kasa' ? (
        <Field label="Nasıl ödediniz?" group hint="Kasadan çıkış olarak yazılır.">
          <Segmented label="Ödeme yöntemi" value={value.method} onChange={(method) => onChange({ ...value, method })} options={METHOD_OPTIONS} />
        </Field>
      ) : (
        <div className={s.small}>Parçacının hesabına borç olarak yazılır, kasadan para çıkmaz.</div>
      )}
    </>
  );
}

// ---------- Stok seçimi ----------

/** Stok arama + seçim listesi. Seçilince kart küçülür, "Değiştir" ile tekrar açılır. */
export function StockPicker({
  selectedId,
  onSelect,
  requestedQty,
}: {
  selectedId: string | null;
  onSelect: (s: StockSummary) => void;
  /** Kalemdeki adet; stoktaki miktardan fazlaysa uyarı gösterilir */
  requestedQty?: number;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(!selectedId);
  const { data: list = [] } = useQuery(() => repo.listStock(), []);
  const active = list.filter((x) => x.item.active || x.item.id === selectedId);
  const selected = active.find((x) => x.item.id === selectedId) ?? null;

  const filtered = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr-TR');
    return active
      .filter((x) => !needle || [x.item.name, x.item.brand, x.item.partCode ?? ''].some((f) => f.toLocaleLowerCase('tr-TR').includes(needle)))
      .slice(0, 20);
  }, [active, q]);

  if (selected && !open) {
    const after = requestedQty !== undefined ? selected.qty - requestedQty : selected.qty;
    return (
      <div className={`${s.selectRow} ${s.selectRowOn}`}>
        <span className={s.grow}>
          <span className={s.itemDesc}>{selected.item.name}</span>
          <br />
          <span className={s.small}>
            Stokta {fmtQty(selected.qty)} {UNIT_LABELS[selected.item.unit]} · satış {formatMoney(selected.item.salePrice)}
          </span>
          {after < 0 && (
            <>
              <br />
              <span className={`${s.tag} ${s.tagRed}`}>Stok eksiye düşecek ({fmtQty(after)})</span>
            </>
          )}
        </span>
        <button type="button" className={s.chipBtn} onClick={() => setOpen(true)}>
          Değiştir
        </button>
      </div>
    );
  }

  return (
    <div className={s.stack}>
      <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Parça adı ya da parça no ile ara" data-autofocus />
      {filtered.map((x) => (
        <button
          key={x.item.id}
          type="button"
          className={`${s.selectRow} ${x.item.id === selectedId ? s.selectRowOn : ''}`}
          onClick={() => {
            onSelect(x);
            setOpen(false);
          }}
        >
          <span className={s.grow} style={{ textAlign: 'left' }}>
            <span className={s.itemDesc}>{x.item.name}</span>
            <br />
            <span className={s.small}>
              {[x.item.brand, x.item.partCode].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span className={s.right}>
            <StockQtyTag summary={x} />
            <br />
            <span className={s.small}>{formatMoney(x.item.salePrice)}</span>
          </span>
        </button>
      ))}
      {filtered.length === 0 && <div className={s.muted}>Stokta bu isimde parça yok. Dükkan → Stok'tan ekleyebilirsiniz.</div>}
    </div>
  );
}

export const fmtQty = (n: number) => String(n).replace('.', ',');

/** Miktar etiketi: eksi kırmızı, azalan sarı */
export function StockQtyTag({ summary }: { summary: StockSummary }) {
  const text = `${fmtQty(summary.qty)} ${UNIT_LABELS[summary.item.unit]}`;
  if (summary.level === 'negative') return <span className={`${s.tag} ${s.tagRed}`}>{text}</span>;
  if (summary.level === 'low') return <span className={`${s.tag} ${s.tagAmber}`}>{text} · Azaldı</span>;
  return <span className={s.tag}>{text}</span>;
}
