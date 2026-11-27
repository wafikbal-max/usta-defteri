import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { repo, type CustomerDetail } from '../data/repo';
import { CUSTOMER_SOURCE_LABELS } from '../domain/types';
import { useQuery } from '../hooks/useQuery';
import { gunAyYil } from '../lib/date';
import { formatDate, formatDateTime, formatMoney, formatShortDate } from '../lib/format';
import { formatPhone } from '../lib/phone';
import { whatsappLink } from '../lib/whatsapp';
import { openExternal } from '../hooks/useWhatsApp';
import { PaymentSheet } from '../screens/shared/PaymentSheet';
import { Button, WhatsAppIcon } from '../ui/Button';
import { Card, EmptyState, Loading, Money, Screen } from '../ui/Layout';
import { Plate } from '../ui/Plate';
import { StatusChip } from '../ui/Status';
import { MusteriFormu } from './MusteriFormu';
import { UYGULAMA_ETIKETI } from './MusterilerSayfasi';
import s from './panel.module.css';

type Sekme = 'zaman' | 'araclar' | 'isler' | 'cari';
const SEKMELER: { id: Sekme; etiket: string }[] = [
  { id: 'zaman', etiket: 'Zaman çizelgesi' },
  { id: 'araclar', etiket: 'Araçlar' },
  { id: 'isler', etiket: 'İş emirleri' },
  { id: 'cari', etiket: 'Cari' },
];

/** Müşteri sayfası: solda kişi kartı, sağda zaman çizelgesi / araçlar / iş emirleri / cari */
export function MusteriDetaySayfasi({ davetDugmesi }: { davetDugmesi?: (d: CustomerDetail) => ReactNode }) {
  const { id = '' } = useParams();
  const { data: d, loading } = useQuery(() => repo.getCustomerDetail(id), [id]);
  const [sekme, setSekme] = useState<Sekme>('zaman');
  const [duzenle, setDuzenle] = useState(false);
  const [odeme, setOdeme] = useState(false);

  if (loading && !d) return <Screen title="Müşteri" back><Loading /></Screen>;
  if (!d) return <Screen title="Müşteri" back><EmptyState title="Müşteri bulunamadı" /></Screen>;
  const c = d.customer;

  return (
    <Screen title={c.name} subtitle={c.companyTitle} back>
      <div className={s.detay}>
        <div className={s.kart}>
          <Card>
            <div className={s.bakiye}>
              <span className={s.soluk}>Bakiye</span>
              <Money value={d.balance} tone="debt" className={s.bakiyeTutar} />
              {d.avgCollectionDays !== null && <span className={s.soluk}>Ortalama {d.avgCollectionDays} günde öder</span>}
            </div>
            <div className={s.dugmeler}>
              <Button variant="primary" onClick={() => setOdeme(true)}>
                Ödeme al
              </Button>
              {c.whatsappConsent && (
                <Button variant="whatsapp" icon={<WhatsAppIcon />} onClick={() => openExternal(whatsappLink(c.phone, ''))}>
                  WhatsApp
                </Button>
              )}
            </div>
          </Card>
          <Card>
            <Bilgi etiket="Telefon">
              <a href={`tel:+${c.phone}`}>{formatPhone(c.phone)}</a>
              {c.whatsappConsent ? '' : ' (WhatsApp yok)'}
            </Bilgi>
            {c.phone2 && <Bilgi etiket="İkinci telefon">{formatPhone(c.phone2)}</Bilgi>}
            {(c.address || c.city) && <Bilgi etiket="Adres">{[c.address, c.district, c.city].filter(Boolean).join(', ')}</Bilgi>}
            {c.kind === 'firma' && (
              <Bilgi etiket="Firma">
                {[c.companyTitle, c.taxOffice && `${c.taxOffice} V.D.`, c.taxNo].filter(Boolean).join(' · ')}
              </Bilgi>
            )}
            {c.birthday && <Bilgi etiket="Doğum günü">{gunAyYil(c.birthday)}</Bilgi>}
            {c.source && <Bilgi etiket="Bizi nereden buldu">{CUSTOMER_SOURCE_LABELS[c.source]}{c.sourceNote ? ` — ${c.sourceNote}` : ''}</Bilgi>}
            <Bilgi etiket="KVKK rızası">{c.kvkkConsentAt ? formatDate(c.kvkkConsentAt) : 'Yok'}</Bilgi>
            <Bilgi etiket="Kampanya izni">{c.campaignConsentAt ? formatDate(c.campaignConsentAt) : 'Yok'}</Bilgi>
            <Bilgi etiket="Uygulama">{UYGULAMA_ETIKETI[d.appStatus] === '—' ? 'Kullanmıyor' : UYGULAMA_ETIKETI[d.appStatus]}</Bilgi>
            {c.note && <p className={s.not}>{c.note}</p>}
            <div className={s.dugmeler}>
              <Button onClick={() => setDuzenle(true)}>Düzenle</Button>
              {davetDugmesi?.(d)}
            </div>
          </Card>
        </div>

        <div className={s.sekmeAlani}>
          <div className={s.suzgec} role="tablist" aria-label="Müşteri bölümleri">
            {SEKMELER.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={sekme === t.id} className={sekme === t.id ? s.cipAktif : s.cip} onClick={() => setSekme(t.id)}>
                {t.etiket}
              </button>
            ))}
          </div>
          {sekme === 'zaman' && <Zaman d={d} />}
          {sekme === 'araclar' && <Araclar d={d} />}
          {sekme === 'isler' && <Isler d={d} />}
          {sekme === 'cari' && <Cari d={d} />}
        </div>
      </div>

      <MusteriFormu open={duzenle} onClose={() => setDuzenle(false)} musteri={c} />
      <PaymentSheet open={odeme} onClose={() => setOdeme(false)} customer={c} balance={d.balance} suggested={Math.max(d.balance, 0)} />
    </Screen>
  );
}

function Bilgi({ etiket, children }: { etiket: string; children: ReactNode }) {
  return (
    <div className={s.bilgi}>
      <span className={s.soluk}>{etiket}</span>
      <span>{children}</span>
    </div>
  );
}

function Zaman({ d }: { d: CustomerDetail }) {
  const navigate = useNavigate();
  if (d.timeline.length === 0) return <EmptyState title="Henüz kayıt yok" />;
  return (
    <ol className={s.zaman}>
      {d.timeline.map((o, i) => (
        <li key={i} className={s.zamanOge}>
          <span className={s.zamanTarih}>{formatDateTime(o.tarih)}</span>
          <div className={s.zamanGovde}>
            {o.workOrderId ? (
              <button type="button" className={s.bagla} onClick={() => navigate(`/is-emri/${o.workOrderId}`)}>
                {o.baslik}
              </button>
            ) : (
              <span className={s.zamanBaslik}>{o.baslik}</span>
            )}
            {o.ayrinti && <span className={s.soluk}>{o.ayrinti}</span>}
          </div>
          {o.tutar !== undefined && <span className={`num ${o.tur === 'borc' ? s.borc : ''}`}>{formatMoney(o.tutar)}</span>}
        </li>
      ))}
    </ol>
  );
}

function Araclar({ d }: { d: CustomerDetail }) {
  const navigate = useNavigate();
  if (d.vehicles.length === 0) return <EmptyState title="Araç yok" />;
  return (
    <table className={s.tablo}>
      <tbody>
        {d.vehicles.map(({ vehicle: v, current }) => (
          <tr key={v.id} tabIndex={0} onClick={() => navigate(`/arac/${v.id}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/arac/${v.id}`)}>
            <td><Plate plate={v.plate} size="sm" /></td>
            <td>{v.brand} {v.model}</td>
            <td className={s.soluk}>{current ? 'Şu an onda' : 'Devredildi'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Isler({ d }: { d: CustomerDetail }) {
  const navigate = useNavigate();
  if (d.workOrders.length === 0) return <EmptyState title="İş emri yok" />;
  return (
    <table className={s.tablo}>
      <tbody>
        {d.workOrders.map((r) => (
          <tr key={r.workOrder.id} tabIndex={0} onClick={() => navigate(`/is-emri/${r.workOrder.id}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/is-emri/${r.workOrder.id}`)}>
            <td className="num">{r.workOrder.no}</td>
            <td><Plate plate={r.vehicle.plate} size="sm" /></td>
            <td>{r.workOrder.complaint || '—'}</td>
            <td><StatusChip status={r.workOrder.status} /></td>
            <td className={`num ${s.sag}`}>{formatMoney(r.totals.gross)}</td>
            <td className={s.soluk}>{formatShortDate(r.workOrder.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Cari({ d }: { d: CustomerDetail }) {
  if (d.ledger.length === 0) return <EmptyState title="Cari hareket yok" />;
  return (
    <table className={s.tablo}>
      <thead>
        <tr>
          <th>Tarih</th>
          <th>Hareket</th>
          <th className={s.sag}>Tutar</th>
        </tr>
      </thead>
      <tbody>
        {[...d.ledger].reverse().map((l) => (
          <tr key={l.id}>
            <td className={s.soluk}>{formatShortDate(l.date)}</td>
            <td>{l.kind === 'borc' ? 'Borç' : 'Ödeme'}{l.note ? ` — ${l.note}` : ''}</td>
            <td className={`num ${s.sag} ${l.kind === 'borc' ? s.borc : ''}`}>{l.kind === 'odeme' ? '−' : ''}{formatMoney(l.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
