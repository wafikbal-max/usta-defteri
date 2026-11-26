import { useEffect, useMemo, useState } from 'react';
import { repo, type WorkOrderDetail } from '../../data/repo';
import { lineNet, lineVat, totals } from '../../domain/money';
import type { WorkOrderItem } from '../../domain/types';
import { buildTemplateVars, useWhatsApp } from '../../hooks/useWhatsApp';
import { formatMoney } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { LINK_PLACEHOLDER } from '../../lib/trackingUrl';
import { useQuery } from '../../hooks/useQuery';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, WhatsAppIcon } from '../../ui/Button';
import { useAction } from '../../ui/feedback';
import s from '../screens.module.css';

/** Teklif mesajındaki iş özeti: her kalem bir satır, fiyatıyla */
export function quoteSummary(items: WorkOrderItem[]): string {
  return items.map((i) => `• ${i.description}: ${formatMoney(lineNet(i) + lineVat(i))}`).join('\n');
}

/**
 * "Teklif hazırla, onay iste": kalemleri seç → teklif oluştur → WhatsApp'tan gönder.
 * Varsayılan olarak daha önce hiç teklife girmemiş kalemler seçili gelir.
 */
export function QuoteSheet({ open, onClose, detail }: { open: boolean; onClose: () => void; detail: WorkOrderDetail }) {
  const run = useAction();
  const sendWhatsApp = useWhatsApp();
  const { data: template } = useQuery(() => repo.getTemplate('teklif_onay'), []);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const quotedBefore = useMemo(() => new Set(detail.quotes.flatMap((q) => q.itemIds)), [detail.quotes]);

  useEffect(() => {
    if (open) setSelected(new Set(detail.items.filter((i) => !quotedBefore.has(i.id)).map((i) => i.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const chosen = detail.items.filter((i) => selected.has(i.id));
  const t = totals(chosen);
  const vars = buildTemplateVars({
    shop: detail.shop,
    customer: detail.customer,
    vehicle: detail.vehicle,
    totals: t,
    summary: quoteSummary(chosen),
  });

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async () => {
    const ok = await run(() => repo.createQuote(detail.workOrder.id, [...selected]), 'Teklif kaydedildi, onay bekleniyor');
    if (!ok) return;
    await sendWhatsApp({ templateKey: 'teklif_onay', customer: detail.customer, workOrderId: detail.workOrder.id, vars });
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Teklif hazırla"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="whatsapp" icon={<WhatsAppIcon />} disabled={selected.size === 0}>
            Onaya gönder
          </Button>
        </>
      }
    >
      <p className={s.muted} style={{ margin: 0 }}>
        Müşterinin onayını istediğiniz kalemleri seçin. Onay gelene kadar bu kalemler toplama ve borca eklenmez.
      </p>
      <div className={s.stack}>
        {detail.items.map((i) => (
          <label key={i.id} className={`${s.selectRow} ${selected.has(i.id) ? s.selectRowOn : ''}`}>
            <input type="checkbox" checked={selected.has(i.id)} onChange={() => toggle(i.id)} />
            <span className={s.grow}>
              <span className={s.itemDesc}>{i.description}</span>
              <br />
              <span className={s.small}>
                {i.type === 'parca' ? 'Parça' : 'İşçilik'} · {String(i.qty).replace('.', ',')} × {formatMoney(i.unitPrice)}
              </span>
            </span>
            <span className="num">{formatMoney(lineNet(i) + lineVat(i))}</span>
          </label>
        ))}
        {detail.items.length === 0 && <div className={s.muted}>Önce kalem ekleyin.</div>}
      </div>
      <div className={s.grand}>
        <span>Teklif toplamı (KDV dahil)</span>
        <span className="num">{formatMoney(t.gross)}</span>
      </div>
      {template && chosen.length > 0 && (
        <>
          <div className={s.small}>Gönderilecek mesaj:</div>
          <div className={s.preview}>{fillTemplate(template.body, { ...vars, link: LINK_PLACEHOLDER })}</div>
        </>
      )}
    </BottomSheet>
  );
}
