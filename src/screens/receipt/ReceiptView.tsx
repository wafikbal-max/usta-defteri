import { APPROVAL_VIA_TEXT, type Receipt } from '../../domain/receipt';
import { formatMoney } from '../../lib/format';
import { formatPhone } from '../../lib/phone';
import { Plate } from '../../ui/Plate';
import s from './receipt.module.css';

const fmtDate = (iso: string) => new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/**
 * Servis fişinin ekrandaki / yazdırılan hali. PDF ile aynı içerik.
 * Sadece Receipt tipini kullanır: alış fiyatı, kâr gibi iç bilgiler bu tipte yok.
 */
export function ReceiptView({ r }: { r: Receipt }) {
  return (
    <article className={s.paper} aria-label={`Servis fişi ${r.no}`}>
      <header className={s.head}>
        <div>
          <div className={s.shopName}>{r.shop.name}</div>
          {r.shop.address && <div className={s.muted}>{r.shop.address}</div>}
          {r.shop.phone && <div className={s.muted}>Tel: {formatPhone(r.shop.phone)}</div>}
          {(r.shop.taxOffice || r.shop.taxNo) && (
            <div className={s.muted}>
              Vergi dairesi: {r.shop.taxOffice} · Vergi no: {r.shop.taxNo}
            </div>
          )}
        </div>
        <div className={s.titleBox}>
          <div className={s.title}>SERVİS FİŞİ</div>
          <div>
            <strong>Fiş no: {r.no}</strong>
          </div>
          <div>Tarih: {fmtDate(r.date)}</div>
        </div>
      </header>

      <section className={s.parties}>
        <div>
          <div className={s.label}>MÜŞTERİ</div>
          <div className={s.strong}>{r.customer.name}</div>
          <div>{formatPhone(r.customer.phone)}</div>
        </div>
        <div>
          <div className={s.label}>ARAÇ</div>
          <Plate plate={r.vehicle.plate} size="sm" />
          <div>
            {r.vehicle.brand} {r.vehicle.model}
          </div>
          <div className={s.muted}>
            {[r.vehicle.year ? `Model yılı: ${r.vehicle.year}` : '', r.vehicle.km ? `Km: ${r.vehicle.km.toLocaleString('tr-TR')}` : '']
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>
      </section>

      {r.complaint && (
        <section>
          <div className={s.label}>MÜŞTERİ ŞİKAYETİ</div>
          <div>{r.complaint}</div>
        </section>
      )}

      <table className={s.table}>
        <thead>
          <tr>
            <th>Tür</th>
            <th>Açıklama</th>
            <th className={s.num}>Adet</th>
            <th className={s.num}>Birim fiyat</th>
            <th className={s.num}>KDV %</th>
            <th className={s.num}>Tutar</th>
          </tr>
        </thead>
        <tbody>
          {r.lines.length === 0 && (
            <tr>
              <td colSpan={6} className={s.muted}>
                Kalem yok
              </td>
            </tr>
          )}
          {r.lines.map((l, i) => (
            <tr key={i}>
              <td>{l.type}</td>
              <td>{l.description}</td>
              <td className={s.num}>{String(l.qty).replace('.', ',')}</td>
              <td className={s.num}>{formatMoney(l.unitPrice)}</td>
              <td className={s.num}>%{l.vatRate}</td>
              <td className={s.num}>{formatMoney(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className={s.totals}>
        <tbody>
          <tr>
            <td>Ara toplam (KDV hariç)</td>
            <td className={s.num}>{formatMoney(r.totals.net)}</td>
          </tr>
          <tr>
            <td>KDV</td>
            <td className={s.num}>{formatMoney(r.totals.vat)}</td>
          </tr>
          <tr className={s.grand}>
            <td>Genel toplam</td>
            <td className={s.num}>{formatMoney(r.totals.gross)}</td>
          </tr>
          <tr>
            <td>Ödenen</td>
            <td className={s.num}>{formatMoney(r.totals.paid)}</td>
          </tr>
          <tr className={s.strong}>
            <td>Kalan</td>
            <td className={s.num}>{formatMoney(r.totals.remaining)}</td>
          </tr>
        </tbody>
      </table>

      {r.approval && (
        <p className={s.muted}>
          Müşteri onayı: {fmtDateTime(r.approval.decidedAt)} – {APPROVAL_VIA_TEXT[r.approval.via]}
        </p>
      )}

      <section className={s.signs}>
        <div>
          <div className={s.signLine} />
          Teslim eden
        </div>
        <div>
          <div className={s.signLine} />
          Teslim alan
        </div>
      </section>

      <footer className={s.foot}>Bu belge fatura yerine geçmez.</footer>
    </article>
  );
}
