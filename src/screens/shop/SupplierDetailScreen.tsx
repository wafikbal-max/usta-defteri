import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { repo, type SupplierDetail } from '../../data/repo';
import type { PaymentMethod } from '../../domain/types';
import { useYetki } from '../../giris/yetki';
import { useClosedDayGuard } from '../../hooks/useClosedDayGuard';
import { useQuery } from '../../hooks/useQuery';
import { formatDateTime, formatMoney, kurusToInput, parseMoney } from '../../lib/format';
import { formatPhone } from '../../lib/phone';
import { whatsappLink } from '../../lib/whatsapp';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, WhatsAppIcon } from '../../ui/Button';
import { useAction } from '../../ui/feedback';
import { Field, MoneyInput, Segmented } from '../../ui/Fields';
import { Card, EmptyState, Loading, Screen, Section } from '../../ui/Layout';
import ss from '../screens.module.css';
import { METHOD_LABELS, METHOD_OPTIONS } from '../shared/options';
import s from './shop.module.css';
import { SupplierSheet } from './SuppliersScreen';

/** Parçacı detayı: borç/ödeme hareketleri, ödeme yapma, WhatsApp. Kasa yetkisi yoksa istek gönderilmez. */
export function SupplierDetailScreen() {
  if (!useYetki().kasaGorur) {
    return (
      <Screen title="Parçacı" back>
        <Card>Parçacı hesabını yalnız kasa yetkisi olan görür.</Card>
      </Screen>
    );
  }
  return <SupplierDetailIcerik />;
}

function SupplierDetailIcerik() {
  const { id = '' } = useParams();
  const { data: d, loading } = useQuery(() => repo.getSupplierDetail(id), [id]);
  const { data: shop } = useQuery(() => repo.getShop(), []);
  const [payOpen, setPayOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  if (loading && !d) return <Screen title="Parçacı" back><Loading /></Screen>;
  if (!d) return <Screen title="Parçacı" back><EmptyState title="Parçacı bulunamadı" /></Screen>;

  // Parçacı mesajı şablonsuz: kısa selam + güncel hesap
  const message =
    `Merhaba, ${shop?.name ?? ''} olarak yazıyoruz.` +
    (d.balance > 0 ? ` Kayıtlarımıza göre size borcumuz ${formatMoney(d.balance)}.` : '');

  return (
    <Screen title={d.supplier.name} subtitle={d.supplier.phone ? formatPhone(d.supplier.phone) : undefined} back>
      <div className={s.cards}>
        <div className={`${s.statCard} ${s.cardWide}`}>
          <span className={s.statLabel}>{d.balance >= 0 ? 'Bu parçacıya borcumuz' : 'Parçacıdan alacağımız'}</span>
          <span className={`${s.statValue} ${s.big} ${d.balance > 0 ? s.red : s.green}`}>{formatMoney(Math.abs(d.balance))}</span>
        </div>
      </div>
      {d.supplier.note && <div className={ss.muted}>{d.supplier.note}</div>}

      <div className={ss.actions}>
        <Button variant="primary" onClick={() => setPayOpen(true)}>
          Parçacıya ödeme yap
        </Button>
        <Button
          variant="whatsapp"
          icon={<WhatsAppIcon />}
          disabled={!d.supplier.phone}
          onClick={() => window.open(whatsappLink(d.supplier.phone, message), '_blank', 'noopener')}
        >
          WhatsApp
        </Button>
      </div>
      {!d.supplier.phone && <div className={ss.small}>WhatsApp için önce telefon ekleyin.</div>}
      <Button variant="ghost" block onClick={() => setEditOpen(true)}>
        Bilgileri düzenle
      </Button>

      <Section title="Hareketler">
        <Card>
          {d.entries.length === 0 && <div className={ss.muted}>Henüz hareket yok.</div>}
          {d.entries.map(({ entry: e, label }) => (
            <div key={e.id} className={s.move}>
              <span className={`${s.arrow} ${e.kind === 'odeme' ? s.arrowIn : s.arrowOut}`} aria-hidden="true">
                {e.kind === 'odeme' ? '✓' : '+'}
              </span>
              <span className={ss.grow}>
                <span className={ss.itemDesc}>{e.kind === 'odeme' ? `Ödeme · ${METHOD_LABELS[e.method ?? 'nakit']}` : label}</span>
                <br />
                <span className={ss.small}>
                  {e.kind === 'borc' ? 'Borç · ' : ''}
                  {formatDateTime(e.date)}
                </span>
              </span>
              <span className="num" style={{ fontWeight: 700, color: e.kind === 'borc' ? 'var(--red)' : 'var(--green)' }}>
                {e.kind === 'borc' ? '+' : '−'}
                {formatMoney(e.amount)}
              </span>
            </div>
          ))}
        </Card>
      </Section>

      <SupplierPaymentSheet open={payOpen} onClose={() => setPayOpen(false)} detail={d} />
      <SupplierSheet open={editOpen} onClose={() => setEditOpen(false)} supplier={d.supplier} />
    </Screen>
  );
}

function SupplierPaymentSheet({ open, onClose, detail }: { open: boolean; onClose: () => void; detail: SupplierDetail }) {
  const run = useAction();
  const guard = useClosedDayGuard();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('nakit');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setAmount(detail.balance > 0 ? kurusToInput(detail.balance) : '');
      setMethod('nakit');
      setError(undefined);
    }
  }, [open, detail.balance]);

  const submit = async () => {
    const k = parseMoney(amount);
    if (!k) {
      setError('Tutarı yazın');
      return;
    }
    if (!(await guard())) return;
    if (await run(() => repo.paySupplier({ supplierId: detail.supplier.id, amount: k, method }), `${formatMoney(k)} ödendi`)) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Parçacıya ödeme"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            Ödemeyi kaydet
          </Button>
        </>
      }
    >
      <div className={ss.rowTop}>
        <span className={ss.name}>{detail.supplier.name}</span>
        <span className={ss.muted}>
          Borç: <strong className="num">{formatMoney(Math.max(0, detail.balance))}</strong>
        </span>
      </div>
      <Field label="Tutar" error={error}>
        <MoneyInput value={amount} onChange={setAmount} data-autofocus />
      </Field>
      <Field label="Nasıl ödediniz?" group hint="Kasadan çıkış olarak da yazılır.">
        <Segmented label="Ödeme yöntemi" value={method} onChange={setMethod} options={METHOD_OPTIONS} />
      </Field>
    </BottomSheet>
  );
}
