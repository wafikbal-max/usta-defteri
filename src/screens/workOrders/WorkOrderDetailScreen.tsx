import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { repo, type WorkOrderDetail } from '../../data/repo';
import { lineNet } from '../../domain/money';
import type { Kurus, LedgerEntry, PaymentMethod, TemplateKey, WorkOrderItem, WorkOrderStatus } from '../../domain/types';
import { STATUS_LABELS, sonTeklifKarari } from '../../domain/workOrder';
import { useQuery } from '../../hooks/useQuery';
import { buildTemplateVars, useWhatsApp } from '../../hooks/useWhatsApp';
import { formatDateTime, formatMoney, parseMoney } from '../../lib/format';
import { useClosedDayGuard } from '../../hooks/useClosedDayGuard';
import { Field, MoneyInput, Segmented } from '../../ui/Fields';
import { formatPhone } from '../../lib/phone';
import { fillTemplate } from '../../lib/template';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, WhatsAppIcon } from '../../ui/Button';
import { hataMetni, useAction, useConfirm } from '../../ui/feedback';
import { Card, EmptyState, Loading, Money, Screen, Section } from '../../ui/Layout';
import { Plate } from '../../ui/Plate';
import { StatusChip, StatusSteps } from '../../ui/Status';
import s from '../screens.module.css';
import { METHOD_LABELS, METHOD_OPTIONS } from '../shared/options';
import { PaymentSheet } from '../shared/PaymentSheet';
import { ProfitRow } from './ProfitRow';
import { MaliyetGirSheet } from './MaliyetGirSheet';
import { useYetki } from '../../giris/yetki';
import { QuoteHistory, TrackingSection } from './TrackingSection';
import { LINK_PLACEHOLDER } from '../../lib/trackingUrl';
import { ItemSheet } from './ItemSheet';
import { QuoteSheet, quoteSummary } from './QuoteSheet';


/** Duruma göre önerilen WhatsApp mesajı */
function suggestedMessage(d: WorkOrderDetail): { key: TemplateKey; label: string } | null {
  switch (d.workOrder.status) {
    case 'kabul':
    case 'serviste':
      return { key: 'durum_guncelleme', label: 'Durum bilgisi gönder' };
    case 'onay_bekliyor':
      return null; // teklif kutusundaki buton kullanılır
    case 'hazir':
      return { key: 'arac_hazir', label: '"Aracınız hazır" mesajı gönder' };
    case 'teslim':
      return d.customerBalance > 0 ? { key: 'borc_hatirlatma', label: 'Borç hatırlat' } : null;
  }
}

export function WorkOrderDetailScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: d, loading } = useQuery(() => repo.getWorkOrderDetail(id), [id]);
  const run = useAction();
  const confirm = useConfirm();
  const sendWhatsApp = useWhatsApp();

  const [maliyetKalemi, setMaliyetKalemi] = useState<WorkOrderItem | null>(null);
  const { kasaGorur } = useYetki();
  const [itemSheet, setItemSheet] = useState<{ item: WorkOrderItem | null } | null>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);

  if (loading && !d) return <Screen title="İş emri" back><Loading /></Screen>;
  if (!d) return <Screen title="İş emri" back><EmptyState title="İş emri bulunamadı" /></Screen>;

  const { workOrder: wo, customer, vehicle, items, pendingQuote, totals } = d;
  const delivered = wo.status === 'teslim';
  const pendingIds = new Set(pendingQuote?.itemIds ?? []);
  const debtEntry = d.ledger.find((l) => l.kind === 'borc');
  const remaining = (debtEntry?.amount ?? totals.gross) - d.paidForWorkOrder;

  /** Mesajın değişkenleri: bu iş emrinin verileriyle */
  const varsFor = (key: TemplateKey) =>
    key === 'teklif_onay' && pendingQuote
      ? buildTemplateVars({
          shop: d.shop,
          customer,
          vehicle,
          totals: d.pendingTotals,
          summary: quoteSummary(items.filter((i) => pendingIds.has(i.id))),
        })
      : buildTemplateVars({
          shop: d.shop,
          customer,
          vehicle,
          totals,
          balance: d.customerBalance,
          items: items.filter((i) => i.approved),
          complaint: wo.complaint,
        });

  const send = (key: TemplateKey) => sendWhatsApp({ templateKey: key, customer, workOrderId: wo.id, vars: varsFor(key) });

  const changeStatus = async (to: WorkOrderStatus) => {
    if (to === 'teslim') {
      // Teslim onayı ödeme alanıyla birlikte: teslim + borç + (varsa) ödeme tek işlemde yazılır
      setDeliverOpen(true);
      return;
    }
    const ok = await run(() => repo.setWorkOrderStatus(wo.id, to), `Durum: ${STATUS_LABELS[to]}`);
    if (ok && to === 'hazir') {
      const yes = await confirm({
        title: 'Müşteriye haber verilsin mi?',
        message: `${customer.name} kişisine "Aracınız hazır" mesajı gönderilecek.`,
        confirmText: 'Mesaj gönder',
        cancelText: 'Şimdi değil',
      });
      if (yes) await send('arac_hazir');
    }
  };

  const removePayment = async (l: LedgerEntry) => {
    const yes = await confirm({
      title: 'Ödeme silinsin mi?',
      message: `${formatMoney(l.amount)} (${METHOD_LABELS[l.method ?? 'nakit']}) ödeme ve kasadaki girişi birlikte silinir.`,
      confirmText: 'Sil',
      danger: true,
    });
    if (yes) await run(() => repo.deletePayment(l.id), 'Ödeme silindi');
  };

  const decide = async (decision: 'onaylandi' | 'reddedildi') => {
    if (!pendingQuote) return;
    if (decision === 'reddedildi') {
      const yes = await confirm({
        title: 'Müşteri reddetti mi?',
        message: 'Teklifteki kalemler iptal sayılır, toplama eklenmez.',
        confirmText: 'Evet, reddetti',
        danger: true,
      });
      if (!yes) return;
    }
    await run(
      () => repo.decideQuote(pendingQuote.id, decision, 'usta', { userAgent: navigator.userAgent }),
      decision === 'onaylandi' ? 'Onay kaydedildi, kalemler işe eklendi' : 'Ret kaydedildi',
    );
  };

  const suggestion = suggestedMessage(d);
  const karar = sonTeklifKarari(wo.status, d.quotes);

  return (
    <Screen title={`İş emri ${wo.no}`} subtitle={formatDateTime(wo.createdAt)} back action={<Button small onClick={() => navigate(`/is-emri/${wo.id}/fis`)}>Fiş</Button>}>
      {/* Araç ve müşteri */}
      <Card>
        <div className={s.rowTop}>
          <Link to={`/arac/${vehicle.id}`} className={s.link} aria-label="Araç detayına git">
            <Plate plate={vehicle.plate} size="md" />
          </Link>
          <StatusChip status={wo.status} />
        </div>
        <div className={s.rowBottom}>
          <div className={s.grow}>
            <div className={s.name}>{customer.name}</div>
            <a className={s.muted} href={`tel:+${customer.phone}`}>
              {formatPhone(customer.phone)}
            </a>
            <span className={s.muted}>
              {' · '}
              {vehicle.brand} {vehicle.model}
            </span>
          </div>
        </div>
        {kasaGorur &&
          items
            .filter((i) => i.source === 'disaridan' && i.purchasePrice === undefined)
            .map((i) => (
              <Button key={`maliyet-${i.id}`} variant="ghost" small onClick={() => setMaliyetKalemi(i)}>
                Alış fiyatını gir: {i.description}
              </Button>
            ))}
        {wo.complaint && (
          <>
            <div className={s.divider} />
            <div className={s.small}>Şikayet</div>
            <div>{wo.complaint}</div>
          </>
        )}
      </Card>

      {/* Durum adımları */}
      <Card>
        <StatusSteps status={wo.status} onChange={changeStatus} disabled={!!pendingQuote} />
        {delivered && wo.deliveredAt && (
          <div className={s.small} style={{ textAlign: 'center', marginTop: 4 }}>
            {formatDateTime(wo.deliveredAt)} tarihinde teslim edildi
          </div>
        )}
        {karar && (
          <div className={`${s.kararSatiri} ${karar.karar === 'onaylandi' ? s.kararOnay : s.kararRet}`}>
            {karar.karar === 'onaylandi' ? '✓ Müşteri onayladı' : '✕ Müşteri reddetti'}
            <span className={s.kararAlt}>
              {formatDateTime(karar.tarih)} · {karar.yol === 'usta' ? 'usta işaretledi' : 'bağlantıdan'}
            </span>
          </div>
        )}
        {!delivered && !pendingQuote && wo.status !== 'hazir' && (
          <div className={s.small} style={{ textAlign: 'center', marginTop: 4 }}>
            Durumu değiştirmek için adıma dokunun
          </div>
        )}
      </Card>

      {/* Bekleyen teklif */}
      {pendingQuote && (
        <div className={s.banner}>
          <div className={s.rowTop}>
            <div className={s.bannerTitle}>Müşteri onayı bekleniyor</div>
            <Money value={d.pendingTotals.gross} className={s.name} />
          </div>
          <div className={s.small}>
            {pendingQuote.itemIds.length} kalem · {formatDateTime(pendingQuote.sentAt)} tarihinde gönderildi
          </div>
          <div className={s.actions}>
            <Button variant="success" onClick={() => decide('onaylandi')}>
              Müşteri onayladı
            </Button>
            <Button variant="secondary" onClick={() => decide('reddedildi')}>
              Reddetti
            </Button>
          </div>
          <Button variant="ghost" small icon={<WhatsAppIcon />} onClick={() => send('teklif_onay')}>
            Onay mesajını tekrar gönder
          </Button>
        </div>
      )}

      {/* Kalemler */}
      <Section
        title="Yapılan işler"
        action={
          !delivered && (
            <Button variant="primary" small onClick={() => setItemSheet({ item: null })}>
              + Kalem ekle
            </Button>
          )
        }
      >
        <Card>
          {items.length === 0 ? (
            <div className={s.muted} style={{ padding: '8px 0' }}>
              Henüz kalem yok. Parça ya da işçilik ekleyin.
            </div>
          ) : (
            items.map((i) => {
              const pending = pendingIds.has(i.id);
              const rejected = !i.approved && !pending;
              return (
                <button
                  key={i.id}
                  type="button"
                  className={`${s.item} ${rejected ? s.itemDim : ''}`}
                  onClick={() => !delivered && setItemSheet({ item: i })}
                  disabled={delivered}
                >
                  <span className={`${s.itemIcon} ${i.type === 'iscilik' ? s.itemIconLabor : ''}`}>
                    {i.type === 'parca' ? 'P' : 'İ'}
                  </span>
                  <span className={s.grow}>
                    <span className={s.itemDesc}>{i.description}</span>
                    <br />
                    <span className={s.small}>
                      {String(i.qty).replace('.', ',')} × {formatMoney(i.unitPrice)}
                      {i.vatRate !== 20 ? ` · KDV %${i.vatRate}` : ''}
                    </span>{' '}
                    {i.source === 'stok' && (
                      <span className={s.tag}>Stok{i.stockItemId && d.stockNames[i.stockItemId] !== i.description ? `: ${d.stockNames[i.stockItemId] ?? ''}` : ''}</span>
                    )}
                    {i.source === 'disaridan' && (
                      <span className={s.tag}>
                        Dışarıdan{i.supplierId && d.supplierNames[i.supplierId] ? ` · ${d.supplierNames[i.supplierId]}` : ''}
                      </span>
                    )}{' '}
                    {kasaGorur && i.source === 'disaridan' && i.purchasePrice === undefined && (
                      <span className={`${s.tag} ${s.tagAmber}`}>Alış fiyatı girilmedi</span>
                    )}{' '}
                    {pending && <span className={`${s.tag} ${s.tagAmber}`}>Onay bekliyor</span>}
                    {rejected && <span className={`${s.tag} ${s.tagRed}`}>Reddedildi</span>}
                  </span>
                  <span className={`num ${s.right}`}>{formatMoney(lineNet(i))}</span>
                </button>
              );
            })
          )}

          <div className={s.divider} />
          <div className={s.totals}>
            <div className={s.totalRow}>
              <span>Ara toplam</span>
              <span className="num">{formatMoney(totals.net)}</span>
            </div>
            <div className={s.totalRow}>
              <span>KDV</span>
              <span className="num">{formatMoney(totals.vat)}</span>
            </div>
            <div className={s.grand}>
              <span>Genel toplam</span>
              <span className="num">{formatMoney(totals.gross)}</span>
            </div>
            {pendingQuote && (
              <div className={s.small} style={{ textAlign: 'right' }}>
                + onay bekleyen {formatMoney(d.pendingTotals.gross)}
              </div>
            )}
            <ProfitRow profit={d.profit} />
          </div>
        </Card>
        {!delivered && !pendingQuote && items.length > 0 && (
          <Button variant="secondary" block onClick={() => setQuoteOpen(true)} icon={<WhatsAppIcon />}>
            Teklif hazırla, onay iste
          </Button>
        )}
      </Section>

      {/* Hesap */}
      <Section title="Hesap">
        <Card>
          {d.ledger.length === 0 && <div className={s.muted}>Bu iş için henüz ödeme ya da borç kaydı yok.</div>}
          {d.ledger.map((l) => {
            const row = (
              <>
                <span>
                  {l.kind === 'borc' ? 'Teslim (borç yazıldı)' : `Ödeme · ${METHOD_LABELS[l.method ?? 'nakit']}`}
                  <br />
                  <span className={s.small}>{formatDateTime(l.date)}</span>
                </span>
                <span className="num" style={{ color: l.kind === 'borc' ? 'var(--red)' : 'var(--green)', fontWeight: 700 }}>
                  {l.kind === 'borc' ? '' : '−'}
                  {formatMoney(l.amount)}
                </span>
              </>
            );
            // Ödemeye dokununca silme sorulur (borç kaydı teslimden oluşur, silinmez)
            return l.kind === 'odeme' ? (
              <button key={l.id} type="button" className={s.item} style={{ justifyContent: 'space-between' }} onClick={() => removePayment(l)}>
                {row}
              </button>
            ) : (
              <div key={l.id} className={s.totalRow} style={{ padding: '6px 0' }}>
                {row}
              </div>
            );
          })}
          <div className={s.grand}>
            <span>{delivered ? 'Bu işten kalan' : 'Ödenecek'}</span>
            <Money value={Math.max(remaining, 0)} tone={delivered ? 'debt' : 'plain'} />
          </div>
          {d.customerBalance !== Math.max(remaining, 0) && (
            <div className={s.small} style={{ textAlign: 'right' }}>
              Müşterinin toplam bakiyesi: {formatMoney(d.customerBalance)}
            </div>
          )}
        </Card>
        <Button variant="success" block onClick={() => setPayOpen(true)}>
          Ödeme al
        </Button>
      </Section>

      <QuoteHistory d={d} />

      {/* Mesajlar */}
      <Section title="Mesaj">
        {suggestion && (
          <Button variant="whatsapp" block icon={<WhatsAppIcon />} onClick={() => send(suggestion.key)}>
            {suggestion.label}
          </Button>
        )}
        <Button variant="secondary" block onClick={() => setMessagesOpen(true)}>
          Diğer mesajlar
        </Button>
      </Section>

      <TrackingSection d={d} />

      <MaliyetGirSheet item={maliyetKalemi} onClose={() => setMaliyetKalemi(null)} />
      <ItemSheet
        open={itemSheet !== null}
        item={itemSheet?.item}
        locked={!!itemSheet?.item && pendingIds.has(itemSheet.item.id)}
        workOrderId={wo.id}
        onClose={() => setItemSheet(null)}
      />
      <QuoteSheet open={quoteOpen} onClose={() => setQuoteOpen(false)} detail={d} />
      <PaymentSheet
        open={payOpen}
        onClose={() => setPayOpen(false)}
        customer={customer}
        workOrderId={wo.id}
        suggested={Math.max(remaining, 0)}
        balance={d.customerBalance}
      />
      <DeliverSheet
        open={deliverOpen}
        onClose={() => setDeliverOpen(false)}
        workOrderId={wo.id}
        customerName={customer.name}
        total={totals.gross}
      />
      <MessagePicker open={messagesOpen} onClose={() => setMessagesOpen(false)} varsFor={varsFor} onSend={send} />
    </Screen>
  );
}

/** Bütün şablonların listesi; dokununca o mesaj gönderilir */
function MessagePicker({
  open,
  onClose,
  varsFor,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  varsFor: (key: TemplateKey) => ReturnType<typeof buildTemplateVars>;
  onSend: (key: TemplateKey) => Promise<boolean>;
}) {
  const { data: templates = [] } = useQuery(() => repo.listTemplates(), []);
  return (
    <BottomSheet open={open} onClose={onClose} title="Mesaj gönder">
      {templates.map((t) => (
        <Card key={t.id}>
          <div className={s.rowTop}>
            <div className={s.name}>{t.title}</div>
            <Button
              variant="whatsapp"
              small
              icon={<WhatsAppIcon />}
              onClick={async () => {
                if (await onSend(t.key)) onClose();
              }}
            >
              Gönder
            </Button>
          </div>
          <div className={s.preview} style={{ marginTop: 10, fontSize: 14 }}>
            {fillTemplate(t.body, { ...varsFor(t.key), link: LINK_PLACEHOLDER })}
          </div>
        </Card>
      ))}
    </BottomSheet>
  );
}

/**
 * Teslim onayı. İsteğe bağlı olarak o an alınan ödeme de yazılır (PaymentSheet ile aynı alanlar);
 * teslim, borç ve ödeme repo'da tek işlemde kaydedilir.
 */
function DeliverSheet({
  open,
  onClose,
  workOrderId,
  customerName,
  total,
}: {
  open: boolean;
  onClose: () => void;
  workOrderId: string;
  customerName: string;
  total: Kurus;
}) {
  const run = useAction();
  const guard = useClosedDayGuard();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('nakit');
  const [error, setError] = useState<string>();

  // Her açılışta formu sıfırla (ödeme boş: alınmadıysa tamamı borç kalır)
  useEffect(() => {
    if (open) {
      setAmount('');
      setMethod('nakit');
      setError(undefined);
    }
  }, [open]);

  const submit = async () => {
    let payment: { amount: Kurus; method: PaymentMethod } | undefined;
    if (amount.trim()) {
      const kurus = parseMoney(amount);
      if (!kurus || kurus <= 0) {
        setError('Tutarı yazın ya da boş bırakın. Örnek: 1500 ya da 1.500,50');
        return;
      }
      // Kapalı gün sorgusu reddedilirse (bağlantı yok vb.) hata gösterilir; düğme sessizce çalışmaz kalmaz
      try {
        if (!(await guard())) return;
      } catch (err) {
        setError(hataMetni(err));
        return;
      }
      payment = { amount: kurus, method };
    }
    const ok = await run(
      () => repo.deliverWorkOrder(workOrderId, payment),
      payment ? `Teslim edildi, ${formatMoney(payment.amount)} ödeme alındı` : 'Teslim edildi',
    );
    if (ok) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Araç teslim edilsin mi?"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            Teslim et
          </Button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        <strong className="num">{formatMoney(total)}</strong> borç olarak <strong>{customerName}</strong> hesabına yazılacak.
        Teslimden sonra iş emri değiştirilemez.
      </p>
      <Field label="Şimdi alınan ödeme (isteğe bağlı)" error={error}>
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>
      {amount.trim() !== '' && (
        <Field label="Nasıl ödedi?" group>
          <Segmented label="Ödeme yöntemi" value={method} onChange={setMethod} options={METHOD_OPTIONS} />
        </Field>
      )}
      <p className={s.small} style={{ margin: 0 }}>
        Ödeme aynı yöntemle kasaya da girer.
      </p>
    </BottomSheet>
  );
}
