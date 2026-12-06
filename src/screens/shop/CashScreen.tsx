import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { repo, type CashDayView, type CashEntryView, type KasaDonemiView } from '../../data/repo';
import { donemAraligi, donemBasligi, donemKaydir, sonrakiDonemVarMi, type Donem } from '../../domain/kasaDonemi';
import { CASH_CATEGORY_LABELS, type CashCategory, type PaymentMethod } from '../../domain/types';
import { useYetki } from '../../giris/yetki';
import { useClosedDayGuard } from '../../hooks/useClosedDayGuard';
import { useQuery } from '../../hooks/useQuery';
import { addDays, dayKey, formatDayKey } from '../../lib/date';
import { formatMoney, parseMoney } from '../../lib/format';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction, useConfirm } from '../../ui/feedback';
import { Field, MoneyInput, Segmented, Select, TextInput } from '../../ui/Fields';
import { Card, Loading, Section } from '../../ui/Layout';
import ss from '../screens.module.css';
import { METHOD_LABELS, METHOD_OPTIONS } from '../shared/options';
import { ShopLayout } from './ShopLayout';
import s from './shop.module.css';

/** Seçilen güne yazılacak kaydın saati: bugünse şimdi, geçmiş günse öğlen */
function timestampFor(date: string): string {
  if (date === dayKey()) return new Date().toISOString();
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toISOString();
}

const timeOf = (iso: string) => new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/** Dükkan → Kasa: günün tek ekran özeti. Kasa yetkisi yoksa istek gönderilmez, açık metin gösterilir. */
export function CashScreen() {
  if (!useYetki().kasaGorur) {
    return (
      <ShopLayout>
        <Card>Kasa yetkiniz yok.</Card>
      </ShopLayout>
    );
  }
  return <CashDay />;
}

const DONEMLER: { value: Donem; label: string }[] = [
  { value: 'gun', label: 'Gün' },
  { value: 'hafta', label: 'Hafta' },
  { value: 'ay', label: 'Ay' },
  { value: 'tumu', label: 'Tümü' },
];

const DONE_METNI: Record<Exclude<Donem, 'gun'>, string> = { hafta: 'Bu haftaya dön', ay: 'Bu aya dön', tumu: '' };

/** Gün / hafta / ay / tüm zamanlar seçimi; gün kendi ekranını, diğerleri dönem özetini gösterir */
function CashDay() {
  const [donem, setDonem] = useState<Donem>('gun');
  const [date, setDate] = useState(dayKey());
  return (
    <ShopLayout>
      <Segmented label="Kasa dönemi" value={donem} onChange={setDonem} options={DONEMLER} />
      {donem === 'gun' ? <GunGorunumu date={date} setDate={setDate} /> : <DonemGorunumu donem={donem} date={date} setDate={setDate} />}
    </ShopLayout>
  );
}

function DonemGorunumu({ donem, date, setDate }: { donem: Exclude<Donem, 'gun'>; date: string; setDate: (d: string) => void }) {
  const today = dayKey();
  const { baslangic, bitis } = donemAraligi(donem, date, today);
  const { data: view, loading } = useQuery(() => repo.kasaDonemi(baslangic, bitis), [baslangic, bitis]);
  const buDonem = donemAraligi(donem, today, today).baslangic === baslangic;

  return (
    <>
      {donem === 'tumu' ? (
        <div className={s.dayLabel}>
          <div className={s.dayTitle}>Tüm zamanlar</div>
        </div>
      ) : (
        <div className={s.dayNav}>
          <button type="button" className={s.dayBtn} onClick={() => setDate(donemKaydir(donem, date, -1))} aria-label="Önceki dönem">
            ‹
          </button>
          <div className={s.dayLabel}>
            <div className={s.dayTitle}>{donemBasligi(donem, date)}</div>
            {!buDonem && (
              <div className={ss.small}>
                <button type="button" onClick={() => setDate(today)} style={{ border: 0, background: 'none', color: 'var(--blue)', fontWeight: 600, padding: '4px', minHeight: 32 }}>
                  {DONE_METNI[donem]}
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            className={s.dayBtn}
            onClick={() => setDate(donemKaydir(donem, date, 1))}
            disabled={!sonrakiDonemVarMi(donem, date, today)}
            aria-label="Sonraki dönem"
          >
            ›
          </button>
        </div>
      )}

      {loading && !view ? <Loading /> : view ? <DonemOzetKartlari view={view} /> : null}
    </>
  );
}

function DonemOzetKartlari({ view }: { view: KasaDonemiView }) {
  const { summary } = view;
  return (
    <>
      <div className={s.cards}>
        <div className={s.statCard}>
          <span className={s.statLabel}>Tahsilat</span>
          <span className={`${s.statValue} ${s.green}`}>{formatMoney(summary.income)}</span>
        </div>
        <div className={s.statCard}>
          <span className={s.statLabel}>Gider</span>
          <span className={`${s.statValue} ${s.red}`}>{formatMoney(summary.expense)}</span>
        </div>
        <div className={`${s.statCard} ${s.cardWide}`}>
          <span className={s.statLabel}>Net</span>
          <span className={`${s.statValue} ${s.big} ${summary.net < 0 ? s.red : ''}`}>{formatMoney(summary.net)}</span>
        </div>
      </div>

      <Section title="Ödeme yöntemine göre">
        <Card>
          <div className={s.methods}>
            <span />
            <span className={s.head}>Giriş</span>
            <span className={s.head}>Çıkış</span>
            {(Object.keys(METHOD_LABELS) as PaymentMethod[]).map((m) => (
              <MethodRow key={m} label={METHOD_LABELS[m]} income={summary.byMethod[m].income} expense={summary.byMethod[m].expense} />
            ))}
          </div>
        </Card>
      </Section>

      <Section title="Giderler">
        <Card>
          {view.giderler.length === 0 && <div className={ss.muted}>Bu dönemde gider yok.</div>}
          {view.giderler.map((g) => (
            <div key={g.category} className={ss.totalRow}>
              <span>{CASH_CATEGORY_LABELS[g.category]}</span>
              <span className={`num ${s.red}`} style={{ fontWeight: 700 }}>
                {formatMoney(g.amount)}
              </span>
            </div>
          ))}
        </Card>
      </Section>

      <div className={ss.small}>{view.hareketSayisi} kasa hareketi. Hareketlerin tek tek listesi için “Gün”e geçin.</div>
    </>
  );
}

function GunGorunumu({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const today = dayKey();
  const { data: view, loading } = useQuery(() => repo.getCashDay(date), [date]);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const run = useAction();
  const confirm = useConfirm();

  const removeEntry = async (v: CashEntryView) => {
    const yes = await confirm({
      title: 'Gider silinsin mi?',
      message: `${v.entry.description} · ${formatMoney(v.entry.amount)}`,
      confirmText: 'Sil',
      danger: true,
    });
    if (yes) await run(() => repo.deleteCashEntry(v.entry.id), 'Gider silindi');
  };

  return (
    <>
      {/* Gün seçimi */}
      <div className={s.dayNav}>
        <button type="button" className={s.dayBtn} onClick={() => setDate(addDays(date, -1))} aria-label="Önceki gün">
          ‹
        </button>
        <div className={s.dayLabel}>
          <div className={s.dayTitle}>{date === today ? 'Bugün' : date === addDays(today, -1) ? 'Dün' : formatDayKey(date)}</div>
          <div className={ss.small}>
            {date === today || date === addDays(today, -1) ? formatDayKey(date) : ''}
            {date !== today && (
              <>
                {' '}
                <button type="button" onClick={() => setDate(today)} style={{ border: 0, background: 'none', color: 'var(--blue)', fontWeight: 600, padding: '4px', minHeight: 32 }}>
                  Bugüne dön
                </button>
              </>
            )}
          </div>
        </div>
        <button type="button" className={s.dayBtn} onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label="Sonraki gün">
          ›
        </button>
      </div>

      {loading && !view ? (
        <Loading />
      ) : view ? (
        <>
          <SummaryCards view={view} />

          {view.dayClose && (
            <div className={s.closedBox}>
              <div className={ss.rowTop}>
                <strong>Gün sonu kapatıldı</strong>
                <span className={ss.small}>{timeOf(view.dayClose.closedAt)}</span>
              </div>
              <div className={ss.totalRow}>
                <span>Sayılan nakit</span>
                <span className="num">{formatMoney(view.dayClose.countedCash)}</span>
              </div>
              <div className={ss.totalRow}>
                <span>Fark</span>
                <DiffText diff={view.dayClose.difference} />
              </div>
              {view.dayClose.expectedCash !== view.expectedCash && (
                <div className={ss.small} style={{ color: 'var(--amber)', fontWeight: 600 }}>
                  Kapanıştan sonra kayıt değişti: beklenen nakit artık {formatMoney(view.expectedCash)}. Günü yeniden kapatabilirsiniz.
                </div>
              )}
              {view.dayClose.note && <div className={ss.small}>Not: {view.dayClose.note}</div>}
              {view.dayClose.revisions && view.dayClose.revisions.length > 0 && (
                <details className={ss.small}>
                  <summary style={{ cursor: 'pointer', minHeight: 32 }}>
                    Bu gün {view.dayClose.revisions.length + 1}. kez kapatıldı — önceki kapanışlar
                  </summary>
                  {view.dayClose.revisions.map((r, i) => (
                    <div key={i} className={ss.totalRow}>
                      <span>
                        {timeOf(r.closedAt)} · sayılan {formatMoney(r.countedCash)}
                        {r.note ? ` · ${r.note}` : ''}
                      </span>
                      <DiffText diff={r.difference} />
                    </div>
                  ))}
                </details>
              )}
            </div>
          )}

          <div className={ss.actions}>
            <Button variant="secondary" onClick={() => setExpenseOpen(true)}>
              − Gider ekle
            </Button>
            <Button variant="primary" onClick={() => setCloseOpen(true)}>
              {view.dayClose ? 'Yeniden kapat' : 'Gün sonunu kapat'}
            </Button>
          </div>

          <Section title="Ödeme yöntemine göre">
            <Card>
              <div className={s.methods}>
                <span />
                <span className={s.head}>Giriş</span>
                <span className={s.head}>Çıkış</span>
                {(Object.keys(METHOD_LABELS) as PaymentMethod[]).map((m) => (
                  <MethodRow key={m} label={METHOD_LABELS[m]} income={view.summary.byMethod[m].income} expense={view.summary.byMethod[m].expense} />
                ))}
              </div>
            </Card>
          </Section>

          <Section title={`Hareketler (${view.entries.length})`}>
            <Card>
              {view.entries.length === 0 && <div className={ss.muted}>Bu gün kasa hareketi yok.</div>}
              {view.entries.map((v) => (
                <EntryRow key={v.entry.id} v={v} onDelete={v.deletable ? () => removeEntry(v) : undefined} />
              ))}
            </Card>
          </Section>

          <ExpenseSheet open={expenseOpen} onClose={() => setExpenseOpen(false)} date={date} />
          <DayCloseSheet open={closeOpen} onClose={() => setCloseOpen(false)} view={view} />
        </>
      ) : null}
    </>
  );
}

function SummaryCards({ view }: { view: CashDayView }) {
  const { summary } = view;
  return (
    <div className={s.cards}>
      <div className={s.statCard}>
        <span className={s.statLabel}>Tahsilat</span>
        <span className={`${s.statValue} ${s.green}`}>{formatMoney(summary.income)}</span>
      </div>
      <div className={s.statCard}>
        <span className={s.statLabel}>Gider</span>
        <span className={`${s.statValue} ${s.red}`}>{formatMoney(summary.expense)}</span>
      </div>
      <div className={s.statCard}>
        <span className={s.statLabel}>Net</span>
        <span className={`${s.statValue} ${summary.net < 0 ? s.red : ''}`}>{formatMoney(summary.net)}</span>
      </div>
      <div className={s.statCard}>
        <span className={s.statLabel}>Kasada olması gereken nakit</span>
        <span className={s.statValue}>{formatMoney(view.expectedCash)}</span>
      </div>
      <Link to="/veresiye" className={s.statCard}>
        <span className={s.statLabel}>Müşteri alacağı ›</span>
        <span className={`${s.statValue} ${view.receivables ? s.red : ''}`}>{formatMoney(view.receivables)}</span>
      </Link>
      <Link to="/dukkan/parcacilar" className={s.statCard}>
        <span className={s.statLabel}>Parçacı borcu ›</span>
        <span className={`${s.statValue} ${view.supplierDebt ? s.amber : ''}`}>{formatMoney(view.supplierDebt)}</span>
      </Link>
      <Link to="/dukkan/stok" className={`${s.statCard} ${s.cardWide}`}>
        <span className={s.statLabel}>Kritik stok ›</span>
        <span className={`${s.statValue} ${view.criticalStock ? s.amber : ''}`}>
          {view.criticalStock ? `${view.criticalStock} parça azaldı ya da bitti` : 'Sorun yok'}
        </span>
      </Link>
    </div>
  );
}

function MethodRow({ label, income, expense }: { label: string; income: number; expense: number }) {
  return (
    <>
      <span style={{ fontWeight: 600 }}>{label}</span>
      <span className={`${s.val} ${income ? s.green : ''}`}>{formatMoney(income)}</span>
      <span className={`${s.val} ${expense ? s.red : ''}`}>{formatMoney(expense)}</span>
    </>
  );
}

function EntryRow({ v, onDelete }: { v: CashEntryView; onDelete?: () => void }) {
  const e = v.entry;
  const isIn = e.direction === 'giris';
  const content = (
    <>
      <span className={`${s.arrow} ${isIn ? s.arrowIn : s.arrowOut}`} aria-hidden="true">
        {isIn ? '↓' : '↑'}
      </span>
      <span className={ss.grow}>
        <span className={ss.itemDesc}>{e.description}</span>
        <br />
        <span className={ss.small}>
          {CASH_CATEGORY_LABELS[e.category]} · {METHOD_LABELS[e.method]} · {timeOf(e.date)}
          {v.workOrderNo && e.workOrderId && (
            <>
              {' · '}
              <Link to={`/is-emri/${e.workOrderId}`} onClick={(ev) => ev.stopPropagation()}>
                {v.workOrderNo}
              </Link>
            </>
          )}
        </span>
      </span>
      <span className="num" style={{ fontWeight: 700, color: isIn ? 'var(--green)' : 'var(--red)' }}>
        {isIn ? '+' : '−'}
        {formatMoney(e.amount)}
      </span>
    </>
  );
  return onDelete ? (
    <button type="button" className={s.move} onClick={onDelete} aria-label={`${e.description}, silmek için dokunun`}>
      {content}
    </button>
  ) : (
    <div className={s.move}>{content}</div>
  );
}

function DiffText({ diff }: { diff: number }) {
  if (diff === 0) return <span className={`num ${s.green}`} style={{ fontWeight: 700 }}>Tam (0 ₺)</span>;
  return (
    <span className={`num ${diff < 0 ? s.red : s.amber}`} style={{ fontWeight: 700 }}>
      {diff < 0 ? `${formatMoney(-diff)} eksik` : `${formatMoney(diff)} fazla`}
    </span>
  );
}

const EXPENSE_CATEGORIES = (Object.keys(CASH_CATEGORY_LABELS) as CashCategory[]).filter((c) => c !== 'tahsilat');

function ExpenseSheet({ open, onClose, date }: { open: boolean; onClose: () => void; date: string }) {
  const run = useAction();
  const guard = useClosedDayGuard();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<CashCategory>('yemek_cay');
  const [method, setMethod] = useState<PaymentMethod>('nakit');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setAmount('');
      setCategory('yemek_cay');
      setMethod('nakit');
      setDescription('');
      setError(undefined);
    }
  }, [open]);

  const submit = async () => {
    const kurus = parseMoney(amount);
    if (!kurus) {
      setError('Tutarı yazın');
      return;
    }
    if (!(await guard(date))) return;
    const ok = await run(
      () => repo.addExpense({ amount: kurus, category, method, description, date: timestampFor(date) }),
      'Gider eklendi',
    );
    if (ok) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Gider ekle"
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
      {date !== dayKey() && <div className={ss.small}>{formatDayKey(date)} gününe yazılacak.</div>}
      <Field label="Tutar" error={error}>
        <MoneyInput value={amount} onChange={setAmount} data-autofocus />
      </Field>
      <Field label="Ne için?">
        <Select value={category} onChange={(e) => setCategory(e.target.value as CashCategory)}>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CASH_CATEGORY_LABELS[c]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Açıklama (isteğe bağlı)">
        <TextInput value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Örn. Elektrik faturası" />
      </Field>
      <Field label="Nasıl ödendi?" group>
        <Segmented label="Ödeme yöntemi" value={method} onChange={setMethod} options={METHOD_OPTIONS} />
      </Field>
    </BottomSheet>
  );
}

function DayCloseSheet({ open, onClose, view }: { open: boolean; onClose: () => void; view: CashDayView }) {
  const run = useAction();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setCounted('');
      setNote(view.dayClose?.note ?? '');
      setError(undefined);
    }
  }, [open, view.dayClose]);

  const countedKurus = counted.trim() ? parseMoney(counted) : null;
  const diff = countedKurus !== null ? countedKurus - view.expectedCash : null;

  const submit = async () => {
    if (countedKurus === null) {
      setError('Kasadaki nakdi sayıp yazın (hiç yoksa 0)');
      return;
    }
    const ok = await run(() => repo.closeDay({ date: view.date, countedCash: countedKurus, note }), 'Gün sonu kaydedildi');
    if (ok) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={view.dayClose ? 'Gün sonunu yeniden kapat' : 'Gün sonunu kapat'}
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            Kapat
          </Button>
        </>
      }
    >
      <div className={ss.small}>{formatDayKey(view.date)}</div>
      <div className={ss.grand} style={{ borderTop: 0, marginTop: 0, paddingTop: 0 }}>
        <span>Kasada olması gereken nakit</span>
        <span className="num">{formatMoney(view.expectedCash)}</span>
      </div>
      <div className={ss.small}>Önceki gün sonunda sayılan para + bugünkü nakit girişler − nakit çıkışlar. Kart ve havale sayılmaz.</div>
      <Field label="Kasada saydığınız nakit" error={error}>
        <MoneyInput value={counted} onChange={setCounted} data-autofocus />
      </Field>
      {diff !== null && (
        <div className={ss.grand}>
          <span>Fark</span>
          <DiffText diff={diff} />
        </div>
      )}
      <Field label="Not (isteğe bağlı)">
        <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="Örn. Bozuk para eksik" />
      </Field>
    </BottomSheet>
  );
}
