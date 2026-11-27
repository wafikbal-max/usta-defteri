import { useNavigate } from 'react-router-dom';
import { repo, type WorkOrderSummary } from '../data/repo';
import { bugunOzeti } from '../domain/bugun';
import { useYetki } from '../giris/yetki';
import { buildTemplateVars, useWhatsApp } from '../hooks/useWhatsApp';
import { useQuery } from '../hooks/useQuery';
import { dayKey } from '../lib/date';
import { formatMoney, formatShortDate } from '../lib/format';
import { Button, WhatsAppIcon } from '../ui/Button';
import { Card, Loading, Screen, Section } from '../ui/Layout';
import { Plate } from '../ui/Plate';
import s from './panel.module.css';

/** Açık iş emirleri tek sorguyla (teslim dışı; sayfa boyu üst sınırı) */
const ACIK_SORGU = { status: 'acik' as const, limit: 200, offset: 0 };

/** Panel → Bugün: sayaç kartları, hazır/onay bekleyen listeleri, uzun süredir açık; kasa yetkisi varsa kasa özeti. */
export function BugunSayfasi() {
  const { kasaGorur } = useYetki();
  const { data: acik, loading } = useQuery(() => repo.listWorkOrders(ACIK_SORGU), []);
  // Sayaçlar ayrı sayaç sorgusundan: 200'den fazla açık iş emrinde de doğru
  const { data: sayi } = useQuery(() => repo.countOpenWorkOrders(), []);
  const ozet = bugunOzeti(acik ?? [], new Date());

  const sayaclar = [
    { etiket: 'Onay bekliyor', sayi: sayi?.onay_bekliyor ?? ozet.onayBekleyen.length, renk: s.sayacAmber },
    { etiket: 'Hazır', sayi: sayi?.hazir ?? ozet.hazir.length, renk: s.sayacYesil },
    { etiket: 'Serviste', sayi: sayi?.serviste ?? ozet.serviste.length, renk: s.sayacMavi },
    { etiket: 'Kabul', sayi: sayi?.kabul ?? ozet.kabul.length, renk: '' },
  ];

  return (
    <Screen title="Bugün">
      <div className={s.sayaclar}>
        {sayaclar.map((x) => (
          <div key={x.etiket} className={`${s.sayac} ${x.renk}`}>
            <span className={`num ${s.sayacSayi}`}>{x.sayi}</span>
            <span>{x.etiket}</span>
          </div>
        ))}
      </div>

      <div className={kasaGorur ? s.bugunIzgara : undefined}>
        <div>
          {loading && !acik ? (
            <Loading />
          ) : (
            <>
              <Section title="Hazır, teslim bekliyor">
                <Liste satirlar={ozet.hazir} bos="Teslim bekleyen araç yok." haberVer />
              </Section>
              <Section title="Onay bekleyen teklifler">
                <Liste satirlar={ozet.onayBekleyen} bos="Onay bekleyen teklif yok." />
              </Section>
              {ozet.uzunSuredir.length > 0 && (
                <Section title="3 günden uzun süredir açık">
                  <Liste satirlar={ozet.uzunSuredir} bos="" acilis />
                </Section>
              )}
            </>
          )}
        </div>
        {/* Kasa yetkisi yoksa bu sütun hiç çizilmez: istek de gitmez */}
        {kasaGorur && <KasaSutunu />}
      </div>
    </Screen>
  );
}

function Liste({ satirlar, bos, haberVer, acilis }: { satirlar: WorkOrderSummary[]; bos: string; haberVer?: boolean; acilis?: boolean }) {
  const navigate = useNavigate();
  if (satirlar.length === 0) return <p className={s.soluk}>{bos}</p>;
  return (
    <table className={s.tablo}>
      <tbody>
        {satirlar.map((r) => (
          <tr key={r.workOrder.id} tabIndex={0} onClick={() => navigate(`/is-emri/${r.workOrder.id}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/is-emri/${r.workOrder.id}`)}>
            <td>
              <Plate plate={r.vehicle.plate} size="sm" />
            </td>
            <td>
              <strong>{r.customer.name}</strong>
              <div className={s.soluk}>
                {r.workOrder.no} · {r.workOrder.complaint || '—'}
              </div>
            </td>
            <td className={s.soluk}>
              {acilis
                ? `${formatShortDate(r.workOrder.createdAt)} açıldı`
                : r.workOrder.readyAt && haberVer
                  ? `${formatShortDate(r.workOrder.readyAt)} hazır`
                  : ''}
            </td>
            <td className={`num ${s.sag}`}>{formatMoney(r.totals.gross)}</td>
            {haberVer && (
              <td className={s.sag} onClick={(e) => e.stopPropagation()}>
                <HaberVer satir={r} />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "Aracınız hazır" şablonuyla WhatsApp mesajı (mesaj kaydına yazılır) */
function HaberVer({ satir }: { satir: WorkOrderSummary }) {
  const send = useWhatsApp();
  const gonder = async () => {
    const shop = await repo.getShop();
    await send({
      templateKey: 'arac_hazir',
      customer: satir.customer,
      workOrderId: satir.workOrder.id,
      vars: buildTemplateVars({ shop, customer: satir.customer, vehicle: satir.vehicle, totals: satir.totals, complaint: satir.workOrder.complaint }),
    });
  };
  return (
    <Button small variant="whatsapp" icon={<WhatsAppIcon />} onClick={() => void gonder()}>
      WhatsApp ile haber ver
    </Button>
  );
}

function KasaSutunu() {
  const navigate = useNavigate();
  const { data: gun } = useQuery(() => repo.getCashDay(dayKey()), []);
  const { data: eksik = [] } = useQuery(() => repo.listItemsMissingCost(), []);
  return (
    <aside className={s.kart}>
      <Card>
        <div className={s.kart}>
          <strong>Bugünün kasası</strong>
          {!gun ? (
            <Loading />
          ) : (
            <div>
              {(
                [
                  ['Giriş', formatMoney(gun.summary.income)],
                  ['Çıkış', formatMoney(gun.summary.expense)],
                  ['Beklenen nakit', formatMoney(gun.expectedCash)],
                  ['Gün sonu', gun.dayClose ? 'Kapatıldı' : 'Açık'],
                ] as const
              ).map(([etiket, deger]) => (
                <div key={etiket} className={s.bilgi}>
                  <span className={s.soluk}>{etiket}</span>
                  <span className="num">{deger}</span>
                </div>
              ))}
            </div>
          )}
          <Button block onClick={() => navigate('/dukkan/kasa')}>
            Kasaya git
          </Button>
        </div>
      </Card>
      {eksik.length > 0 && (
        <Card>
          <div className={s.kart}>
            <strong className={s.uyari}>Alış fiyatı girilmemiş {eksik.length} parça</strong>
            {eksik.slice(0, 8).map((x) => (
              <Button key={x.item.id} small variant="ghost" onClick={() => navigate(`/is-emri/${x.workOrderId}`)}>
                {x.workOrderNo} · {x.item.description}
              </Button>
            ))}
          </div>
        </Card>
      )}
    </aside>
  );
}
