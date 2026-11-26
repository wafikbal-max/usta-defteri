/**
 * Repository sözleşmesi.
 *
 * Arayüz bileşenleri SADECE bu dosyadaki Repo arayüzünü bilir.
 * Bugün arkasında Dexie (IndexedDB) var; Supabase'e geçince
 * src/data/supabase/supabaseRepo.ts yazıp src/data/repo.ts içindeki
 * tek satırı değiştirmek yeterli olacak.
 *
 * Kural: okuma metotları ekranın ihtiyacı olan "görünüm"leri (view) döner.
 * Böylece bileşenler kendi başına tablo birleştirmez, toplam hesaplamaz.
 */
import type { DaySummary } from '../domain/cash';
import type { Totals } from '../domain/money';
import type { Profit } from '../domain/profit';
import type { Receipt } from '../domain/receipt';
import type { PublicWorkOrderView } from '../domain/tracking';
import type { StockLevel } from '../domain/stock';
import type {
  ApprovalRecord,
  CashCategory,
  CashEntry,
  Customer,
  DayClose,
  ID,
  ItemSource,
  ItemType,
  Kurus,
  LedgerEntry,
  MessageLog,
  MessageTemplate,
  PaymentMethod,
  Quote,
  QuoteDecider,
  Shop,
  StockItem,
  StockMovement,
  StockUnit,
  Supplier,
  SupplierEntry,
  TemplateKey,
  Vehicle,
  WorkOrder,
  WorkOrderItem,
  WorkOrderStatus,
} from '../domain/types';

// ---------- Görünümler (okuma sonuçları) ----------

export interface VehicleSummary {
  vehicle: Vehicle;
  owner: Customer | null;
  /** En yeni açık (teslim edilmemiş) iş emri */
  openWorkOrder: WorkOrder | null;
  /** Araç sahibinin bakiyesi */
  balance: Kurus;
}

export interface WorkOrderSummary {
  workOrder: WorkOrder;
  vehicle: Vehicle;
  customer: Customer;
  /** Onaylı kalemlerin toplamı */
  totals: Totals;
  hasPendingQuote: boolean;
}

export interface VehicleDetail {
  vehicle: Vehicle;
  owner: Customer | null;
  /** ownerHistory ile aynı sırada müşteri kayıtları */
  ownerHistory: { customer: Customer | null; from: string; to: string | null }[];
  workOrders: WorkOrderSummary[]; // yeniden eskiye
  ownerBalance: Kurus;
}

export interface WorkOrderDetail {
  shop: Shop;
  workOrder: WorkOrder;
  vehicle: Vehicle;
  customer: Customer;
  items: WorkOrderItem[];
  quotes: Quote[]; // yeniden eskiye
  pendingQuote: Quote | null;
  /** Bu iş emrine bağlı cari hareketler (borç + ödemeler) */
  ledger: LedgerEntry[];
  /** Onaylı kalemlerin toplamı: müşteriye yansıyan tutar */
  totals: Totals;
  /** Bekleyen teklifteki kalemlerin toplamı */
  pendingTotals: Totals;
  /** Bu iş emri için alınan ödemeler toplamı */
  paidForWorkOrder: Kurus;
  /** Müşterinin bütün işlerdeki toplam bakiyesi */
  customerBalance: Kurus;
  /** İş emri kârı (KDV hariç). Ekranda varsayılan gizli gösterilir. */
  profit: Profit;
  /** Kalemlerde geçen stok kalemi ve parçacı adları (etiketler için) */
  stockNames: Record<ID, string>;
  supplierNames: Record<ID, string>;
  /** Teklif kararlarının kanıt kayıtları (yeniden eskiye) */
  approvals: ApprovalRecord[];
  /** Geçerli (iptal edilmemiş) takip bağlantısının token'ı; henüz yoksa null */
  trackingToken: string | null;
}

export interface Debtor {
  customer: Customer;
  balance: Kurus;
  avgCollectionDays: number | null;
  vehicles: Vehicle[];
}

// ---------- Yazma girdileri ----------

export type NewCustomerInput = { name: string; phone: string; whatsappConsent: boolean };

/** Ya var olan müşteri seçilir ya da yeni müşteri bilgisi verilir */
export type CustomerRef = { existingId: ID } | { create: NewCustomerInput };

export interface NewVehicleInput {
  plate: string; // kullanıcının yazdığı haliyle; repo normalize eder
  brand: string;
  model: string;
  year?: number;
  km?: number;
  vin?: string;
  owner: CustomerRef;
}

/** Dışarıdan alınan parçanın parası: kasadan ödendi mi, parçacıya borç mu yazıldı */
export type PurchasePayment = { mode: 'kasa'; method: PaymentMethod } | { mode: 'borc' };

export interface NewItemInput {
  workOrderId: ID;
  type: ItemType;
  description: string;
  qty: number;
  unitPrice: Kurus;
  vatRate?: number;
  // ----- sadece parça -----
  source?: ItemSource;
  /** source = "stok" */
  stockItemId?: ID;
  /** source = "disaridan": KDV hariç birim alış fiyatı */
  purchasePrice?: Kurus;
  supplierId?: ID;
  /** source = "disaridan": sadece eklerken sorulur */
  purchasePayment?: PurchasePayment;
}

/** Kalem düzenleme: ödeme şekli sonradan değişmez (kasa/borç kaydı bir kez yazılır) */
export type ItemPatch = Partial<Omit<NewItemInput, 'workOrderId' | 'purchasePayment'>>;

export interface PaymentInput {
  customerId: ID;
  workOrderId?: ID;
  amount: Kurus;
  method: PaymentMethod;
  date?: string;
}

// ---------- 2. aşama: stok, parçacı, kasa ----------

export interface StockSummary {
  item: StockItem;
  qty: number;
  level: StockLevel;
}

export interface StockMovementView {
  movement: StockMovement;
  workOrderNo?: string;
  plate?: string;
  supplierName?: string;
}

export interface StockDetail extends StockSummary {
  movements: StockMovementView[]; // yeniden eskiye
}

export interface StockItemInput {
  name: string;
  partCode?: string;
  brand: string;
  unit: StockUnit;
  purchasePrice: Kurus;
  salePrice: Kurus;
  minQty: number;
  active?: boolean;
}

export interface StockPurchaseInput {
  stockItemId: ID;
  qty: number;
  /** KDV hariç birim maliyet */
  unitCost: Kurus;
  supplierId?: ID;
  payment: PurchasePayment;
  date?: string;
}

export interface SupplierSummary {
  supplier: Supplier;
  /** Parçacıya borcumuz (pozitif: biz borçluyuz) */
  balance: Kurus;
}

export interface SupplierEntryView {
  entry: SupplierEntry;
  /** "Stok alışı: Yağ filtresi × 3" gibi açıklama */
  label: string;
}

export interface SupplierDetail extends SupplierSummary {
  entries: SupplierEntryView[]; // yeniden eskiye
}

export interface SupplierInput {
  name: string;
  phone: string;
  note: string;
}

export interface SupplierPaymentInput {
  supplierId: ID;
  amount: Kurus;
  method: PaymentMethod;
  date?: string;
}

export interface CashEntryView {
  entry: CashEntry;
  workOrderNo?: string;
  /** Bağlı kaydı olmayan (elle girilmiş gider) kasa kaydı silinebilir */
  deletable: boolean;
}

export interface CashDayView {
  date: string; // "2026-11-23"
  summary: DaySummary;
  entries: CashEntryView[]; // saate göre
  /** Gün sonunda kasada olması gereken nakit */
  expectedCash: Kurus;
  dayClose: DayClose | null;
  /** Günden bağımsız genel durum */
  receivables: Kurus; // toplam müşteri alacağı
  supplierDebt: Kurus; // toplam parçacı borcu
  criticalStock: number; // azalan + eksideki stok kalemi sayısı
}

export interface ExpenseInput {
  amount: Kurus;
  method: PaymentMethod;
  category: CashCategory;
  description: string;
  date?: string;
}

export interface DayCloseInput {
  date: string;
  countedCash: Kurus;
  note: string;
}

export type ShopPatch = Partial<Pick<Shop, 'name' | 'address' | 'phone' | 'taxOffice' | 'taxNo'>>;

/** Repo'nun fırlattığı, kullanıcıya gösterilebilir Türkçe hata */
export class RepoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepoError';
  }
}

// ---------- Sözleşme ----------

export interface Repo {
  /** Veri değişince çağrılır. Dönen fonksiyon aboneliği bitirir. */
  subscribe(listener: () => void): () => void;

  // Dükkan
  getShop(): Promise<Shop>;
  updateShop(patch: ShopPatch): Promise<void>;

  // Araç ve müşteri
  listVehicles(search?: string): Promise<VehicleSummary[]>;
  findVehicleByPlate(plate: string): Promise<Vehicle | null>;
  getVehicleDetail(vehicleId: ID): Promise<VehicleDetail | null>;
  createVehicle(input: NewVehicleInput): Promise<Vehicle>;
  updateVehicle(vehicleId: ID, patch: Partial<Pick<Vehicle, 'brand' | 'model' | 'year' | 'km' | 'vin'>>): Promise<void>;
  /** Araç satıldı: eski sahibin dönemi kapanır, borcu eski sahipte kalır */
  changeOwner(vehicleId: ID, owner: CustomerRef): Promise<void>;
  listCustomers(): Promise<Customer[]>;
  updateCustomer(customerId: ID, patch: Partial<NewCustomerInput>): Promise<void>;

  // İş emri
  openWorkOrder(input: { vehicleId: ID; complaint: string; km?: number }): Promise<WorkOrder>;
  listOpenWorkOrders(): Promise<WorkOrderSummary[]>;
  getWorkOrderDetail(workOrderId: ID): Promise<WorkOrderDetail | null>;
  /** "teslim" durumuna geçişte borç kaydı otomatik oluşur (ödemesiz `deliverWorkOrder`) */
  setWorkOrderStatus(workOrderId: ID, status: WorkOrderStatus): Promise<void>;
  /**
   * Teslim: durum + durum geçmişi + onaylı kalem toplamı kadar borç (toplam 0 ise borç yok)
   * + varsa tahsilat ve kasa girişi TEK işlemde. Bekleyen teklif varken reddedilir.
   */
  deliverWorkOrder(workOrderId: ID, payment?: { amount: Kurus; method: PaymentMethod }): Promise<void>;
  updateComplaint(workOrderId: ID, complaint: string): Promise<void>;

  // Kalemler
  /** Stoktan ise stok çıkışı; dışarıdan ise kasa çıkışı ya da parçacı borcu aynı işlemde yazılır */
  addItem(input: NewItemInput): Promise<WorkOrderItem>;
  /** Stok farkı ters hareketle düzeltilir; dışarıdan alımın tutarı/parçacısı bağlı kayda yansır */
  updateItem(itemId: ID, patch: ItemPatch): Promise<void>;
  /** Stoktan ise stoğa iade yazılır; dışarıdan alımın kasa/parçacı kaydı kalır */
  deleteItem(itemId: ID): Promise<void>;

  // Teklif
  /** Seçilen kalemlerle teklif oluşturur, kalemler onay bekler, iş emri "onay bekliyor" olur */
  createQuote(workOrderId: ID, itemIds: ID[]): Promise<Quote>;
  /** Karar + onay kaydı (ApprovalRecord) aynı işlemde yazılır */
  decideQuote(quoteId: ID, decision: 'onaylandi' | 'reddedildi', via: QuoteDecider, meta?: { userAgent?: string }): Promise<void>;

  // Servis fişi ve müşteri takibi
  /** Fiş verisi (iç bilgiler içermez) */
  getReceipt(workOrderId: ID): Promise<Receipt | null>;
  /** Geçerli bağlantı varsa onun token'ı, yoksa yenisi */
  getOrCreateTrackingLink(workOrderId: ID): Promise<string>;
  revokeTrackingLink(workOrderId: ID): Promise<void>;
  /**
   * Müşteriye gösterilecek görünüm. Token geçersiz, iptal edilmiş ya da
   * süresi dolmuşsa null. (Supabase'de sunucu fonksiyonu olacak.)
   */
  getPublicWorkOrderView(token: string): Promise<PublicWorkOrderView | null>;
  /** Müşterinin bağlantı üzerinden kararı (Supabase'de sunucu fonksiyonu olacak) */
  decideQuoteViaLink(
    token: string,
    quoteId: ID,
    decision: 'onaylandi' | 'reddedildi',
    meta?: { userAgent?: string },
  ): Promise<ApprovalRecord>;

  // Cari
  /** Ödeme + aynı yöntemle kasa girişi (tek işlem) */
  addPayment(input: PaymentInput): Promise<LedgerEntry>;
  /** Ödeme ve bağlı kasa girişi birlikte silinir */
  deletePayment(ledgerEntryId: ID): Promise<void>;
  getCustomerBalance(customerId: ID): Promise<Kurus>;
  getAverageCollectionDays(customerId: ID): Promise<number | null>;
  listDebtors(): Promise<Debtor[]>;

  // Mesajlar
  listTemplates(): Promise<MessageTemplate[]>;
  getTemplate(key: TemplateKey): Promise<MessageTemplate | null>;
  updateTemplate(key: TemplateKey, patch: { title?: string; body?: string }): Promise<void>;
  logMessage(input: { customerId: ID; workOrderId?: ID; templateKey: TemplateKey; text: string }): Promise<MessageLog>;

  // Stok
  listStock(search?: string): Promise<StockSummary[]>;
  getStockDetail(stockItemId: ID): Promise<StockDetail | null>;
  saveStockItem(input: StockItemInput, stockItemId?: ID): Promise<StockItem>;
  /** Stok girişi + seçime göre kasa çıkışı ya da parçacı borcu */
  addStockPurchase(input: StockPurchaseInput): Promise<StockMovement>;
  /** Sayım farkı: miktarı verilen değere getiren düzeltme hareketi */
  adjustStock(stockItemId: ID, countedQty: number, note: string): Promise<void>;

  // Parçacılar
  listSuppliers(): Promise<SupplierSummary[]>;
  getSupplierDetail(supplierId: ID): Promise<SupplierDetail | null>;
  saveSupplier(input: SupplierInput, supplierId?: ID): Promise<Supplier>;
  /** Parçacıya ödeme + kasa çıkışı (tek işlem) */
  paySupplier(input: SupplierPaymentInput): Promise<void>;

  // Kasa
  getCashDay(date: string): Promise<CashDayView>;
  addExpense(input: ExpenseInput): Promise<CashEntry>;
  /** Sadece elle girilmiş giderler silinebilir */
  deleteCashEntry(cashEntryId: ID): Promise<void>;
  closeDay(input: DayCloseInput): Promise<DayClose>;
  isDayClosed(date: string): Promise<boolean>;

  // Bakım
  loadSeed(): Promise<void>;
  resetAll(): Promise<void>;
}
