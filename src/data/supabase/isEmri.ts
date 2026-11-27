/**
 * Repo bölümü: iş emri açma, liste, detay, durum ve teslim (Dexie'de workOrderRepo.ts'in bir kısmı).
 * Numara ve teslim (borç + tahsilat + kasa) sunucuda tek işlemde yazılır; toplamlar burada domain kurallarıyla hesaplanır.
 */
import { approvedTotals, totals } from '../../domain/money';
import { workOrderProfit } from '../../domain/profit';
import type { StockMovement, WorkOrder, WorkOrderItem } from '../../domain/types';
import { STATUS_LABELS } from '../../domain/workOrder';
import { odemeYontemiDogrula } from '../ortak/dogrulama';
import { RepoError, type OpenStatus, type Repo, type WorkOrderDetail, type WorkOrderSummary } from '../types';
import { DURUM_GECILEMEZ, type RpcIstemcisi } from './rpc';

export type IsEmriBolumu = Pick<
  Repo,
  | 'openWorkOrder'
  | 'listOpenWorkOrders'
  | 'countOpenWorkOrders'
  | 'listWorkOrders'
  | 'getWorkOrderDetail'
  | 'setWorkOrderStatus'
  | 'deliverWorkOrder'
  | 'updateComplaint'
>;

/** `acik_is_emirleri` öğesi: ham kalemler gelir, toplam burada hesaplanır */
type AcikIsEmriJson = Omit<WorkOrderSummary, 'totals'> & { items: WorkOrderItem[] };

/** `is_emri_detay` çıktısı: türetilen alanlar (toplamlar, kâr, bekleyen teklif) burada hesaplanır; müşteri bakiyesi sunucudan gelir */
type IsEmriDetayJson = Omit<WorkOrderDetail, 'pendingQuote' | 'totals' | 'pendingTotals' | 'paidForWorkOrder' | 'profit'> & {
  movements: StockMovement[];
  /** Kasa yetkisi: yoksa alış fiyatı, parçacı ve stok hareketleri boş gelir */
  costVisible: boolean;
};

/**
 * Maliyeti görünmeyen kullanıcıda parça kalemlerinin maliyeti "bilinmiyor" sayılır
 * (Dexie'deki "alış fiyatı girilmemiş" davranışı): yanıltıcı kâr gösterilmez.
 */
function karKalemleri(items: WorkOrderItem[], maliyetGorunur: boolean): WorkOrderItem[] {
  if (maliyetGorunur) return items;
  return items.map((i) => (i.type === 'parca' ? { ...i, source: 'disaridan' as const, purchasePrice: undefined } : i));
}

export function isEmriBolumu(
  rpc: RpcIstemcisi,
  dukkanId: string,
  yaz: <T>(fn: () => Promise<T>) => Promise<T>,
): IsEmriBolumu {
  const teslimEt: IsEmriBolumu['deliverWorkOrder'] = async (workOrderId, payment) => {
    // Dexie ile aynı metin (assertAmount); sunucu da ayrıca denetler
    if (payment && (!Number.isInteger(payment.amount) || payment.amount <= 0))
      throw new RepoError('Tutar sıfırdan büyük olmalı.');
    if (payment) odemeYontemiDogrula(payment.method);
    await yaz(() =>
      rpc.cagir<void>('is_emri_teslim_et', {
        p_is_emri: workOrderId,
        p_tutar: payment?.amount ?? null,
        p_yontem: payment?.method ?? null,
      }),
    );
  };

  return {
    openWorkOrder: ({ vehicleId, complaint, km }) =>
      yaz(() =>
        rpc.cagir<WorkOrder>('is_emri_ac', { p_arac: vehicleId, p_sikayet: complaint.trim(), p_km: km ?? null }),
      ),

    async listOpenWorkOrders() {
      const liste = await rpc.cagir<AcikIsEmriJson[]>('acik_is_emirleri', { p_dukkan: dukkanId });
      return liste.map(({ items, ...ozet }) => ({ ...ozet, totals: approvedTotals(items) }));
    },

    countOpenWorkOrders: () => rpc.cagir<Record<OpenStatus, number>>('is_emri_sayilari', { p_dukkan: dukkanId }),

    async listWorkOrders(q) {
      const liste = await rpc.cagir<AcikIsEmriJson[]>('is_emirleri_listele', { p_dukkan: dukkanId, p_sorgu: q });
      return liste.map(({ items, ...ozet }) => ({ ...ozet, totals: approvedTotals(items) }));
    },

    async getWorkOrderDetail(workOrderId) {
      const d = await rpc.cagir<IsEmriDetayJson | null>('is_emri_detay', { p_is_emri: workOrderId });
      if (!d) return null;
      const { movements, costVisible, ...gorunum } = d;
      const pendingQuote = d.quotes.find((q) => q.status === 'bekliyor') ?? null;
      const pendingIds = new Set(pendingQuote?.itemIds ?? []);
      return {
        ...gorunum,
        pendingQuote,
        totals: approvedTotals(d.items),
        pendingTotals: totals(d.items.filter((i) => pendingIds.has(i.id))),
        paidForWorkOrder: d.ledger.filter((l) => l.kind === 'odeme').reduce((s, l) => s + l.amount, 0),
        profit: workOrderProfit(karKalemleri(d.items, costVisible), movements),
      };
    },

    async setWorkOrderStatus(workOrderId, status) {
      if (status === 'teslim') return teslimEt(workOrderId);
      try {
        await yaz(() => rpc.cagir<void>('is_emri_durum', { p_is_emri: workOrderId, p_durum: status }));
      } catch (e) {
        // Dexie ile aynı metin: hangi duruma geçilemediği yazılır
        if (e instanceof RepoError && e.message === DURUM_GECILEMEZ)
          throw new RepoError(`"${STATUS_LABELS[status]}" durumuna buradan geçilemez.`);
        throw e;
      }
    },

    deliverWorkOrder: teslimEt,

    updateComplaint: (workOrderId, complaint) =>
      yaz(() => rpc.cagir<void>('sikayet_guncelle', { p_is_emri: workOrderId, p_sikayet: complaint.trim() })),
  };
}
