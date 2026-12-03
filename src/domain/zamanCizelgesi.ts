/**
 * Müşteri zaman çizelgesi: iş emirleri, durumlar, teklif kararları, cari, mesajlar, araç dönemleri ve davetler tek akışta.
 * Talep, cevap, kabul ve randevu olayları da bu akışta; Plan 6 acil çağrı ve kampanyayı ekler.
 */
import type { ApprovalRecord, ID, Kurus, LedgerEntry, MessageLog, PaymentMethod, WorkOrder, WorkOrderStatusLog } from './types';
import { formatDayKey } from '../lib/date';
import { ARALIK_ETIKETLERI, RANDEVU_DURUM_ETIKETLERI, type Aralik, type RandevuDurumu, type TalepDurumu, type TalepTuru } from './talep';
import { STATUS_LABELS } from './workOrder';

export interface ZamanHam {
  workOrders: WorkOrder[];
  statusHistory: WorkOrderStatusLog[];
  approvals: ApprovalRecord[];
  ledger: LedgerEntry[];
  messages: MessageLog[];
  ownerships: { vehicleId: ID; plate: string; from: string; to: string | null }[];
  invites: { createdAt: string; usedAt: string | null }[];
  /** Talepler (yalnız bulut; mesaj metinleri hiç gelmez) */
  requests: { id: ID; createdAt: string; tur: TalepTuru; aciklama: string; durum: TalepDurumu; kaynak: 'musteri' | 'dukkan' }[];
  /** ozet: cevapOzeti metni (veri katmanı hazırlar) */
  requestAnswers: { requestId: ID; createdAt: string; tur: string; ozet: string; acceptedAt: string | null }[];
  appointments: { id: ID; createdAt: string; gun: string; aralik: Aralik; durum: RandevuDurumu }[];
}

/** Sıra aynı zamanlı olayların sabit dizilişidir */
const TURLER = [
  'is_emri_acildi',
  'durum',
  'teklif_karari',
  'borc',
  'odeme',
  'talep',
  'talep_cevabi',
  'cevap_kabul',
  'randevu',
  'mesaj',
  'arac_eklendi',
  'arac_devredildi',
  'davet',
  'uygulamaya_katildi',
] as const;
export type ZamanTuru = (typeof TURLER)[number];

export interface ZamanOlayi {
  tur: ZamanTuru;
  tarih: string;
  baslik: string;
  ayrinti?: string;
  tutar?: Kurus;
  workOrderId?: ID;
  vehicleId?: ID;
}

const YONTEM: Record<PaymentMethod, string> = { nakit: 'Nakit', kart: 'Kart', havale: 'Havale' };

export function zamanCizelgesiKur(h: ZamanHam): ZamanOlayi[] {
  const o: ZamanOlayi[] = [];
  const noOf = new Map(h.workOrders.map((w) => [w.id, w.no]));
  for (const w of h.workOrders)
    o.push({ tur: 'is_emri_acildi', tarih: w.createdAt, baslik: `İş emri açıldı — ${w.no}`, workOrderId: w.id, vehicleId: w.vehicleId });
  // "kabul" satırı iş emrinin açılışıdır; ayrıca gösterilmez
  for (const s of h.statusHistory)
    if (s.status !== 'kabul')
      o.push({ tur: 'durum', tarih: s.changedAt, baslik: `Durum: ${STATUS_LABELS[s.status]}`, ayrinti: noOf.get(s.workOrderId), workOrderId: s.workOrderId });
  for (const a of h.approvals)
    o.push({
      tur: 'teklif_karari',
      tarih: a.decidedAt,
      baslik: a.decision === 'onaylandi' ? 'Teklif onaylandı' : 'Teklif reddedildi',
      ayrinti: noOf.get(a.workOrderId),
      workOrderId: a.workOrderId,
    });
  for (const l of h.ledger)
    o.push(
      l.kind === 'borc'
        ? { tur: 'borc', tarih: l.date, baslik: 'Borç yazıldı', tutar: l.amount, workOrderId: l.workOrderId, ayrinti: l.workOrderId ? noOf.get(l.workOrderId) : undefined }
        : { tur: 'odeme', tarih: l.date, baslik: `Ödeme alındı${l.method ? ` (${YONTEM[l.method]})` : ''}`, tutar: l.amount, workOrderId: l.workOrderId },
    );
  for (const r of h.requests)
    o.push({ tur: 'talep', tarih: r.createdAt, baslik: `Talep açıldı${r.kaynak === 'dukkan' ? ' (telefonla)' : ''}`, ayrinti: r.aciklama });
  for (const c of h.requestAnswers) {
    o.push({ tur: 'talep_cevabi', tarih: c.createdAt, baslik: `Dükkân cevap verdi — ${c.ozet}` });
    if (c.acceptedAt) o.push({ tur: 'cevap_kabul', tarih: c.acceptedAt, baslik: 'Müşteri fiyatı kabul etti' });
  }
  for (const a of h.appointments)
    o.push({
      tur: 'randevu',
      tarih: a.createdAt,
      baslik: `Randevu: ${formatDayKey(a.gun)} ${ARALIK_ETIKETLERI[a.aralik].toLocaleLowerCase('tr-TR')} — ${RANDEVU_DURUM_ETIKETLERI[a.durum]}`,
    });
  for (const m of h.messages)
    o.push({ tur: 'mesaj', tarih: m.createdAt, baslik: 'WhatsApp mesajı gönderildi', ayrinti: m.text, workOrderId: m.workOrderId });
  for (const s of h.ownerships) {
    o.push({ tur: 'arac_eklendi', tarih: s.from, baslik: `Araç eklendi — ${s.plate}`, vehicleId: s.vehicleId });
    if (s.to) o.push({ tur: 'arac_devredildi', tarih: s.to, baslik: `Araç devredildi — ${s.plate}`, vehicleId: s.vehicleId });
  }
  for (const d of h.invites) {
    o.push({ tur: 'davet', tarih: d.createdAt, baslik: 'Uygulama daveti gönderildi' });
    if (d.usedAt) o.push({ tur: 'uygulamaya_katildi', tarih: d.usedAt, baslik: 'Uygulamaya katıldı' });
  }
  const sira = (t: ZamanTuru) => TURLER.indexOf(t);
  return o.sort((a, b) => b.tarih.localeCompare(a.tarih) || sira(a.tur) - sira(b.tur));
}
