import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { takipRepo } from '../../data/takipRepo';
import { supabase } from '../../giris/istemci';
import type { PublicWorkOrderView } from '../../domain/tracking';
import { useQuery } from '../../hooks/useQuery';
import { formatMoney } from '../../lib/format';
import { formatPhone } from '../../lib/phone';
import { formatPlate } from '../../lib/plate';
import { whatsappLink } from '../../lib/whatsapp';
import { createReceiptPdfFile, downloadFile } from '../../pdf/browserPdf';
import { Button, WhatsAppIcon } from '../../ui/Button';
import { useAction, useConfirm } from '../../ui/feedback';
import { Plate } from '../../ui/Plate';
import s from './tracking.module.css';

const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const fmtQty = (n: number) => String(n).replace('.', ',');

/** Bulut yapılandırması varsa oturumdan bağımsız Supabase, yoksa demo repo (giriş beklenmez) */
const takip = takipRepo(supabase);

/**
 * Müşterinin, giriş yapmadan bağlantıyla açtığı sayfa: /takip/:token
 * Uygulama menüsü ve alt sekme çubuğu yok. Veri yalnızca
 * getPublicWorkOrderView'dan gelir (iç bilgiler o tipte yok); kaynak takipRepo'dur (giriş gerekmez).
 */
export function TrackingScreen() {
  const { token = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const fromUsta = (location.state as { fromUsta?: string } | null)?.fromUsta;
  // Karar verilince görünüm yeniden okunur (bulut repo'su ekrandaki `repo` aboneliğine haber vermez)
  const [surum, setSurum] = useState(0);
  const { data: view, loading } = useQuery(() => takip.getPublicWorkOrderView(token), [token, surum]);

  return (
    <div className={s.page}>
      {fromUsta && (
        // Sadece usta "Müşteri gözüyle gör" ile geldiyse görünür; müşterinin açtığı bağlantıda yok
        <button type="button" className={s.ustaBar} onClick={() => navigate(fromUsta)}>
          ← Usta ekranına dön <span>(bu çubuğu müşteri görmez)</span>
        </button>
      )}
      <main className={s.main}>
        {loading && view === undefined ? (
          <div className={s.loading}>Yükleniyor…</div>
        ) : view ? (
          <TrackingContent view={view} token={token} kararVerildi={() => setSurum((n) => n + 1)} />
        ) : (
          <div className={s.invalid}>
            <div className={s.invalidIcon} aria-hidden="true">
              !
            </div>
            <p>Bu bağlantının süresi dolmuş ya da geçersiz. Lütfen servisle iletişime geçin.</p>
          </div>
        )}
      </main>
    </div>
  );
}

function TrackingContent({ view, token, kararVerildi }: { view: PublicWorkOrderView; token: string; kararVerildi: () => void }) {
  const [downloading, setDownloading] = useState(false);
  const plateText = formatPlate(view.vehicle.plate);

  const downloadPdf = async () => {
    setDownloading(true);
    try {
      downloadFile(await createReceiptPdfFile(view.receipt));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <header className={s.header}>
        <div className={s.shopName}>{view.shop.name}</div>
        <Plate plate={view.vehicle.plate} size="lg" />
        <div className={s.model}>
          {view.vehicle.brand} {view.vehicle.model}
        </div>
        <div className={s.small}>İş emri {view.workOrderNo}</div>
      </header>

      <QuoteCard view={view} token={token} kararVerildi={kararVerildi} />

      <section className={s.card}>
        <h2 className={s.h2}>Aracınızın durumu</h2>
        <ol className={s.timeline}>
          {view.timeline.map((step) => (
            <li key={step.status} className={`${s.step} ${s[step.state]}`}>
              <span className={s.dot} aria-hidden="true">
                {step.state === 'done' ? '✓' : ''}
              </span>
              <span className={s.stepText}>
                <span className={s.stepLabel}>{step.label}</span>
                <span className={s.small}>{step.at ? fmtDateTime(step.at) : step.state === 'todo' ? '' : '—'}</span>
              </span>
              {step.state === 'current' && <span className={s.nowTag}>Şu an</span>}
            </li>
          ))}
        </ol>
      </section>

      <section className={s.card}>
        <h2 className={s.h2}>Yapılan işlemler</h2>
        {view.items.length === 0 ? (
          <p className={s.small}>Henüz işlem eklenmedi.</p>
        ) : (
          <ul className={s.lines}>
            {view.items.map((l, i) => (
              <li key={i}>
                <span>
                  {l.description}
                  {l.qty !== 1 && <span className={s.small}> × {fmtQty(l.qty)}</span>}
                </span>
                <span className="num">{formatMoney(l.total)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className={s.totals}>
          <div>
            <span>Toplam (KDV dahil)</span>
            <strong className="num">{formatMoney(view.totals.gross)}</strong>
          </div>
          <div>
            <span>Ödenen</span>
            <span className="num">{formatMoney(view.totals.paid)}</span>
          </div>
          <div className={s.remaining}>
            <span>Kalan</span>
            <strong className="num">{formatMoney(view.totals.remaining)}</strong>
          </div>
        </div>
        <Button block onClick={downloadPdf} disabled={downloading}>
          {downloading ? 'Hazırlanıyor…' : 'Servis fişini indir (PDF)'}
        </Button>
      </section>

      {view.shop.phone && (
        <section className={s.contact}>
          <a className={s.callBtn} href={`tel:+${view.shop.phone}`}>
            Dükkanı ara
            <span>{formatPhone(view.shop.phone)}</span>
          </a>
          <a
            className={s.waBtn}
            href={whatsappLink(view.shop.phone, `Merhaba, ${plateText} plakalı aracım hakkında yazıyorum.`)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsAppIcon /> WhatsApp'tan yaz
          </a>
        </section>
      )}
    </>
  );
}

/** Bekleyen teklif kartı ya da verilmiş kararın kilitli hali */
function QuoteCard({ view, token, kararVerildi }: { view: PublicWorkOrderView; token: string; kararVerildi: () => void }) {
  const run = useAction();
  const confirm = useConfirm();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const q = view.pendingQuote;

  if (!q) {
    const d = view.lastDecision;
    if (!d) return null;
    const approved = d.decision === 'onaylandi';
    return (
      <section className={`${s.card} ${approved ? s.decidedOk : s.decidedNo}`}>
        <div className={s.decidedTitle}>
          {approved ? '✓ Onayınız alındı' : 'Onaylamadınız'} – {fmtDateTime(d.decidedAt)}
        </div>
        <p className={s.small}>{d.via === 'musteri_link' ? 'Bu bağlantı üzerinden verildi.' : 'Servis tarafından kaydedildi.'}</p>
      </section>
    );
  }

  const decide = async (decision: 'onaylandi' | 'reddedildi') => {
    if (decision === 'reddedildi') {
      const yes = await confirm({
        title: 'Onaylamıyor musunuz?',
        message: 'Servis, bu işlemleri onaylamadığınızı görecek ve sizinle iletişime geçecek.',
        confirmText: 'Onaylamıyorum',
        danger: true,
      });
      if (!yes) return;
    }
    setBusy(true);
    const ok = await run(
      () => takip.decideQuoteViaLink(token, q.id, decision, { userAgent: navigator.userAgent }),
      decision === 'onaylandi' ? 'Onayınız alındı' : 'Kararınız iletildi',
    );
    setBusy(false);
    if (ok) kararVerildi();
  };

  return (
    <section className={`${s.card} ${s.quote}`}>
      <h2 className={s.quoteTitle}>Onayınız bekleniyor</h2>
      <p className={s.small}>Servis aracınızda aşağıdaki işlemlerin yapılmasını öneriyor.</p>
      <ul className={s.lines}>
        {q.items.map((l, i) => (
          <li key={i}>
            <span>
              {l.description}
              {l.qty !== 1 && <span className={s.small}> × {fmtQty(l.qty)}</span>}
            </span>
            <span className="num">{formatMoney(l.total)}</span>
          </li>
        ))}
      </ul>
      <div className={s.quoteTotal}>
        <span>Toplam (KDV dahil)</span>
        <strong className="num">{formatMoney(q.total)}</strong>
      </div>
      <label className={s.consent}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>Yukarıdaki işlemleri ve {formatMoney(q.total)} toplam tutarı onaylıyorum.</span>
      </label>
      <div className={s.decide}>
        <Button variant="success" disabled={!agreed || busy} onClick={() => decide('onaylandi')}>
          Onaylıyorum
        </Button>
        <Button disabled={busy} onClick={() => decide('reddedildi')}>
          Onaylamıyorum
        </Button>
      </div>
    </section>
  );
}
