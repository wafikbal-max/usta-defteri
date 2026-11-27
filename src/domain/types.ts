/**
 * Usta Defteri veri modeli.
 *
 * Kurallar:
 *  - Bütün para alanları KURUŞ cinsinden tam sayıdır (4.500 ₺ = 450000).
 *  - Tarihler ISO 8601 metin olarak saklanır ("2026-11-23T09:30:00.000Z").
 *    Böylece IndexedDB'de de Postgres'te de aynı şekilde sıralanır.
 *  - Her kayıtta shopId var. Şimdilik tek dükkan olsa da Supabase'e geçince
 *    satır düzeyinde güvenlik (RLS) bu alan üzerinden kurulacak.
 *  - Bir bilgi tek yerde tutulur: toplamlar, bakiyeler, fişler kayıtlardan
 *    hesaplanır, ayrı bir alanda saklanmaz.
 */

export type ID = string;
/** ISO 8601 tarih-saat metni */
export type ISODate = string;
/** Kuruş cinsinden tam sayı tutar */
export type Kurus = number;

interface Base {
  id: ID;
  shopId: ID;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Shop {
  id: ID;
  name: string;
  address: string;
  phone: string;
  taxOffice: string;
  taxNo: string;
  /** Bir sonraki iş emrine verilecek sıra numarası (yıl içinde) */
  nextWorkOrderNo: number;
  /** Sayacın ait olduğu yıl. Yıl değişince sayaç 1'e döner. */
  workOrderYear: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export type CustomerSource = 'tavsiye' | 'google' | 'sosyal_medya' | 'yoldan' | 'diger';
export const CUSTOMER_SOURCE_LABELS: Record<CustomerSource, string> = {
  tavsiye: 'Tavsiye',
  google: 'Google',
  sosyal_medya: 'Sosyal medya',
  yoldan: 'Yoldan geçerken',
  diger: 'Diğer',
};

export interface Customer extends Base {
  name: string;
  /** 90XXXXXXXXXX biçiminde */
  phone: string;
  whatsappConsent: boolean;
  // ----- Detaylı kayıt (hepsi isteğe bağlı) -----
  phone2?: string;
  address?: string;
  city?: string;
  district?: string;
  kind?: 'bireysel' | 'firma';
  companyTitle?: string;
  taxOffice?: string;
  taxNo?: string;
  /** YYYY-MM-DD */
  birthday?: string;
  source?: CustomerSource;
  sourceNote?: string;
  note?: string;
  /** KVKK açık rıza tarihi */
  kvkkConsentAt?: ISODate;
  /** Kampanya bildirimi izni tarihi */
  campaignConsentAt?: ISODate;
}

export interface OwnerPeriod {
  customerId: ID;
  from: ISODate;
  /** null ise hâlâ bu müşteride */
  to: ISODate | null;
}

export interface Vehicle extends Base {
  /** Normalize edilmiş plaka: "34ABC123" */
  plate: string;
  vin?: string;
  brand: string;
  model: string;
  year?: number;
  km?: number;
  currentOwnerId: ID;
  ownerHistory: OwnerPeriod[];
  // ----- Detaylı kayıt (hepsi isteğe bağlı) -----
  fuel?: Fuel;
  transmission?: Transmission;
  engineSize?: string;
  engineNo?: string;
  color?: string;
  /** Muayene / trafik sigortası / kasko bitişi (YYYY-MM-DD) */
  inspectionUntil?: string;
  insuranceUntil?: string;
  cascoUntil?: string;
  note?: string;
}

export type Fuel = 'benzin' | 'dizel' | 'lpg' | 'hibrit' | 'elektrik';
export const FUEL_LABELS: Record<Fuel, string> = { benzin: 'Benzin', dizel: 'Dizel', lpg: 'LPG', hibrit: 'Hibrit', elektrik: 'Elektrik' };
export type Transmission = 'manuel' | 'otomatik';
export const TRANSMISSION_LABELS: Record<Transmission, string> = { manuel: 'Manuel', otomatik: 'Otomatik' };

export type WorkOrderStatus = 'kabul' | 'serviste' | 'onay_bekliyor' | 'hazir' | 'teslim';

export const WORK_ORDER_STATUSES: WorkOrderStatus[] = ['kabul', 'serviste', 'onay_bekliyor', 'hazir', 'teslim'];

export interface WorkOrder extends Base {
  /** Dükkana özel sıra no: "2026-0001" */
  no: string;
  vehicleId: ID;
  /** İş emrinin açıldığı andaki araç sahibi. Borç bu müşteriye yazılır. */
  customerId: ID;
  status: WorkOrderStatus;
  complaint: string;
  /** Aracın geldiği andaki km (opsiyonel) */
  km?: number;
  readyAt: ISODate | null;
  deliveredAt: ISODate | null;
}

export type ItemType = 'parca' | 'iscilik';

export interface WorkOrderItem extends Base {
  workOrderId: ID;
  type: ItemType;
  description: string;
  qty: number;
  /** KDV hariç birim fiyat, kuruş */
  unitPrice: Kurus;
  /** Yüzde olarak KDV oranı (20 = %20) */
  vatRate: number;
  /**
   * Usta doğrudan eklediyse true başlar.
   * Teklife giren kalem false başlar, teklif onaylanınca true olur.
   * Sadece onaylı kalemler toplama ve borca girer.
   */
  approved: boolean;

  // ----- Sadece parça kalemleri için (2. aşama) -----
  /** Parça stoktan mı kullanıldı, dışarıdan mı alındı. Eski kayıtlarda geçişle "disaridan" yazıldı. */
  source?: ItemSource;
  /** source = "stok" ise hangi stok kalemi */
  stockItemId?: ID;
  /** source = "disaridan" ise KDV hariç birim alış fiyatı (kuruş). Bilinmiyorsa boş. */
  purchasePrice?: Kurus;
  /** Dışarıdan alındıysa hangi parçacıdan */
  supplierId?: ID;
}

export type ItemSource = 'stok' | 'disaridan';

export type QuoteStatus = 'bekliyor' | 'onaylandi' | 'reddedildi';
export type QuoteDecider = 'usta' | 'musteri_link';

export interface Quote extends Base {
  workOrderId: ID;
  itemIds: ID[];
  status: QuoteStatus;
  sentAt: ISODate;
  decidedAt: ISODate | null;
  decidedVia: QuoteDecider | null;
}

export type LedgerKind = 'borc' | 'odeme';
export type PaymentMethod = 'nakit' | 'kart' | 'havale';

/** Cari hareket. Müşteri bakiyesi yalnızca bu tablodan hesaplanır. */
export interface LedgerEntry extends Base {
  customerId: ID;
  workOrderId?: ID;
  kind: LedgerKind;
  /** Her zaman pozitif, kuruş */
  amount: Kurus;
  /** Sadece ödemede dolu */
  method?: PaymentMethod;
  date: ISODate;
  note?: string;
}

export type TemplateKey =
  | 'arac_hazir'
  | 'durum_guncelleme'
  | 'teklif_onay'
  | 'parca_geldi'
  | 'bakim_hatirlatma'
  | 'borc_hatirlatma';

export interface MessageTemplate extends Base {
  key: TemplateKey;
  title: string;
  body: string;
}

export interface MessageLog extends Base {
  customerId: ID;
  workOrderId?: ID;
  templateKey: TemplateKey;
  text: string;
}

// =====================================================================
// 2. aşama: stok, parçacı, kasa
// =====================================================================

export type StockUnit = 'adet' | 'litre' | 'takim' | 'metre';

export const UNIT_LABELS: Record<StockUnit, string> = {
  adet: 'adet',
  litre: 'litre',
  takim: 'takım',
  metre: 'metre',
};

/**
 * Stok kartı. Miktar burada SAKLANMAZ: StockMovement kayıtlarının
 * toplamından hesaplanır (tek kaynak).
 */
export interface StockItem extends Base {
  name: string;
  /** Parça no / OEM kodu */
  partCode?: string;
  brand: string;
  unit: StockUnit;
  /** Son alış fiyatı, KDV hariç, kuruş. İş emrinde kullanılınca maliyet olarak bu yazılır. */
  purchasePrice: Kurus;
  /** Varsayılan satış fiyatı, KDV hariç, kuruş */
  salePrice: Kurus;
  /** Bu miktarın altına düşünce "Azaldı" uyarısı */
  minQty: number;
  active: boolean;
}

export type StockReason = 'alis' | 'is_emri' | 'iade' | 'duzeltme';

/**
 * Stok hareketi. Hareketler silinmez; yanlışlık ters hareketle düzeltilir.
 *  alis     : parçacıdan alım (+)
 *  is_emri  : iş emrinde kullanım (−)
 *  iade     : iş emrinden stoğa geri dönüş (+) — kalem silindi, adet azaldı, teklif reddedildi
 *  duzeltme : sayım farkı (±)
 */
export interface StockMovement extends Base {
  stockItemId: ID;
  /** + giriş, − çıkış */
  delta: number;
  reason: StockReason;
  workOrderId?: ID;
  workOrderItemId?: ID;
  /** Hareket anındaki birim maliyet (KDV hariç, kuruş) */
  unitCost: Kurus;
  supplierId?: ID;
  date: ISODate;
  note?: string;
}

export interface Supplier extends Base {
  name: string;
  /** 90XXXXXXXXXX ya da boş */
  phone: string;
  note: string;
}

/** Parçacı cari hareketi. Parçacıya borcumuz = borçlar − ödemeler. */
export interface SupplierEntry extends Base {
  supplierId: ID;
  kind: LedgerKind;
  amount: Kurus;
  method?: PaymentMethod;
  date: ISODate;
  note?: string;
  stockMovementId?: ID;
  workOrderItemId?: ID;
}

export type CashDirection = 'giris' | 'cikis';

export type CashCategory =
  | 'tahsilat'
  | 'parca_alis'
  | 'parcaci_odeme'
  | 'kira'
  | 'fatura'
  | 'personel'
  | 'yemek_cay'
  | 'diger';

export const CASH_CATEGORY_LABELS: Record<CashCategory, string> = {
  tahsilat: 'Tahsilat',
  parca_alis: 'Parça alışı',
  parcaci_odeme: 'Parçacıya ödeme',
  kira: 'Kira',
  fatura: 'Fatura',
  personel: 'Personel',
  yemek_cay: 'Yemek / çay',
  diger: 'Diğer',
};

/**
 * Kasa hareketi. Nakit, kart ve havale hepsi burada; gün sonundaki
 * "kasadaki para" sadece nakit olanlardan hesaplanır.
 * Bağlı kayıt alanları hangi işlemden doğduğunu gösterir; bağlısı olan
 * kasa kaydı elle silinemez, bağlı kayıtla birlikte silinir.
 */
export interface CashEntry extends Base {
  direction: CashDirection;
  amount: Kurus;
  method: PaymentMethod;
  category: CashCategory;
  description: string;
  date: ISODate;
  ledgerEntryId?: ID;
  supplierEntryId?: ID;
  workOrderId?: ID;
  /** Dışarıdan alınıp hemen ödenen parça kalemi */
  workOrderItemId?: ID;
  /** Kasadan ödenen stok alışı */
  stockMovementId?: ID;
}

/** Gün sonu kapanışı. date: yerel gün "2026-11-23" */
export interface DayClose extends Base {
  date: string;
  expectedCash: Kurus;
  countedCash: Kurus;
  /** sayılan − beklenen (eksi: kasa eksik) */
  difference: Kurus;
  note: string;
  closedAt: ISODate;
  /** Önceki kapanışlar (gün yeniden kapatıldıysa; yeniden eskiye) */
  revisions?: DayCloseRevision[];
}

export interface DayCloseRevision {
  expectedCash: Kurus;
  countedCash: Kurus;
  difference: Kurus;
  note: string;
  closedAt: ISODate;
}

// =====================================================================
// 3. aşama: durum geçmişi, takip linki, onay kaydı
// =====================================================================

/** İş emrinin her durum değişikliği. Müşteri takip ekranındaki çizelge buradan çizilir. */
export interface WorkOrderStatusLog extends Base {
  workOrderId: ID;
  status: WorkOrderStatus;
  changedAt: ISODate;
}

/**
 * Müşteriye gönderilen giriş gerektirmeyen bağlantı.
 * token tahmin edilemez (32 bayt rastgele, base64url); sıralı id kullanılmaz.
 */
export interface TrackingLink extends Base {
  token: string;
  workOrderId: ID;
  /** İş emri teslim edilince teslim + 30 gün; teslim edilmemişse null (süre dolmaz) */
  expiresAt: ISODate | null;
  revokedAt?: ISODate | null;
}

export type QuoteDecision = 'onaylandi' | 'reddedildi';

/**
 * Teklif kararının değişmeyen kanıt kaydı. Quote üzerindeki status/decidedAt
 * ekranların kullandığı özettir; bu kayıt ise müşterinin gördüğü metni ve
 * kararın verildiği tarayıcıyı saklar. İkisi aynı işlemde yazılır.
 */
export interface ApprovalRecord extends Base {
  quoteId: ID;
  workOrderId: ID;
  decidedVia: QuoteDecider;
  decision: QuoteDecision;
  decidedAt: ISODate;
  userAgent: string;
  /** Müşteriye gösterilen ve onaylanan metnin tamamı */
  consentText: string;
}
