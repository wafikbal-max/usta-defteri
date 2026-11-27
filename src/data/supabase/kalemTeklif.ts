/**
 * Repo bölümü: kalemler, teklif, servis fişi ve müşteri takip bağlantısı
 * (Dexie'de workOrderRepo.ts'in kalem/teklif kısmı + trackingRepo.ts).
 * Stok hareketi, maliyet, kasa/parçacı kaydı ve onay kaydı sunucuda tek işlemde yazılır.
 * Fiş ve müşteri görünümü burada domain kurallarıyla (buildReceipt / buildPublicView) kurulur.
 */
import { buildReceipt } from '../../domain/receipt';
import { buildPublicView } from '../../domain/tracking';
import type {
  ApprovalRecord,
  Customer,
  LedgerEntry,
  Quote,
  Shop,
  TrackingLink,
  Vehicle,
  WorkOrder,
  WorkOrderItem,
  WorkOrderStatusLog,
} from '../../domain/types';
import { kalemGirdisiniDogrula, tutariDogrula } from '../ortak/dogrulama';
import { RepoError, type MissingCostItem, type Repo, type WorkOrderDetail } from '../types';
import type { RpcIstemcisi } from './rpc';

export type KalemTeklifBolumu = Pick<
  Repo,
  | 'addItem'
  | 'updateItem'
  | 'deleteItem'
  | 'completeItemCost'
  | 'listItemsMissingCost'
  | 'createQuote'
  | 'decideQuote'
  | 'getReceipt'
  | 'getOrCreateTrackingLink'
  | 'revokeTrackingLink'
  | 'getPublicWorkOrderView'
  | 'decideQuoteViaLink'
>;

/** `is_emri_detay` çıktısının fişe yeten kısmı */
type DetayJson = Pick<WorkOrderDetail, 'shop' | 'workOrder' | 'vehicle' | 'customer' | 'items' | 'quotes' | 'ledger'>;

/**
 * `takip_goruntule` çıktısı (anon). Yalnız müşteriye gösterilebilecek alanlar gelir:
 * maliyet, parçacı, müşteri telefonu ve iç kimlikler (dükkân, müşteri, araç) yoktur.
 */
interface TakipJson {
  shop: Pick<Shop, 'name' | 'phone' | 'address' | 'taxOffice' | 'taxNo'>;
  workOrder: Pick<WorkOrder, 'id' | 'no' | 'status' | 'complaint' | 'createdAt' | 'deliveredAt' | 'km'>;
  vehicle: Pick<Vehicle, 'plate' | 'brand' | 'model' | 'year' | 'km'>;
  customer: Pick<Customer, 'name'>;
  items: Pick<WorkOrderItem, 'id' | 'type' | 'description' | 'qty' | 'unitPrice' | 'vatRate' | 'approved' | 'createdAt'>[];
  quotes: Pick<Quote, 'id' | 'itemIds' | 'status' | 'sentAt' | 'decidedAt' | 'decidedVia'>[];
  ledger: Pick<LedgerEntry, 'kind' | 'amount'>[];
  logs: Pick<WorkOrderStatusLog, 'status' | 'changedAt'>[];
}

/** Domain fonksiyonlarının istediği tam tiplerin, görünüme hiç girmeyen ortak alanları */
const bos = { id: '', shopId: '', createdAt: '', updatedAt: '' };

/** Takip JSON'unu domain girdisine çevirir; görünümü yine yalnız buildPublicView seçer */
function takipGorunumu(token: string, t: TakipJson) {
  const workOrder: WorkOrder = {
    ...bos,
    vehicleId: '',
    customerId: '',
    readyAt: null,
    ...t.workOrder,
    updatedAt: t.workOrder.createdAt,
  };
  // Bağlantının geçerliliğini (iptal, süre) sunucu denetledi; istemci saatiyle yeniden denetlenmez
  const link: TrackingLink = { ...bos, token, workOrderId: workOrder.id, expiresAt: null, revokedAt: null };
  return buildPublicView({
    link,
    now: new Date(),
    shop: { ...bos, nextWorkOrderNo: 0, workOrderYear: 0, ...t.shop },
    workOrder,
    vehicle: { ...bos, currentOwnerId: '', ownerHistory: [], ...t.vehicle },
    customer: { ...bos, phone: '', whatsappConsent: false, ...t.customer },
    items: t.items.map((i) => ({ ...bos, workOrderId: workOrder.id, ...i, updatedAt: i.createdAt })),
    quotes: t.quotes.map((q) => ({ ...bos, workOrderId: workOrder.id, ...q })),
    ledger: t.ledger.map((l) => ({ ...bos, customerId: '', date: '', ...l })),
    logs: t.logs.map((l) => ({ ...bos, workOrderId: workOrder.id, ...l })),
  });
}

/**
 * Düzeltme gönderilirken `undefined` alan JSON'da kaybolmasın: null'a çevrilir.
 * Dexie'deki `{ ...item, ...patch }` gibi, verilen ama boş alan eski değeri siler.
 */
function yamaJson(patch: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? null]));
}

export function kalemTeklifBolumu(
  rpc: RpcIstemcisi,
  yaz: <T>(fn: () => Promise<T>) => Promise<T>,
  dukkanId: string,
): KalemTeklifBolumu {
  return {
    async completeItemCost(itemId, input) {
      tutariDogrula(input.purchasePrice, 'Alış fiyatı', true);
      if (input.purchasePayment.mode === 'borc' && !input.supplierId) throw new RepoError('Borçlanmak için parçacı seçin.');
      await yaz(() => rpc.cagir<void>('kalem_maliyeti_tamamla', { p_kalem: itemId, p_bilgi: input }));
    },

    listItemsMissingCost: () => rpc.cagir<MissingCostItem[]>('maliyetsiz_kalemler', { p_dukkan: dukkanId }),

    async addItem(input) {
      kalemGirdisiniDogrula(input);
      return yaz(() => rpc.cagir<WorkOrderItem>('kalem_ekle', { p_bilgi: input }));
    },

    async updateItem(itemId, patch) {
      kalemGirdisiniDogrula(patch);
      await yaz(() => rpc.cagir<void>('kalem_guncelle', { p_kalem: itemId, p_bilgi: yamaJson(patch) }));
    },

    deleteItem: (itemId) => yaz(() => rpc.cagir<void>('kalem_sil', { p_kalem: itemId })),

    async createQuote(workOrderId, itemIds) {
      if (itemIds.length === 0) throw new RepoError('Teklif için en az bir kalem seçin.');
      return yaz(() => rpc.cagir<Quote>('teklif_olustur', { p_is_emri: workOrderId, p_kalemler: itemIds }));
    },

    // Dükkân üyesinin kararı sunucuda her zaman "usta" yoluyla yazılır (müşteri kararı yalnız bağlantıdan)
    decideQuote: (quoteId, decision, _via, meta) =>
      yaz(() =>
        rpc.cagir<void>('teklif_karari_usta', {
          p_teklif: quoteId,
          p_karar: decision,
          p_kullanici_bilgisi: meta?.userAgent ?? '',
        }),
      ),

    async getReceipt(workOrderId) {
      const d = await rpc.cagir<DetayJson | null>('is_emri_detay', { p_is_emri: workOrderId });
      if (!d) return null;
      return buildReceipt(d);
    },

    getOrCreateTrackingLink: (workOrderId) => yaz(() => rpc.cagir<string>('takip_linki_olustur', { p_is_emri: workOrderId })),

    revokeTrackingLink: (workOrderId) => yaz(() => rpc.cagir<void>('takip_linki_iptal', { p_is_emri: workOrderId })),

    async getPublicWorkOrderView(token) {
      if (!token) return null;
      const t = await rpc.cagir<TakipJson | null>('takip_goruntule', { p_token: token });
      return t ? takipGorunumu(token, t) : null;
    },

    decideQuoteViaLink: (token, quoteId, decision, meta) =>
      yaz(() =>
        rpc.cagir<ApprovalRecord>('takip_teklif_karari', {
          p_token: token,
          p_teklif: quoteId,
          p_karar: decision,
          p_kullanici_bilgisi: meta?.userAgent ?? '',
        }),
      ),
  };
}
