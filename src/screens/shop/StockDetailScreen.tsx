import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { repo } from '../../data/repo';
import { UNIT_LABELS, type StockReason } from '../../domain/types';
import { useQuery } from '../../hooks/useQuery';
import { formatDateTime, formatMoney } from '../../lib/format';
import { formatPlate } from '../../lib/plate';
import { Button } from '../../ui/Button';
import { Card, EmptyState, Loading, Screen, Section } from '../../ui/Layout';
import ss from '../screens.module.css';
import { fmtQty, StockQtyTag } from '../shared/PurchaseFields';
import s from './shop.module.css';
import { StockAdjustSheet, StockItemSheet, StockPurchaseSheet } from './StockSheets';

const REASON_LABELS: Record<StockReason, string> = {
  alis: 'Alış',
  is_emri: 'İş emrinde kullanıldı',
  iade: 'Stoğa geri döndü',
  duzeltme: 'Sayım düzeltmesi',
};

/** Parça detayı: miktar, fiyatlar ve hareket geçmişi */
export function StockDetailScreen() {
  const { id = '' } = useParams();
  const { data: d, loading } = useQuery(() => repo.getStockDetail(id), [id]);
  const [editOpen, setEditOpen] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  if (loading && !d) return <Screen title="Parça" back><Loading /></Screen>;
  if (!d) return <Screen title="Parça" back><EmptyState title="Parça bulunamadı" /></Screen>;
  const unit = UNIT_LABELS[d.item.unit];

  return (
    <Screen title={d.item.name} subtitle={[d.item.brand, d.item.partCode].filter(Boolean).join(' · ')} back>
      <Card>
        <div className={ss.rowTop}>
          <div>
            <div className={ss.small}>Stokta</div>
            <div className={s.qtyBig} style={{ color: d.level === 'negative' ? 'var(--red)' : d.level === 'low' ? 'var(--amber)' : undefined }}>
              {fmtQty(d.qty)} <span style={{ fontSize: 22 }}>{unit}</span>
            </div>
          </div>
          <StockQtyTag summary={d} />
        </div>
        {d.level === 'negative' && (
          <div className={ss.small} style={{ color: 'var(--red)', marginTop: 6 }}>
            Kayıtta olandan fazla kullanılmış. Stok girişi ya da sayım düzeltmesi yapın.
          </div>
        )}
        <div className={ss.divider} />
        <dl className={ss.kv}>
          <dt>Satış fiyatı</dt>
          <dd className="num">{formatMoney(d.item.salePrice)}</dd>
          <dt>Son alış fiyatı</dt>
          <dd className="num">{formatMoney(d.item.purchasePrice)}</dd>
          <dt>En az</dt>
          <dd>
            {fmtQty(d.item.minQty)} {unit}
          </dd>
          {!d.item.active && (
            <>
              <dt>Durum</dt>
              <dd>Pasif</dd>
            </>
          )}
        </dl>
      </Card>

      <div className={ss.actions}>
        <Button variant="primary" onClick={() => setPurchaseOpen(true)}>
          + Stok girişi
        </Button>
        <Button onClick={() => setAdjustOpen(true)}>Sayım düzelt</Button>
        <Button variant="ghost" onClick={() => setEditOpen(true)}>
          Düzenle
        </Button>
      </div>

      <Section title="Hareketler">
        <Card>
          {d.movements.length === 0 && <div className={ss.muted}>Henüz hareket yok.</div>}
          {d.movements.map(({ movement: m, workOrderNo, plate, supplierName }) => (
            <div key={m.id} className={s.move}>
              <span className={`${s.arrow} ${m.delta > 0 ? s.arrowIn : s.arrowOut}`} aria-hidden="true">
                {m.delta > 0 ? '+' : '−'}
              </span>
              <span className={ss.grow}>
                <span className={ss.itemDesc}>{REASON_LABELS[m.reason]}</span>
                <br />
                <span className={ss.small}>
                  {formatDateTime(m.date)}
                  {workOrderNo && m.workOrderId && (
                    <>
                      {' · '}
                      <Link to={`/is-emri/${m.workOrderId}`}>
                        {workOrderNo}
                        {plate ? ` (${formatPlate(plate)})` : ''}
                      </Link>
                    </>
                  )}
                  {supplierName && ` · ${supplierName}`}
                  {m.note && m.reason === 'duzeltme' && ` · ${m.note}`}
                  {` · birim ${formatMoney(m.unitCost)}`}
                </span>
              </span>
              <span className="num" style={{ fontWeight: 700, color: m.delta > 0 ? 'var(--green)' : 'var(--red)' }}>
                {m.delta > 0 ? '+' : '−'}
                {fmtQty(Math.abs(m.delta))}
              </span>
            </div>
          ))}
        </Card>
      </Section>

      <StockItemSheet open={editOpen} onClose={() => setEditOpen(false)} item={d.item} />
      <StockPurchaseSheet open={purchaseOpen} onClose={() => setPurchaseOpen(false)} initialItemId={d.item.id} />
      <StockAdjustSheet open={adjustOpen} onClose={() => setAdjustOpen(false)} summary={d} />
    </Screen>
  );
}
