import { useNavigate } from 'react-router-dom';
import { repo, type WorkOrderDetail } from '../../data/repo';
import { formatDateTime } from '../../lib/format';
import { trackingUrl } from '../../lib/trackingUrl';
import { supabase } from '../../giris/istemci';
import { Button } from '../../ui/Button';
import { useAction, useConfirm, useToast } from '../../ui/feedback';
import { Card, Section } from '../../ui/Layout';
import s from '../screens.module.css';

/** Müşteri takip bağlantısı: müşteri gözüyle gör, kopyala, iptal et */
export function TrackingSection({ d }: { d: WorkOrderDetail }) {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const run = useAction();
  const woId = d.workOrder.id;
  const token = d.trackingToken;

  const ensureToken = () => repo.getOrCreateTrackingLink(woId);

  const preview = async () => {
    const t = await ensureToken();
    navigate(`/takip/${t}`, { state: { fromUsta: `/is-emri/${woId}` } });
  };

  const copy = async () => {
    const url = trackingUrl(await ensureToken());
    try {
      await navigator.clipboard.writeText(url);
      toast('Takip bağlantısı kopyalandı');
    } catch {
      toast('Kopyalanamadı. Bağlantı aşağıda yazıyor, basılı tutup kopyalayın.', 'error');
    }
  };

  const revoke = async () => {
    const yes = await confirm({
      title: 'Bağlantı iptal edilsin mi?',
      message: 'Müşteriye gönderilen bağlantı artık açılmaz. Yeniden paylaşırsanız yeni bir bağlantı üretilir.',
      confirmText: 'İptal et',
      danger: true,
    });
    if (yes) await run(() => repo.revokeTrackingLink(woId), 'Bağlantı iptal edildi');
  };

  return (
    <Section title="Müşteri takibi">
      <Card>
        <div className={s.stack}>
          <div className={s.small}>
            Müşteri bu bağlantıyla aracının durumunu görür, teklifi onaylar ve fişi indirir.
            {supabase === null && ' Şimdilik veriler bu cihazda olduğu için bağlantı sadece bu cihazda açılır.'}
          </div>
          {token && (
            <div className={s.small} style={{ wordBreak: 'break-all', userSelect: 'all', color: 'var(--text)' }}>
              {trackingUrl(token)}
            </div>
          )}
          <div className={s.actions}>
            <Button variant="primary" onClick={preview}>
              Müşteri gözüyle gör
            </Button>
            <Button onClick={copy}>Takip linkini kopyala</Button>
          </div>
          {token && (
            <Button variant="ghost" small onClick={revoke} style={{ color: 'var(--red)', alignSelf: 'flex-start' }}>
              Linki iptal et
            </Button>
          )}
        </div>
      </Card>
    </Section>
  );
}

/** Sonuçlanmış teklifler ve kararın hangi yolla verildiği */
export function QuoteHistory({ d }: { d: WorkOrderDetail }) {
  const decided = d.quotes.filter((q) => q.status !== 'bekliyor' && q.decidedAt);
  if (decided.length === 0) return null;
  return (
    <Section title="Teklifler">
      <Card>
        {decided.map((q) => {
          const ok = q.status === 'onaylandi';
          const viaText =
            q.decidedVia === 'musteri_link'
              ? `Müşteri bağlantısı üzerinden ${ok ? 'onayladı' : 'reddetti'}`
              : 'Usta tarafından işaretlendi';
          return (
            <div key={q.id} className={s.totalRow} style={{ padding: '6px 0', alignItems: 'center', gap: 8 }}>
              <span>
                <span className={`${s.tag} ${ok ? s.tagGreen : s.tagRed}`}>{ok ? 'Onaylandı' : 'Reddedildi'}</span>{' '}
                <span style={{ color: 'var(--text)', fontWeight: 600 }}>{viaText}</span>
                <br />
                <span className={s.small}>
                  {formatDateTime(q.decidedAt!)} · {q.itemIds.length} kalem
                </span>
              </span>
            </div>
          );
        })}
      </Card>
    </Section>
  );
}
