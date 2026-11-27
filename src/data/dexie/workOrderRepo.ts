/**
 * İş emirleri, kalemler ve teklifler.
 * Kalem yazılırken stok hareketi ve dışarıdan alım kaydı aynı işlemde yazılır.
 */
import { customerBalance } from '../../domain/ledger';
import { approvedTotals, totals } from '../../domain/money';
import { workOrderProfit } from '../../domain/profit';
import { buildReceipt } from '../../domain/receipt';
import { deliveryDebtAmount, takeWorkOrderNo } from '../../domain/rules';
import { consentFor, linkExpiry } from '../../domain/tracking';
import type {
  ApprovalRecord,
  ID,
  Kurus,
  PaymentMethod,
  Quote,
  QuoteDecider,
  QuoteDecision,
  WorkOrder,
  WorkOrderItem,
} from '../../domain/types';
import { canChangeStatus, STATUS_LABELS } from '../../domain/workOrder';
import { nowISO } from '../../lib/id';
import { RepoError, type NewItemInput, type OpenStatus, type Repo, type WorkOrderSummary } from '../types';
import { kalemGirdisiniDogrula, tutariDogrula } from '../ortak/dogrulama';
import type { Ctx } from './context';
import { writePayment } from './ledgerRepo';
import { stockTargetOf, syncItemStock } from './stockRepo';
import { recordPurchase, updateItemPurchase } from './supplierRepo';

const PAYMENT_METHODS: PaymentMethod[] = ['nakit', 'kart', 'havale'];

type ItemFields = Omit<NewItemInput, 'workOrderId' | 'purchasePayment'>;
/** Doğrulanmış kalem alanları (KDV oranı artık kesin) */
type NormalizedItem = ItemFields & { vatRate: number };

/**
 * Kalem alanlarını türüne göre temizler ve doğrular:
 *  - işçilikte parça alanları olmaz
 *  - stoktan parçada alış fiyatı/parçacı olmaz, dışarıdan parçada stok kalemi olmaz
 * Kurallar ve metinler ortak `kalemGirdisiniDogrula`'da (Supabase repo da kullanır).
 */
function normalizeItem(i: ItemFields): NormalizedItem {
  kalemGirdisiniDogrula(i);
  const vatRate = i.vatRate ?? 20;
  const common = { type: i.type, description: i.description.trim(), qty: i.qty, unitPrice: i.unitPrice, vatRate };

  if (i.type === 'iscilik') return common;
  const source = i.source ?? 'disaridan';
  if (source === 'stok') return { ...common, source, stockItemId: i.stockItemId };
  return { ...common, source, purchasePrice: i.purchasePrice, supplierId: i.supplierId || undefined };
}

/** Kayıttan undefined alanları atar (put ile yazarken eski alan kalmasın) */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export function workOrderRepo(
  ctx: Ctx,
): Pick<
  Repo,
  | 'openWorkOrder'
  | 'listOpenWorkOrders'
  | 'countOpenWorkOrders'
  | 'listWorkOrders'
  | 'getWorkOrderDetail'
  | 'setWorkOrderStatus'
  | 'deliverWorkOrder'
  | 'updateComplaint'
  | 'addItem'
  | 'updateItem'
  | 'deleteItem'
  | 'createQuote'
  | 'decideQuote'
  | 'getReceipt'
  | 'completeItemCost'
  | 'listItemsMissingCost'
> & { summarize: (orders: WorkOrder[]) => Promise<WorkOrderSummary[]> } {
  const { db, write, rw, ensureShop, base, mustGet, assertEditable, logStatus } = ctx;

  /** İş emri listesini ekran özetine çevirir (araç, müşteri, toplam) */
  async function summarize(orders: WorkOrder[]): Promise<WorkOrderSummary[]> {
    const ids = orders.map((o) => o.id);
    const [vehicles, customers, items, pending] = await Promise.all([
      db.vehicles.bulkGet([...new Set(orders.map((o) => o.vehicleId))]),
      db.customers.bulkGet([...new Set(orders.map((o) => o.customerId))]),
      db.workOrderItems.where('workOrderId').anyOf(ids).toArray(),
      db.quotes.where('workOrderId').anyOf(ids).and((q) => q.status === 'bekliyor').toArray(),
    ]);
    const vMap = new Map(vehicles.filter(Boolean).map((v) => [v!.id, v!]));
    const cMap = new Map(customers.filter(Boolean).map((c) => [c!.id, c!]));
    const pendingSet = new Set(pending.map((q) => q.workOrderId));
    return orders
      .filter((o) => vMap.has(o.vehicleId) && cMap.has(o.customerId))
      .map((o) => ({
        workOrder: o,
        vehicle: vMap.get(o.vehicleId)!,
        customer: cMap.get(o.customerId)!,
        totals: approvedTotals(items.filter((i) => i.workOrderId === o.id)),
        hasPendingQuote: pendingSet.has(o.id),
      }));
  }

  /** Kalem bekleyen bir teklifte mi? */
  async function inPendingQuote(item: WorkOrderItem) {
    return (
      (await db.quotes
        .where('workOrderId')
        .equals(item.workOrderId)
        .and((q) => q.status === 'bekliyor' && q.itemIds.includes(item.id))
        .count()) > 0
    );
  }

  /** Reddedilmiş kalem: onaysız ve bekleyen teklifte değil */
  async function isRejected(item: WorkOrderItem) {
    return !item.approved && !(await inPendingQuote(item));
  }

  async function assertNoPendingQuote(workOrderId: ID) {
    const pending = await db.quotes
      .where('workOrderId')
      .equals(workOrderId)
      .and((q) => q.status === 'bekliyor')
      .count();
    if (pending > 0) throw new RepoError('Önce bekleyen teklif için müşterinin cevabını işleyin.');
  }

  /**
   * Teslim: durum + geçmiş + borç + (varsa) tahsilat ve kasa girişi.
   * Transaction içinde çağrılır: biri hata verirse hiçbiri yazılmaz.
   */
  async function deliver(workOrderId: ID, payment?: { amount: Kurus; method: PaymentMethod }) {
    const wo = await mustGet(db.workOrders.get(workOrderId), 'İş emri');
    if (wo.status === 'teslim') throw new RepoError('Teslim edilmiş iş emri değiştirilemez.');
    await assertNoPendingQuote(workOrderId);

    const at = nowISO();
    // TEMEL KURAL: teslimde onaylı kalemlerin toplamı kadar borç yazılır.
    const items = await db.workOrderItems.where('workOrderId').equals(workOrderId).toArray();
    const amount = deliveryDebtAmount(items);
    if (amount > 0) {
      await db.ledger.add({
        ...base(wo.shopId),
        customerId: wo.customerId,
        workOrderId: wo.id,
        kind: 'borc',
        amount,
        date: at,
      });
    }
    await db.workOrders.update(workOrderId, { status: 'teslim', updatedAt: at, deliveredAt: at, readyAt: wo.readyAt ?? at });
    await logStatus(wo, 'teslim', at);
    // Takip bağlantısı teslimden 30 gün sonra geçersiz olur
    await db.trackingLinks
      .where('workOrderId')
      .equals(workOrderId)
      .modify((l) => {
        if (!l.revokedAt) l.expiresAt = linkExpiry(at);
      });
    if (payment) {
      const customer = await mustGet(db.customers.get(wo.customerId), 'Müşteri');
      await writePayment(ctx, customer, { ...payment, customerId: customer.id, workOrderId: wo.id, date: at });
    }
  }

  return {
    summarize,

    openWorkOrder: ({ vehicleId, complaint, km }) =>
      write(async () => {
        const { id: shopId } = await ensureShop();
        return rw(async () => {
          // Sayaç transaction içinde okunur: aynı anda iki iş emri aynı numarayı alamaz
          const shop = await mustGet(db.shops.get(shopId), 'Dükkan');
          const vehicle = await mustGet(db.vehicles.get(vehicleId), 'Araç');
          const { no, shopPatch } = takeWorkOrderNo(shop, new Date());
          const wo: WorkOrder = {
            ...base(shop.id),
            no,
            vehicleId,
            customerId: vehicle.currentOwnerId, // borç bugünkü sahibe yazılacak
            status: 'kabul',
            complaint: complaint.trim(),
            km,
            readyAt: null,
            deliveredAt: null,
          };
          await db.workOrders.add(wo);
          await logStatus(wo, 'kabul', wo.createdAt);
          await db.shops.update(shop.id, { ...shopPatch, updatedAt: wo.createdAt });
          if (km && (!vehicle.km || km > vehicle.km)) await db.vehicles.update(vehicleId, { km, updatedAt: wo.createdAt });
          return wo;
        });
      }),

    async listOpenWorkOrders() {
      const orders = await db.workOrders.where('status').notEqual('teslim').toArray();
      orders.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return summarize(orders);
    },

    async countOpenWorkOrders() {
      const sayilar: Record<OpenStatus, number> = { kabul: 0, serviste: 0, onay_bekliyor: 0, hazir: 0 };
      await db.workOrders.where('status').notEqual('teslim').each((o) => {
        sayilar[o.status as OpenStatus]++;
      });
      return sayilar;
    },

    async listWorkOrders(q) {
      if (!(q.limit >= 1 && q.limit <= 200) || !(q.offset >= 0)) throw new RepoError('Sayfa bilgisi hatalı.');
      let orders = await db.workOrders.toArray();
      if (q.status === 'acik') orders = orders.filter((o) => o.status !== 'teslim');
      else if (q.status) orders = orders.filter((o) => o.status === q.status);
      orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      let ozet = await summarize(orders);
      const ara = q.search?.trim();
      if (ara) {
        const plaka = ara.replace(/\s/g, '').toLocaleUpperCase('tr-TR');
        const ad = ara.toLocaleLowerCase('tr-TR');
        ozet = ozet.filter(
          (r) =>
            r.workOrder.no.toLowerCase().includes(ara.toLowerCase()) ||
            (plaka !== '' && r.vehicle.plate.includes(plaka)) ||
            r.customer.name.toLocaleLowerCase('tr-TR').includes(ad),
        );
      }
      return ozet.slice(q.offset, q.offset + q.limit);
    },

    async getWorkOrderDetail(workOrderId) {
      const workOrder = await db.workOrders.get(workOrderId);
      if (!workOrder) return null;
      const [shop, vehicle, customer, items, quotes, ledger, custLedger, movements] = await Promise.all([
        ensureShop(),
        db.vehicles.get(workOrder.vehicleId),
        db.customers.get(workOrder.customerId),
        db.workOrderItems.where('workOrderId').equals(workOrderId).toArray(),
        db.quotes.where('workOrderId').equals(workOrderId).toArray(),
        db.ledger.where('workOrderId').equals(workOrderId).toArray(),
        db.ledger.where('customerId').equals(workOrder.customerId).toArray(),
        db.stockMovements.where('workOrderId').equals(workOrderId).toArray(),
      ]);
      if (!vehicle || !customer) return null;
      items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      quotes.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
      ledger.sort((a, b) => a.date.localeCompare(b.date));
      const pendingQuote = quotes.find((q) => q.status === 'bekliyor') ?? null;
      const pendingIds = new Set(pendingQuote?.itemIds ?? []);

      const [stockItems, suppliers, approvals, links] = await Promise.all([
        db.stockItems.bulkGet([...new Set(items.map((i) => i.stockItemId).filter(Boolean) as ID[])]),
        db.suppliers.bulkGet([...new Set(items.map((i) => i.supplierId).filter(Boolean) as ID[])]),
        db.approvalRecords.where('workOrderId').equals(workOrderId).toArray(),
        db.trackingLinks.where('workOrderId').equals(workOrderId).toArray(),
      ]);
      approvals.sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));

      return {
        shop,
        workOrder,
        vehicle,
        customer,
        items,
        quotes,
        pendingQuote,
        ledger,
        totals: approvedTotals(items),
        pendingTotals: totals(items.filter((i) => pendingIds.has(i.id))),
        paidForWorkOrder: ledger.filter((l) => l.kind === 'odeme').reduce((s, l) => s + l.amount, 0),
        customerBalance: customerBalance(custLedger),
        profit: workOrderProfit(items, movements),
        stockNames: Object.fromEntries(stockItems.filter(Boolean).map((s) => [s!.id, s!.name])),
        supplierNames: Object.fromEntries(suppliers.filter(Boolean).map((s) => [s!.id, s!.name])),
        approvals,
        trackingToken: links.find((l) => !l.revokedAt)?.token ?? null,
      };
    },

    async getReceipt(workOrderId) {
      const workOrder = await db.workOrders.get(workOrderId);
      if (!workOrder) return null;
      const [shop, vehicle, customer, items, quotes, ledger] = await Promise.all([
        ensureShop(),
        db.vehicles.get(workOrder.vehicleId),
        db.customers.get(workOrder.customerId),
        db.workOrderItems.where('workOrderId').equals(workOrderId).toArray(),
        db.quotes.where('workOrderId').equals(workOrderId).toArray(),
        db.ledger.where('workOrderId').equals(workOrderId).toArray(),
      ]);
      if (!vehicle || !customer) return null;
      return buildReceipt({ shop, workOrder, vehicle, customer, items, quotes, ledger });
    },

    setWorkOrderStatus: (workOrderId, status) =>
      write(async () =>
        rw(async () => {
          if (status === 'teslim') return deliver(workOrderId);
          const wo = await mustGet(db.workOrders.get(workOrderId), 'İş emri');
          if (!canChangeStatus(wo.status, status)) {
            if (wo.status === 'teslim') throw new RepoError('Teslim edilmiş iş emri değiştirilemez.');
            throw new RepoError(`"${STATUS_LABELS[status]}" durumuna buradan geçilemez.`);
          }
          await assertNoPendingQuote(workOrderId);
          const at = nowISO();
          await db.workOrders.update(workOrderId, { status, updatedAt: at, readyAt: status === 'hazir' ? at : null });
          await logStatus(wo, status, at);
        }),
      ),

    deliverWorkOrder: (workOrderId, payment) =>
      write(async () => {
        if (payment) {
          tutariDogrula(payment.amount);
          if (!PAYMENT_METHODS.includes(payment.method)) throw new RepoError('Ödeme yöntemi hatalı.');
        }
        await rw(() => deliver(workOrderId, payment));
      }),

    updateComplaint: (workOrderId, complaint) =>
      write(async () => {
        await assertEditable(workOrderId);
        await db.workOrders.update(workOrderId, { complaint: complaint.trim(), updatedAt: nowISO() });
      }),

    // ----- Kalemler -----
    addItem: (input) =>
      write(async () =>
        rw(async () => {
          const wo = await assertEditable(input.workOrderId);
          kalemGirdisiniDogrula(input); // ödeme şekli kuralları dahil
          const fields = normalizeItem(input);
          const at = nowISO();
          if (fields.supplierId) await mustGet(db.suppliers.get(fields.supplierId), 'Parçacı');

          const item: WorkOrderItem = clean({ ...base(wo.shopId, at), workOrderId: wo.id, ...fields, approved: true });
          await db.workOrderItems.add(item);

          // Stoktan: çıkış hareketi
          await syncItemStock(ctx, item, stockTargetOf(item, false), at);

          // Dışarıdan: kasadan ödeme ya da parçacıya borç
          if (item.source === 'disaridan' && input.purchasePayment && item.purchasePrice !== undefined) {
            await recordPurchase(ctx, {
              shopId: wo.shopId,
              amount: Math.round(item.qty * item.purchasePrice),
              payment: input.purchasePayment,
              supplierId: item.supplierId,
              date: at,
              description: `${item.description} (${wo.no})`,
              workOrderId: wo.id,
              workOrderItemId: item.id,
            });
          }
          await db.workOrders.update(wo.id, { updatedAt: at });
          return item;
        }),
      ),

    completeItemCost: (itemId, input) =>
      write(async () =>
        rw(async () => {
          const item = await mustGet(db.workOrderItems.get(itemId), 'Kalem');
          if (item.type !== 'parca' || item.source !== 'disaridan') throw new RepoError('Yalnız dışarıdan alınan parçanın alış fiyatı girilir.');
          if (item.purchasePrice !== undefined) throw new RepoError('Bu parçanın alış fiyatı zaten girilmiş.');
          tutariDogrula(input.purchasePrice, 'Alış fiyatı', true);
          const supplierId = input.supplierId || item.supplierId;
          if (input.purchasePayment.mode === 'borc' && !supplierId) throw new RepoError('Borçlanmak için parçacı seçin.');
          if (supplierId) await mustGet(db.suppliers.get(supplierId), 'Parçacı');
          const wo = await mustGet(db.workOrders.get(item.workOrderId), 'İş emri');
          const at = nowISO();
          await db.workOrderItems.update(itemId, { purchasePrice: input.purchasePrice, supplierId, updatedAt: at });
          await recordPurchase(ctx, {
            shopId: wo.shopId,
            amount: Math.round(item.qty * input.purchasePrice),
            payment: input.purchasePayment,
            supplierId,
            date: at,
            description: `${item.description} (${wo.no})`,
            workOrderId: wo.id,
            workOrderItemId: item.id,
          });
        }),
      ),

    async listItemsMissingCost() {
      const items = (await db.workOrderItems.toArray())
        .filter((i) => i.type === 'parca' && i.source === 'disaridan' && i.purchasePrice === undefined)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
        .slice(0, 100);
      const orders = await db.workOrders.bulkGet([...new Set(items.map((i) => i.workOrderId))]);
      const oMap = new Map(orders.filter(Boolean).map((o) => [o!.id, o!]));
      const vehicles = await db.vehicles.bulkGet([...new Set([...oMap.values()].map((o) => o.vehicleId))]);
      const vMap = new Map(vehicles.filter(Boolean).map((v) => [v!.id, v!]));
      return items
        .filter((i) => oMap.has(i.workOrderId))
        .map((item) => {
          const wo = oMap.get(item.workOrderId)!;
          return { item, workOrderId: wo.id, workOrderNo: wo.no, plate: vMap.get(wo.vehicleId)?.plate ?? '' };
        });
    },

    updateItem: (itemId, patch) =>
      write(async () =>
        rw(async () => {
          const item = await mustGet(db.workOrderItems.get(itemId), 'Kalem');
          await assertEditable(item.workOrderId);
          const fields = normalizeItem({ ...item, ...patch });
          if (fields.supplierId) await mustGet(db.suppliers.get(fields.supplierId), 'Parçacı');
          const at = nowISO();
          // Kimlik, onay ve tarih alanları korunur; kalem alanları baştan yazılır
          const next: WorkOrderItem = clean({
            id: item.id,
            shopId: item.shopId,
            workOrderId: item.workOrderId,
            createdAt: item.createdAt,
            approved: item.approved,
            ...fields,
            updatedAt: at,
          });
          await db.workOrderItems.put(next);
          await syncItemStock(ctx, next, stockTargetOf(next, await isRejected(next)), at);
          if (next.source === 'disaridan') await updateItemPurchase(ctx, next);
        }),
      ),

    deleteItem: (itemId) =>
      write(async () =>
        rw(async () => {
          const item = await mustGet(db.workOrderItems.get(itemId), 'Kalem');
          await assertEditable(item.workOrderId);
          if (await inPendingQuote(item))
            throw new RepoError('Bu kalem onay bekleyen teklifte. Önce teklifi sonuçlandırın.');
          // Stoktan kullanılan parça stoğa geri döner (ters hareket)
          await syncItemStock(ctx, item, null);
          // Dışarıdan alımın kasa/parçacı kaydı silinmez: para harcandı ya da borç var
          await db.workOrderItems.delete(itemId);
        }),
      ),

    // ----- Teklif -----
    createQuote: (workOrderId, itemIds) =>
      write(async () =>
        rw(async () => {
          const wo = await assertEditable(workOrderId);
          if (itemIds.length === 0) throw new RepoError('Teklif için en az bir kalem seçin.');
          const pending = await db.quotes
            .where('workOrderId')
            .equals(workOrderId)
            .and((q) => q.status === 'bekliyor')
            .count();
          if (pending) throw new RepoError('Bu iş emrinde zaten onay bekleyen bir teklif var.');
          const items = await db.workOrderItems.bulkGet(itemIds);
          if (items.some((i) => !i || i.workOrderId !== workOrderId)) throw new RepoError('Kalem bulunamadı.');

          const at = nowISO();
          // Teklifteki kalemler müşteri onaylayana kadar toplama girmez (stok ise tutulmaya devam eder)
          await db.workOrderItems.bulkUpdate(itemIds.map((id) => ({ key: id, changes: { approved: false, updatedAt: at } })));
          const quote = {
            ...base(wo.shopId, at),
            workOrderId,
            itemIds: [...itemIds],
            status: 'bekliyor' as const,
            sentAt: at,
            decidedAt: null,
            decidedVia: null,
          };
          await db.quotes.add(quote);
          await db.workOrders.update(workOrderId, { status: 'onay_bekliyor', readyAt: null, updatedAt: at });
          await logStatus(wo, 'onay_bekliyor', at);
          return quote;
        }),
      ),

    decideQuote: (quoteId, decision, via, meta) =>
      write(async () =>
        rw(async () => {
          const quote = await mustGet(db.quotes.get(quoteId), 'Teklif');
          if (quote.status !== 'bekliyor') throw new RepoError('Bu teklif zaten sonuçlanmış.');
          await applyQuoteDecision(ctx, quote, decision, via, meta?.userAgent ?? '');
        }),
      ),
  };
}

/**
 * Teklif kararını uygular (usta ve müşteri bağlantısı aynı yolu kullanır).
 * Transaction içinde çağrılır; önceden "bekliyor" kontrolü yapılmış olmalı.
 *  - Quote özeti güncellenir
 *  - Değişmeyen onay kaydı (ApprovalRecord) yazılır
 *  - Onaylandıysa kalemler iş emrine işlenir; reddedildiyse stoktan ayrılan
 *    parçalar geri döner
 *  - İş emri "serviste" durumuna geçer, durum geçmişine yazılır
 */
export async function applyQuoteDecision(
  ctx: Ctx,
  quote: Quote,
  decision: QuoteDecision,
  via: QuoteDecider,
  userAgent: string,
): Promise<ApprovalRecord> {
  const { db, base, mustGet, logStatus } = ctx;
  const at = nowISO();
  const wo = await mustGet(db.workOrders.get(quote.workOrderId), 'İş emri');
  const vehicle = await mustGet(db.vehicles.get(wo.vehicleId), 'Araç');
  const items = await db.workOrderItems.where('workOrderId').equals(wo.id).toArray();

  await db.quotes.update(quote.id, { status: decision, decidedAt: at, decidedVia: via, updatedAt: at });

  const record: ApprovalRecord = {
    ...base(wo.shopId, at),
    quoteId: quote.id,
    workOrderId: wo.id,
    decidedVia: via,
    decision,
    decidedAt: at,
    userAgent,
    consentText: consentFor(quote, items, wo.no, vehicle.plate),
  };
  await db.approvalRecords.add(record);

  if (decision === 'onaylandi') {
    // Onaylanan kalemler iş emrine işlenir (toplama ve borca girer)
    await db.workOrderItems.bulkUpdate(quote.itemIds.map((id) => ({ key: id, changes: { approved: true, updatedAt: at } })));
  } else {
    // Reddedilen kalemler kayıtta kalır; stoktan ayrılan parçalar stoğa geri döner
    for (const item of items) if (quote.itemIds.includes(item.id)) await syncItemStock(ctx, item, null, at);
  }
  await db.workOrders.update(wo.id, { status: 'serviste', updatedAt: at });
  await logStatus(wo, 'serviste', at);
  return record;
}
