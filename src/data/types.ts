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
import type { Bakim, BakimGirdisi, YaklasanSatir } from '../domain/bakim';
import type { DaySummary } from '../domain/cash';
import type { DonemOzeti } from '../domain/kasaDonemi';
import type { Totals } from '../domain/money';
import type { Profit } from '../domain/profit';
import type { Receipt } from '../domain/receipt';
import type { PublicWorkOrderView } from '../domain/tracking';
import type { StockLevel } from '../domain/stock';
import type { ZamanOlayi } from '../domain/zamanCizelgesi';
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

/** Sayfalı liste: dönen satır sayısı `limit`'e eşitse "Daha fazla göster" */
export interface Page {
  limit: number;
  offset: number;
}

export type OpenStatus = Exclude<WorkOrderStatus, 'teslim'>;

export interface WorkOrderQuery extends Page {
  /** `acik` = teslim dışındakiler */
  status?: WorkOrderStatus | 'acik';
  /** İş emri no, plaka ya da müşteri adı */
  search?: string;
}

export interface CustomerDetail {
  customer: Customer;
  balance: Kurus;
  avgCollectionDays: number | null;
  appStatus: AppStatus;
  /** Sahibi olduğu ya da olmuş araçlar; `current` şu an onda mı */
  vehicles: { vehicle: Vehicle; current: boolean }[];
  /** Bu müşteriye açılmış iş emirleri (yeniden eskiye) */
  workOrders: WorkOrderSummary[];
  ledger: LedgerEntry[];
  /** Tek akışta geçmiş (yeniden eskiye) */
  timeline: ZamanOlayi[];
}

export interface CustomerQuery extends Page {
  /** Ad, telefon ya da plaka */
  search?: string;
  filter?: 'tumu' | 'borclu';
}

export interface Debtor {
  customer: Customer;
  balance: Kurus;
  avgCollectionDays: number | null;
  vehicles: Vehicle[];
}

// ---------- Yazma girdileri ----------

export type NewCustomerInput = { name: string; phone: string; whatsappConsent: boolean };

/** Müşterinin temel alanlar dışındaki detaylı kaydı */
export type CustomerDetails = Omit<Customer, 'id' | 'shopId' | 'createdAt' | 'updatedAt' | 'name' | 'phone' | 'whatsappConsent'>;

/** Müşteri girdisi: detaylı alanlarda `null` ya da boş metin değeri siler */
export type CustomerInput = NewCustomerInput & { [K in keyof CustomerDetails]?: CustomerDetails[K] | null };

/** Uygulama durumu: hesap bağlı → kullanıyor; geçerli davet → davet edildi */
export type AppStatus = 'yok' | 'davet_edildi' | 'kullaniyor';

export interface CustomerSummary {
  customer: Customer;
  balance: Kurus;
  /** Şu an sahibi olduğu araçların plakaları */
  plates: string[];
  /** En yeni iş emrinin açılışı */
  lastVisit: string | null;
  appStatus: AppStatus;
}

/** Ya var olan müşteri seçilir ya da yeni müşteri bilgisi verilir */
export type CustomerRef = { existingId: ID } | { create: NewCustomerInput };

/** Araç düzeltme: değer null ya da boş metin ise alan silinir */
export type VehiclePatch = {
  [K in 'brand' | 'model' | 'year' | 'km' | 'vin' | 'fuel' | 'transmission' | 'engineSize' | 'engineNo' | 'color' | 'inspectionUntil' | 'insuranceUntil' | 'cascoUntil' | 'note']?:
    | Vehicle[K]
    | null;
};

export interface NewVehicleInput extends Omit<VehiclePatch, 'brand' | 'model'> {
  plate: string; // kullanıcının yazdığı haliyle; repo normalize eder
  brand: string;
  model: string;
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

/** Alış fiyatı sonradan girilen dışarıdan parçanın maliyeti ve parası */
export interface ItemCostInput {
  purchasePrice: Kurus;
  supplierId?: ID;
  purchasePayment: PurchasePayment;
}

export interface MissingCostItem {
  item: WorkOrderItem;
  workOrderId: ID;
  workOrderNo: string;
  plate: string;
}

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
  /** Parçacıya borcumuz (pozitif: biz borçluyuz). Kasa yetkisi yoksa null (gösterilmez). */
  balance: Kurus | null;
}

export interface SupplierEntryView {
  entry: SupplierEntry;
  /** "Stok alışı: Yağ filtresi × 3" gibi açıklama */
  label: string;
}

export interface SupplierDetail extends SupplierSummary {
  /** Detay yalnız kasa yetkisiyle açılır: bakiye her zaman var */
  balance: Kurus;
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

/** Hafta / ay / tüm zamanlar kasa özeti (hareket listesi gelmez, yalnız toplamlar) */
export interface KasaDonemiView extends DonemOzeti {
  baslangic: string | null; // null: en baştan
  bitis: string;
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
  /** Sayfa verilmezse hepsi (açık işi olan üstte); verilirse plaka sırasıyla sayfalı */
  listVehicles(search?: string, page?: Page): Promise<VehicleSummary[]>;
  findVehicleByPlate(plate: string): Promise<Vehicle | null>;
  getVehicleDetail(vehicleId: ID): Promise<VehicleDetail | null>;
  createVehicle(input: NewVehicleInput): Promise<Vehicle>;
  updateVehicle(vehicleId: ID, patch: VehiclePatch): Promise<void>;
  /** Araç satıldı: eski sahibin dönemi kapanır, borcu eski sahipte kalır */
  changeOwner(vehicleId: ID, owner: CustomerRef): Promise<void>;
  listCustomers(): Promise<Customer[]>;
  /** Detaylı alanlarda null ya da boş metin değeri siler */
  updateCustomer(customerId: ID, patch: Partial<CustomerInput>): Promise<void>;
  /** Araçsız yeni müşteri (telefon dükkânda tekil) */
  createCustomer(input: CustomerInput): Promise<Customer>;
  /** Mükerrer uyarısı için: bu telefonlu aktif müşteri */
  findCustomerByPhone(phone: string): Promise<Customer | null>;
  /** Müşteri sayfası: iletişim, araçlar, işler, cari ve zaman çizelgesi */
  getCustomerDetail(customerId: ID): Promise<CustomerDetail | null>;
  /** Sayfalı müşteri listesi (ad sırası) */
  listCustomerSummaries(q: CustomerQuery): Promise<CustomerSummary[]>;

  // İş emri
  openWorkOrder(input: { vehicleId: ID; complaint: string; km?: number }): Promise<WorkOrder>;
  listOpenWorkOrders(): Promise<WorkOrderSummary[]>;
  /** Açık iş emirleri durum başına (dört anahtar her zaman var) */
  countOpenWorkOrders(): Promise<Record<OpenStatus, number>>;
  /** Sayfalı, süzülebilir iş emri listesi (yeniden eskiye) */
  listWorkOrders(q: WorkOrderQuery): Promise<WorkOrderSummary[]>;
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
  /**
   * Alış fiyatı girilmemiş dışarıdan parçaya maliyet + kasa çıkışı ya da parçacı borcu (kasa yetkisi gerekir).
   * Teslim edilmiş iş emrinde de çalışır; maliyet bir kez girilir.
   */
  completeItemCost(itemId: ID, input: ItemCostInput): Promise<void>;
  /** Alış fiyatı girilmemiş dışarıdan parçalar (kasa yetkisi yoksa boş) */
  listItemsMissingCost(): Promise<MissingCostItem[]>;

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
  /** Gün aralığının kasa toplamları (iki uç dahil); başlangıç null ise en baştan */
  kasaDonemi(baslangic: string | null, bitis: string): Promise<KasaDonemiView>;
  addExpense(input: ExpenseInput): Promise<CashEntry>;
  /** Sadece elle girilmiş giderler silinebilir */
  deleteCashEntry(cashEntryId: ID): Promise<void>;
  closeDay(input: DayCloseInput): Promise<DayClose>;
  isDayClosed(date: string): Promise<boolean>;

  // Bakım ve muayene takibi
  /** Aracın bakım kayıtları (yeniden eskiye) */
  listBakimlar(aracId: ID): Promise<Bakim[]>;
  /** Seçilen her kalem için bir bakım kaydı (tek işlem); km verilirse aracın km'si de güncellenir */
  bakimIsle(input: BakimGirdisi): Promise<void>;
  bakimSil(bakimId: ID): Promise<void>;
  /** Geçmiş ya da 30 gün / 1.000 km içindeki muayene, sigorta, kasko ve bakımlar */
  listYaklasanlar(bugun: string): Promise<YaklasanSatir[]>;
  /** WhatsApp hatırlatması açıldı: aynı dönem için "Hatırlatıldı" görünür */
  hatirlatmaKaydet(input: { aracId: ID; konu: string; hedef: string }): Promise<void>;

  // Bakım (demo veritabanı)
  loadSeed(): Promise<void>;
  resetAll(): Promise<void>;
}
