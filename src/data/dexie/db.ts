import Dexie, { type Table, type Transaction } from 'dexie';
import type { Bakim, Hatirlatma } from '../../domain/bakim';
import { LEGACY_TEMPLATE_BODIES, DEFAULT_TEMPLATES } from '../defaultTemplates';
import type {
  ApprovalRecord,
  CashEntry,
  Customer,
  DayClose,
  LedgerEntry,
  MessageLog,
  MessageTemplate,
  Quote,
  Shop,
  StockItem,
  StockMovement,
  Supplier,
  SupplierEntry,
  TrackingLink,
  Vehicle,
  WorkOrder,
  WorkOrderItem,
  WorkOrderStatus,
  WorkOrderStatusLog,
} from '../../domain/types';

/**
 * IndexedDB şeması. Bu dosyayı sadece src/data/dexie altındaki repo kodu kullanır.
 * stores() içindeki metin: ilk alan birincil anahtar, sonrakiler indeks.
 * "&" benzersiz indeks demek.
 *
 * Şemayı değiştirirken yeni version(n) ekle, eskilerini SİLME:
 * kullanıcının telefonundaki veri o sürümden adım adım yükseltilir.
 */

/** 1. aşama şeması (dokunma) */
const SCHEMA_V1 = {
  shops: 'id',
  customers: 'id, name, phone',
  vehicles: 'id, &plate, currentOwnerId',
  workOrders: 'id, vehicleId, customerId, status, createdAt',
  workOrderItems: 'id, workOrderId',
  quotes: 'id, workOrderId, status',
  ledger: 'id, customerId, workOrderId, date',
  messageTemplates: 'id, &key',
  messageLogs: 'id, customerId, workOrderId',
};

/** 2. aşama: stok, parçacı, kasa, gün sonu tabloları eklendi */
const SCHEMA_V2 = {
  ...SCHEMA_V1,
  workOrderItems: 'id, workOrderId, stockItemId, supplierId',
  stockItems: 'id, name, partCode',
  stockMovements: 'id, stockItemId, workOrderItemId, workOrderId, supplierId, date',
  suppliers: 'id, name',
  supplierEntries: 'id, supplierId, workOrderItemId, stockMovementId, date',
  cashEntries: 'id, date, ledgerEntryId, supplierEntryId, workOrderItemId, stockMovementId',
  dayCloses: 'id, &date',
};

/** 3. aşama: durum geçmişi, müşteri takip bağlantısı, teklif onay kaydı */
export const SCHEMA_V3 = {
  ...SCHEMA_V2,
  statusLogs: 'id, workOrderId, changedAt',
  trackingLinks: 'id, &token, workOrderId',
  approvalRecords: 'id, quoteId, workOrderId',
};

/** 4. aşama: bakım kayıtları ve müşteriye gönderilen hatırlatmalar */
const SCHEMA_V4 = {
  ...SCHEMA_V3,
  bakimlar: 'id, aracId, yapilanTarih',
  hatirlatmalar: 'id, aracId, &[aracId+konu+hedef]',
};

export class UstaDB extends Dexie {
  // "declare": TypeScript'e tip bilgisi verir, sınıf alanı üretmez.
  // (Alan üretirse Dexie'nin atadığı tabloların üzerine yazar.)
  declare shops: Table<Shop, string>;
  declare customers: Table<Customer, string>;
  declare vehicles: Table<Vehicle, string>;
  declare workOrders: Table<WorkOrder, string>;
  declare workOrderItems: Table<WorkOrderItem, string>;
  declare quotes: Table<Quote, string>;
  declare ledger: Table<LedgerEntry, string>;
  declare messageTemplates: Table<MessageTemplate, string>;
  declare messageLogs: Table<MessageLog, string>;
  declare stockItems: Table<StockItem, string>;
  declare stockMovements: Table<StockMovement, string>;
  declare suppliers: Table<Supplier, string>;
  declare supplierEntries: Table<SupplierEntry, string>;
  declare cashEntries: Table<CashEntry, string>;
  declare dayCloses: Table<DayClose, string>;
  declare statusLogs: Table<WorkOrderStatusLog, string>;
  declare trackingLinks: Table<TrackingLink, string>;
  declare approvalRecords: Table<ApprovalRecord, string>;
  declare bakimlar: Table<Bakim, string>;
  declare hatirlatmalar: Table<Hatirlatma, string>;

  constructor(name = 'usta-defteri') {
    super(name);
    this.version(1).stores(SCHEMA_V1);
    this.version(2).stores(SCHEMA_V2).upgrade(migrateV1toV2);
    this.version(3).stores(SCHEMA_V3).upgrade(migrateV2toV3);
    // 3 → 4: yalnız iki boş tablo eklenir; mevcut kayıtlara dokunulmaz (veri geçişi yok)
    this.version(4).stores(SCHEMA_V4);
  }

  get allTables() {
    return [
      this.shops,
      this.customers,
      this.vehicles,
      this.workOrders,
      this.workOrderItems,
      this.quotes,
      this.ledger,
      this.messageTemplates,
      this.messageLogs,
      this.stockItems,
      this.stockMovements,
      this.suppliers,
      this.supplierEntries,
      this.cashEntries,
      this.dayCloses,
      this.statusLogs,
      this.trackingLinks,
      this.approvalRecords,
      this.bakimlar,
      this.hatirlatmalar,
    ];
  }
}

/**
 * 1 → 2 veri geçişi. Hiçbir kayıt silinmez.
 *  1) Eski parça kalemlerinin nereden geldiği bilinmiyor: source = "disaridan",
 *     alış fiyatı boş bırakılır (kârda "maliyeti girilmemiş" diye ayrıca gösterilir).
 *  2) Her eski müşteri ödemesi için aynı tarih ve yöntemle "tahsilat" kasa
 *     girişi yazılır; böylece "her ödemenin kasa kaydı vardır" kuralı eski
 *     veride de geçerli olur. (Gün sonu henüz yoktu, hiçbir kapanış bozulmaz.)
 */
export async function migrateV1toV2(tx: Transaction) {
  await tx
    .table<WorkOrderItem>('workOrderItems')
    .toCollection()
    .modify((item) => {
      if (item.type === 'parca' && !item.source) item.source = 'disaridan';
    });

  const customers = new Map((await tx.table<Customer>('customers').toArray()).map((c) => [c.id, c.name]));
  const payments = await tx
    .table<LedgerEntry>('ledger')
    .filter((l) => l.kind === 'odeme')
    .toArray();

  const cash: CashEntry[] = payments.map((p) => ({
    id: crypto.randomUUID(),
    shopId: p.shopId,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    direction: 'giris',
    amount: p.amount,
    method: p.method ?? 'nakit',
    category: 'tahsilat',
    description: customers.get(p.customerId) ?? 'Müşteri ödemesi',
    date: p.date,
    ledgerEntryId: p.id,
    workOrderId: p.workOrderId,
  }));
  if (cash.length) await tx.table<CashEntry>('cashEntries').bulkAdd(cash);
}

/**
 * 2 → 3 veri geçişi. Hiçbir kayıt silinmez.
 *  1) Durum geçmişi geriye dönük üretilir:
 *       createdAt → kabul, readyAt → hazır, deliveredAt → teslim.
 *     Şu an "serviste" ya da "onay bekliyor" olan iş emirlerinin o duruma
 *     geçiş saati tutulmuyordu; en yakın bilgi olarak updatedAt kullanılır.
 *  2) "Aracınız hazır" ve "Onay isteği" şablonları, usta metni hiç
 *     değiştirmediyse {link}'li yeni metne güncellenir.
 *  Eski teklif kararları için onay kaydı (ApprovalRecord) üretilmez:
 *  müşterinin o gün gördüğü metin bilinmiyor, uydurulmaz.
 */
export async function migrateV2toV3(tx: Transaction) {
  const orders = await tx.table<WorkOrder>('workOrders').toArray();
  const logs: WorkOrderStatusLog[] = [];
  const log = (wo: WorkOrder, status: WorkOrderStatus, at: string) =>
    logs.push({ id: crypto.randomUUID(), shopId: wo.shopId, createdAt: at, updatedAt: at, workOrderId: wo.id, status, changedAt: at });

  for (const wo of orders) {
    log(wo, 'kabul', wo.createdAt);
    if (wo.status === 'serviste' || wo.status === 'onay_bekliyor') log(wo, wo.status, wo.updatedAt);
    if (wo.readyAt) log(wo, 'hazir', wo.readyAt);
    if (wo.deliveredAt) log(wo, 'teslim', wo.deliveredAt);
  }
  if (logs.length) await tx.table<WorkOrderStatusLog>('statusLogs').bulkAdd(logs);

  const templates = tx.table<MessageTemplate>('messageTemplates');
  for (const t of await templates.toArray()) {
    const legacy = LEGACY_TEMPLATE_BODIES[t.key];
    const next = DEFAULT_TEMPLATES.find((d) => d.key === t.key)?.body;
    if (legacy && next && t.body === legacy) await templates.update(t.id, { body: next });
  }
}
