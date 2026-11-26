/**
 * Müşteri takip bağlantısı kuralları (saf fonksiyonlar).
 *
 * Bu dosya ileride Supabase'de sunucu fonksiyonuna (RPC) dönüşecek kısmın
 * mantığıdır: girdi olarak kayıtları alır, çıktı üretir; veritabanına,
 * tarayıcıya ya da React'e dokunmaz. Zaman bile parametre olarak gelir.
 */
import { approvedTotals, lineNet, lineVat, totals } from './money';
import { buildReceipt, type Receipt } from './receipt';
import type {
  Customer,
  ISODate,
  Kurus,
  LedgerEntry,
  Quote,
  QuoteDecider,
  QuoteDecision,
  Shop,
  TrackingLink,
  Vehicle,
  WorkOrder,
  WorkOrderItem,
  WorkOrderStatus,
  WorkOrderStatusLog,
} from './types';
import { WORK_ORDER_STATUSES } from './types';

export const LINK_VALID_DAYS_AFTER_DELIVERY = 30;

/**
 * Tahmin edilemez token: 32 bayt kriptografik rastgele değer, base64url.
 * 32 bayt = 256 bit → 43 karakter (dolgu "=" olmadan).
 */
export function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Teslim tarihinden 30 gün sonrası */
export function linkExpiry(deliveredAt: ISODate | null): ISODate | null {
  if (!deliveredAt) return null;
  const d = new Date(deliveredAt);
  d.setDate(d.getDate() + LINK_VALID_DAYS_AFTER_DELIVERY);
  return d.toISOString();
}

/** İptal edilmemiş ve süresi dolmamış mı? */
export function isLinkActive(link: Pick<TrackingLink, 'revokedAt' | 'expiresAt'>, now: Date): boolean {
  if (link.revokedAt) return false;
  if (link.expiresAt && now.getTime() >= new Date(link.expiresAt).getTime()) return false;
  return true;
}

// ---------- Müşteriye gösterilen görünüm ----------

export const CUSTOMER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  kabul: 'Kabul edildi',
  serviste: 'Serviste',
  onay_bekliyor: 'Onayınız bekleniyor',
  hazir: 'Hazır',
  teslim: 'Teslim edildi',
};

export interface TimelineStep {
  status: WorkOrderStatus;
  label: string;
  /** Bu adıma en son ne zaman gelindi (gelinmediyse null) */
  at: ISODate | null;
  state: 'done' | 'current' | 'todo';
}

/**
 * Durum çizelgesi. Şu anki duruma kadar olan adımlar "done", şu anki
 * "current". Her adımın saati o duruma EN SON geçilen andır
 * (usta ileri-geri gittiyse son hali görünür). Hiç teklif istenmediyse
 * "Onayınız bekleniyor" adımı tarihsiz geçilmiş görünür.
 */
export function buildTimeline(
  logs: Pick<WorkOrderStatusLog, 'status' | 'changedAt'>[],
  current: WorkOrderStatus,
  /** En son teklif kararı. Onaydan sonra iş "serviste"ye döner; onay adımı yine de tamamlanmış görünmeli. */
  decision?: { decision: QuoteDecision; decidedAt: ISODate } | null,
): TimelineStep[] {
  const idx = WORK_ORDER_STATUSES.indexOf(current);
  const lastQuoteSent = logs.filter((l) => l.status === 'onay_bekliyor').map((l) => l.changedAt).sort().at(-1);
  // Karar, en son gönderilen tekliften sonra verildiyse onay adımı tamamlanmıştır
  const decided = decision && lastQuoteSent && decision.decidedAt >= lastQuoteSent && current !== 'onay_bekliyor' ? decision : null;
  return WORK_ORDER_STATUSES.map((status, i) => {
    if (status === 'onay_bekliyor' && decided) {
      return {
        status,
        label: decided.decision === 'onaylandi' ? 'Onayınız alındı' : 'Onaylamadınız',
        at: decided.decidedAt,
        state: 'done' as const,
      };
    }
    const last = logs
      .filter((l) => l.status === status)
      .map((l) => l.changedAt)
      .sort()
      .at(-1);
    return {
      status,
      label: CUSTOMER_STATUS_LABELS[status],
      at: i <= idx ? (last ?? null) : null,
      state: i < idx ? 'done' : i === idx ? 'current' : 'todo',
    };
  });
}

export interface PublicLine {
  description: string;
  qty: number;
  /** KDV dahil satır tutarı */
  total: Kurus;
}

const toPublicLine = (i: WorkOrderItem): PublicLine => ({
  description: i.description,
  qty: i.qty,
  total: lineNet(i) + lineVat(i),
});

/**
 * Onay metni: müşteriye gösterilen ve ApprovalRecord'a aynen yazılan metin.
 * Ekranda gösterilen ile kaydedilen birebir aynı olsun diye tek yerden üretilir.
 */
export function buildConsentText(input: { workOrderNo: string; plate: string; lines: PublicLine[]; total: Kurus }): string {
  const fmt = (k: Kurus) => {
    const lira = Math.floor(Math.abs(k) / 100);
    const kurus = Math.abs(k) % 100;
    return `${lira.toLocaleString('tr-TR')}${kurus ? ',' + String(kurus).padStart(2, '0') : ''} ₺`;
  };
  const lines = input.lines.map((l) => `- ${l.description} (${String(l.qty).replace('.', ',')} adet): ${fmt(l.total)}`);
  return [
    `İş emri ${input.workOrderNo}, plaka ${input.plate}`,
    ...lines,
    `Yukarıdaki işlemleri ve ${fmt(input.total)} toplam tutarı onaylıyorum.`,
  ].join('\n');
}

/**
 * Müşteriye gösterilecek görünüm. İçinde SADECE burada açıkça seçilen
 * alanlar var: alış fiyatı, maliyet, kâr, stok, kasa, parçacı, diğer
 * müşteriler kesinlikle yok. Test bu alan listesini doğrular.
 */
export interface PublicWorkOrderView {
  shop: { name: string; phone: string };
  vehicle: { plate: string; brand: string; model: string };
  workOrderNo: string;
  status: WorkOrderStatus;
  timeline: TimelineStep[];
  items: PublicLine[];
  totals: { gross: Kurus; paid: Kurus; remaining: Kurus };
  pendingQuote: { id: string; items: PublicLine[]; total: Kurus; sentAt: ISODate; consentText: string } | null;
  /** En son karara bağlanan teklif (karar kartını kilitli göstermek için) */
  lastDecision: { quoteId: string; decision: QuoteDecision; decidedAt: ISODate; via: QuoteDecider } | null;
  /** Fiş PDF'ini üretmek için veri (PDF tarayıcıda bundan üretilir) */
  receipt: Receipt;
}

export interface PublicViewInput {
  link: TrackingLink | null | undefined;
  now: Date;
  shop: Shop;
  workOrder: WorkOrder;
  vehicle: Vehicle;
  customer: Customer;
  items: WorkOrderItem[];
  quotes: Quote[];
  ledger: LedgerEntry[];
  logs: WorkOrderStatusLog[];
}

/** Token geçersiz, iptal edilmiş ya da süresi dolmuşsa null */
export function buildPublicView(input: PublicViewInput): PublicWorkOrderView | null {
  const { link, now, workOrder: wo } = input;
  if (!link || link.workOrderId !== wo.id || !isLinkActive(link, now)) return null;

  const receipt = buildReceipt(input);
  // Veritabanı kayıtları rastgele (uuid) sırayla döner: eklenme sırasına diz
  const items = [...input.items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const pending = input.quotes.find((q) => q.status === 'bekliyor') ?? null;
  const pendingItems = pending
    ? pending.itemIds.map((id) => items.find((i) => i.id === id)).filter((i): i is WorkOrderItem => !!i)
    : [];
  const pendingLines = pendingItems.map(toPublicLine);
  const pendingTotal = totals(pendingItems).gross;
  const decided = input.quotes
    .filter((q) => q.status !== 'bekliyor' && q.decidedAt)
    .sort((a, b) => b.decidedAt!.localeCompare(a.decidedAt!))[0];

  return {
    shop: { name: input.shop.name, phone: input.shop.phone },
    vehicle: { plate: input.vehicle.plate, brand: input.vehicle.brand, model: input.vehicle.model },
    workOrderNo: wo.no,
    status: wo.status,
    timeline: buildTimeline(
      input.logs,
      wo.status,
      decided ? { decision: decided.status as QuoteDecision, decidedAt: decided.decidedAt! } : null,
    ),
    items: items.filter((i) => i.approved).map(toPublicLine),
    totals: { gross: approvedTotals(items).gross, paid: receipt.totals.paid, remaining: receipt.totals.remaining },
    pendingQuote: pending
      ? {
          id: pending.id,
          items: pendingLines,
          total: pendingTotal,
          sentAt: pending.sentAt,
          consentText: buildConsentText({ workOrderNo: wo.no, plate: input.vehicle.plate, lines: pendingLines, total: pendingTotal }),
        }
      : null,
    lastDecision: decided
      ? { quoteId: decided.id, decision: decided.status as QuoteDecision, decidedAt: decided.decidedAt!, via: decided.decidedVia ?? 'usta' }
      : null,
    receipt,
  };
}

/** Teklif kararından önceki kontroller; sorun varsa Türkçe hata metni döner */
export function checkQuoteDecision(input: {
  link?: TrackingLink | null;
  now: Date;
  quote: Quote | undefined;
  workOrderId?: string;
}): string | null {
  if (input.link !== undefined) {
    if (!input.link || !isLinkActive(input.link, input.now)) return 'Bu bağlantının süresi dolmuş ya da geçersiz.';
  }
  if (!input.quote) return 'Teklif bulunamadı.';
  if (input.workOrderId && input.quote.workOrderId !== input.workOrderId) return 'Teklif bulunamadı.';
  if (input.quote.status !== 'bekliyor') return 'Bu teklif için zaten karar verilmiş.';
  return null;
}

/** Onay kaydı için kalem satırları ve metin (usta ve müşteri yolu aynı metni yazar) */
export function consentFor(quote: Quote, items: WorkOrderItem[], workOrderNo: string, plate: string) {
  const qItems = quote.itemIds.map((id) => items.find((i) => i.id === id)).filter((i): i is WorkOrderItem => !!i);
  const lines = qItems.map(toPublicLine);
  return buildConsentText({ workOrderNo, plate, lines, total: totals(qItems).gross });
}

