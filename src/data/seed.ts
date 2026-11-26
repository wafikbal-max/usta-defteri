/**
 * Örnek veriler. Saf bir fonksiyon: veritabanına yazmaz, kayıtları üretir.
 * Tarihler "şimdi"ye göre geriye doğru hesaplanır, böylece hangi gün
 * yüklenirse yüklensin "12 gün önce teslim" gibi ilişkiler korunur.
 *
 * Ortalama tahsilat süreleri (bilerek farklı):
 *  - Ahmet Yılmaz     → aynı gün öder (0 gün)
 *  - Ayşe Demir       → 9 günde öder, borcu yok
 *  - Arslan Nakliyat  → 18 günde öder, şu an kısmi borcu var
 *  - Mehmet Kaya      → 42 günde öder, şu an borcu var
 *  - Hasan Çelik      → aracını sattı, eski borcu kısmen ödenmiş (ortalama yok)
 *  - Fatma Şahin      → Hasan'ın aracını aldı; eski borç ona geçmez
 *
 * 2. aşama:
 *  - 15 stok kalemi (yağ filtresi, silecek, antifriz azaldı; ateşleme bobini eksi)
 *  - 3 parçacı (Başkent Oto Yedek'e açık borç var)
 *  - İş emri parçalarının bir kısmı stoktan, bir kısmı dışarıdan alınmış
 *  - Her müşteri ödemesinin kasa girişi, son 7 güne yayılmış giderler
 *  - 2 gün önce kapatılmış bir gün sonu (50 ₺ eksik çıkmış)
 */
import { expectedCash } from '../domain/cash';
import { deliveryDebtAmount } from '../domain/rules';
import type {
  CashCategory,
  CashEntry,
  Customer,
  DayClose,
  ItemType,
  LedgerEntry,
  MessageTemplate,
  PaymentMethod,
  Quote,
  Shop,
  StockItem,
  StockMovement,
  StockUnit,
  Supplier,
  SupplierEntry,
  Vehicle,
  WorkOrder,
  WorkOrderItem,
  WorkOrderStatus,
  WorkOrderStatusLog,
} from '../domain/types';
import { formatWorkOrderNo } from '../domain/workOrder';
import { dayKey } from '../lib/date';
import { newId } from '../lib/id';
import { DEFAULT_TEMPLATES } from './defaultTemplates';

export interface SeedData {
  shop: Shop;
  customers: Customer[];
  vehicles: Vehicle[];
  workOrders: WorkOrder[];
  items: WorkOrderItem[];
  quotes: Quote[];
  ledger: LedgerEntry[];
  templates: MessageTemplate[];
  stockItems: StockItem[];
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  supplierEntries: SupplierEntry[];
  cashEntries: CashEntry[];
  dayCloses: DayClose[];
  statusLogs: WorkOrderStatusLog[];
}

/** Lira → kuruş (sadece okunabilirlik için) */
const TL = (lira: number) => Math.round(lira * 100);

export function buildSeed(now = new Date()): SeedData {
  const year = now.getFullYear();
  /** n gün önce, belirtilen saatte (yerel saat) */
  const ago = (days: number, hour = 10, minute = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() - days);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  const shopId = newId();
  const stamp = (at: string) => ({ shopId, createdAt: at, updatedAt: at });

  // ---------- Dükkan ----------
  const shop: Shop = {
    id: shopId,
    name: 'Yıldız Oto Servis',
    address: 'Ostim Sanayi Sitesi 1234. Sk. No:7, Yenimahalle / Ankara',
    phone: '905320000099',
    taxOffice: 'Ostim',
    taxNo: '1234567890',
    nextWorkOrderNo: 11,
    workOrderYear: year,
    createdAt: ago(400),
    updatedAt: ago(400),
  };

  // ---------- Müşteriler ----------
  const mk = (name: string, phoneLast: number, consent: boolean, since: number): Customer => ({
    id: newId(),
    name,
    phone: `90532000000${phoneLast}`,
    whatsappConsent: consent,
    ...stamp(ago(since)),
  });
  const ahmet = mk('Ahmet Yılmaz', 1, true, 300);
  const mehmet = mk('Mehmet Kaya', 2, true, 280);
  const ayse = mk('Ayşe Demir', 3, true, 200);
  const hasan = mk('Hasan Çelik', 4, false, 1100);
  const fatma = mk('Fatma Şahin', 5, true, 50);
  const arslan = mk('Arslan Nakliyat (Mustafa Arslan)', 6, true, 365);
  const customers = [ahmet, mehmet, ayse, hasan, fatma, arslan];

  // ---------- Araçlar ----------
  const car = (plate: string, brand: string, model: string, yr: number, km: number, owner: Customer, vin?: string): Vehicle => ({
    id: newId(),
    plate,
    brand,
    model,
    year: yr,
    km,
    vin,
    currentOwnerId: owner.id,
    ownerHistory: [{ customerId: owner.id, from: owner.createdAt, to: null }],
    ...stamp(owner.createdAt),
  });
  const egea = car('34ABC123', 'Fiat', 'Egea 1.3 Multijet', 2019, 128400, ahmet, 'ZFA35600006H12345');
  const clio = car('06KLM456', 'Renault', 'Clio 1.2', 2016, 164200, mehmet);
  const focus = car('35DT789', 'Ford', 'Focus 1.6 TDCi', 2018, 142000, ayse);
  const corolla = car('34HSN42', 'Toyota', 'Corolla 1.6', 2015, 198500, hasan);
  const transit = car('16ART1907', 'Ford', 'Transit Custom', 2020, 231000, arslan);
  const doblo = car('16ART1908', 'Fiat', 'Doblo Cargo', 2021, 176300, arslan);
  const i20 = car('41ZB220', 'Hyundai', 'i20 1.4', 2022, 29800, ayse);

  // Corolla 50 gün önce Hasan'dan Fatma'ya satıldı
  const saleAt = ago(50, 15);
  corolla.ownerHistory = [
    { customerId: hasan.id, from: hasan.createdAt, to: saleAt },
    { customerId: fatma.id, from: saleAt, to: null },
  ];
  corolla.currentOwnerId = fatma.id;
  corolla.updatedAt = saleAt;

  const vehicles = [egea, clio, focus, corolla, transit, doblo, i20];

  // ---------- Parçacılar ----------
  const supplier = (name: string, phoneLast: string, note: string): Supplier => ({
    id: newId(),
    name,
    phone: `9053200000${phoneLast}`,
    note,
    ...stamp(ago(300)),
  });
  const baskent = supplier('Başkent Oto Yedek Parça', '11', 'Fren, triger, ön takım. Ay sonu öder.');
  const ostim = supplier('Ostim Filtre & Yağ', '12', 'Yağ ve filtre toptancısı');
  const kardesler = supplier('Kardeşler Akü', '13', '');
  const suppliers = [baskent, ostim, kardesler];

  // ---------- Kayıt dizileri ----------
  const workOrders: WorkOrder[] = [];
  const items: WorkOrderItem[] = [];
  const ledger: LedgerEntry[] = [];
  const quotes: Quote[] = [];
  const stockItems: StockItem[] = [];
  const stockMovements: StockMovement[] = [];
  const supplierEntries: SupplierEntry[] = [];
  const cashEntries: CashEntry[] = [];

  const cash = (
    direction: 'giris' | 'cikis',
    amount: number,
    method: PaymentMethod,
    category: CashCategory,
    description: string,
    at: string,
    links: Partial<CashEntry> = {},
  ) => {
    const e: CashEntry = { id: newId(), direction, amount, method, category, description, date: at, ...links, ...stamp(at) };
    cashEntries.push(e);
    return e;
  };

  /** Parça alımının parası: kasadan ya da parçacıya borç (repo'daki recordPurchase ile aynı kural) */
  const purchaseMoney = (
    amount: number,
    pay: { mode: 'kasa'; method: PaymentMethod } | { mode: 'borc' },
    sup: Supplier | undefined,
    at: string,
    description: string,
    links: { workOrderId?: string; workOrderItemId?: string; stockMovementId?: string },
  ) => {
    if (pay.mode === 'borc') {
      supplierEntries.push({
        id: newId(),
        supplierId: sup!.id,
        kind: 'borc',
        amount,
        date: at,
        note: description,
        workOrderItemId: links.workOrderItemId,
        stockMovementId: links.stockMovementId,
        ...stamp(at),
      });
    } else {
      cash('cikis', amount, pay.method, 'parca_alis', description, at, links);
    }
  };

  // ---------- Stok kartları ----------
  const stock = (name: string, partCode: string, brand: string, unit: StockUnit, buy: number, sell: number, minQty: number) => {
    const s: StockItem = {
      id: newId(),
      name,
      partCode,
      brand,
      unit,
      purchasePrice: TL(buy),
      salePrice: TL(sell),
      minQty,
      active: true,
      ...stamp(ago(110)),
    };
    stockItems.push(s);
    return s;
  };
  const yag = stock('Motor yağı 5W-30', 'CASTROL-5W30', 'Castrol', 'litre', 320, 450, 20);
  const yagFiltresi = stock('Yağ filtresi', 'W712/75', 'Mann', 'adet', 180, 350, 5);
  const havaFiltresi = stock('Hava filtresi', 'C2774', 'Mann', 'adet', 220, 400, 4);
  const polenFiltresi = stock('Polen filtresi', 'CU2939', 'Mann', 'adet', 150, 300, 4);
  const balata = stock('Ön balata takımı', 'BP-1520', 'Bosch', 'takim', 600, 950, 3);
  const disk = stock('Ön fren diski', 'BD-1188', 'Bosch', 'adet', 800, 1250, 4);
  const buji = stock('Buji', 'BKR6E', 'NGK', 'adet', 120, 220, 8);
  const aku = stock('Akü 60 Ah', 'AKU-60', 'Mutlu', 'adet', 2800, 3900, 2);
  const silecek = stock('Silecek süpürgesi', 'AERO-600', 'Bosch', 'adet', 200, 380, 4);
  const antifriz = stock('Antifriz', 'ANT-G12', 'Petrol Ofisi', 'litre', 140, 250, 5);
  const kayis = stock('V kayışı', '6PK1070', 'Gates', 'adet', 550, 900, 2);
  const bobin = stock('Ateşleme bobini', '0221504470', 'Bosch', 'adet', 1300, 1900, 2);
  const debriyaj = stock('Debriyaj seti', 'LUK-620', 'LuK', 'takim', 4800, 6500, 1);
  const rotil = stock('Rotil', 'TRW-JBJ', 'TRW', 'adet', 380, 650, 4);
  const hidrolik = stock('Fren hidroliği', 'DOT4', 'Bosch', 'litre', 160, 300, 3);

  /** Stok alışı: hareket + parası */
  const buy = (
    s: StockItem,
    qty: number,
    daysAgo: number,
    sup: Supplier,
    pay: { mode: 'kasa'; method: PaymentMethod } | { mode: 'borc' },
  ) => {
    const at = ago(daysAgo, 11);
    const m: StockMovement = {
      id: newId(),
      stockItemId: s.id,
      delta: qty,
      reason: 'alis',
      unitCost: s.purchasePrice,
      supplierId: sup.id,
      date: at,
      ...stamp(at),
    };
    stockMovements.push(m);
    purchaseMoney(qty * s.purchasePrice, pay, sup, at, `Stok alışı: ${s.name} × ${qty}`, { stockMovementId: m.id });
  };

  // İlk stok alımları (ateşleme bobini hiç alınmadı → kullanılınca eksiye düşer)
  const havale = { mode: 'kasa', method: 'havale' } as const;
  const nakit = { mode: 'kasa', method: 'nakit' } as const;
  const borc = { mode: 'borc' } as const;
  buy(yag, 40, 100, ostim, havale);
  buy(yagFiltresi, 3, 100, ostim, havale);
  buy(havaFiltresi, 6, 100, ostim, havale);
  buy(polenFiltresi, 6, 100, ostim, havale);
  buy(balata, 5, 95, baskent, borc);
  buy(disk, 8, 95, baskent, borc);
  buy(rotil, 6, 95, baskent, borc);
  buy(kayis, 3, 95, baskent, borc);
  buy(debriyaj, 2, 95, baskent, borc);
  buy(hidrolik, 4, 95, baskent, borc);
  buy(buji, 16, 95, baskent, borc);
  buy(silecek, 2, 95, baskent, borc);
  buy(antifriz, 2, 95, baskent, borc);
  buy(aku, 3, 90, kardesler, nakit);

  // ---------- İş emirleri ----------
  let seq = 0;

  /** Parça kaleminin kaynağı: stoktan ya da dışarıdan (alış fiyatı + parası) */
  type Link =
    | { stock: StockItem }
    | { ext: { buy: number; supplier?: Supplier; pay: { mode: 'kasa'; method: PaymentMethod } | { mode: 'borc' } } };
  // tür, açıklama, adet, birim satış fiyatı (TL), onaylı?, kaynak
  type ItemSpec = [ItemType, string, number, number, boolean?, Link?];

  /**
   * İş emri üretir. deliveredDaysAgo verilirse teslim edilmiş sayılır
   * ve borç kaydı (repo'daki kuralla aynı şekilde) oluşturulur.
   */
  const order = (opts: {
    vehicle: Vehicle;
    customer: Customer;
    status: WorkOrderStatus;
    complaint: string;
    createdDaysAgo: number;
    deliveredDaysAgo?: number;
    readyDaysAgo?: number;
    km?: number;
    items: ItemSpec[];
  }): { wo: WorkOrder; items: WorkOrderItem[] } => {
    seq += 1;
    const createdAt = ago(opts.createdDaysAgo, 9, 15);
    const deliveredAt = opts.deliveredDaysAgo !== undefined ? ago(opts.deliveredDaysAgo, 17, 30) : null;
    const readyAt =
      opts.readyDaysAgo !== undefined
        ? ago(opts.readyDaysAgo, 15)
        : opts.deliveredDaysAgo !== undefined
          ? ago(opts.deliveredDaysAgo, 14)
          : null;
    const wo: WorkOrder = {
      id: newId(),
      no: formatWorkOrderNo(year, seq),
      vehicleId: opts.vehicle.id,
      customerId: opts.customer.id,
      status: opts.status,
      complaint: opts.complaint,
      km: opts.km,
      readyAt,
      deliveredAt,
      ...stamp(createdAt),
    };

    const its = opts.items.map(([type, description, qty, price, approved = true, link]): WorkOrderItem => {
      const item: WorkOrderItem = {
        id: newId(),
        workOrderId: wo.id,
        type,
        description,
        qty,
        unitPrice: TL(price),
        vatRate: 20,
        approved,
        ...stamp(createdAt),
      };
      if (type !== 'parca') return item;

      if (link && 'stock' in link) {
        item.source = 'stok';
        item.stockItemId = link.stock.id;
        stockMovements.push({
          id: newId(),
          stockItemId: link.stock.id,
          delta: -qty,
          reason: 'is_emri',
          workOrderId: wo.id,
          workOrderItemId: item.id,
          unitCost: link.stock.purchasePrice,
          date: createdAt,
          ...stamp(createdAt),
        });
      } else {
        // Bağlantısı olmayan eski kayıt: dışarıdan, alış fiyatı bilinmiyor
        item.source = 'disaridan';
        if (link && 'ext' in link) {
          item.purchasePrice = TL(link.ext.buy);
          item.supplierId = link.ext.supplier?.id;
          purchaseMoney(Math.round(qty * TL(link.ext.buy)), link.ext.pay, link.ext.supplier, createdAt, `${description} (${wo.no})`, {
            workOrderId: wo.id,
            workOrderItemId: item.id,
          });
        }
      }
      return item;
    });

    workOrders.push(wo);
    items.push(...its);
    if (deliveredAt) {
      const amount = deliveryDebtAmount(its);
      ledger.push({
        id: newId(),
        customerId: wo.customerId,
        workOrderId: wo.id,
        kind: 'borc',
        amount,
        date: deliveredAt,
        ...stamp(deliveredAt),
      });
    }
    return { wo, items: its };
  };

  /** Müşteri ödemesi + kasa girişi (repo'daki kuralla aynı) */
  const pay = (customer: Customer, amount: number, method: PaymentMethod, daysAgo: number, wo?: WorkOrder, note?: string) => {
    const at = ago(daysAgo, 18);
    const entry: LedgerEntry = {
      id: newId(),
      customerId: customer.id,
      workOrderId: wo?.id,
      kind: 'odeme',
      amount,
      method,
      date: at,
      note,
      ...stamp(at),
    };
    ledger.push(entry);
    cash('giris', amount, method, 'tahsilat', customer.name, at, { ledgerEntryId: entry.id, workOrderId: wo?.id });
  };

  const debtOf = (wo: WorkOrder) => ledger.find((l) => l.workOrderId === wo.id && l.kind === 'borc')!.amount;

  // 1) Mehmet – Clio fren (stoktan). 80 gün önce teslim, 42 gün sonra ödedi.
  const wo1 = order({
    vehicle: clio,
    customer: mehmet,
    status: 'teslim',
    complaint: 'Fren yaparken titreme ve ses var',
    createdDaysAgo: 81,
    deliveredDaysAgo: 80,
    km: 158900,
    items: [
      ['parca', 'Ön fren diski', 2, 1250, true, { stock: disk }],
      ['parca', 'Ön balata takımı', 1, 950, true, { stock: balata }],
      ['iscilik', 'Fren sistemi işçiliği', 1, 800],
    ],
  }).wo;
  pay(mehmet, debtOf(wo1), 'nakit', 38, wo1);

  // 2) Hasan – Corolla triger (dışarıdan, Başkent'e borç). Kısmen ödendi, borç Hasan'da kalır.
  const wo2 = order({
    vehicle: corolla,
    customer: hasan,
    status: 'teslim',
    complaint: 'Triger zamanı geldi',
    createdDaysAgo: 77,
    deliveredDaysAgo: 75,
    km: 192300,
    items: [
      ['parca', 'Triger seti', 1, 4200, true, { ext: { buy: 3100, supplier: baskent, pay: borc } }],
      ['parca', 'Devirdaim pompası', 1, 1800, true, { ext: { buy: 1300, supplier: baskent, pay: borc } }],
      ['iscilik', 'Triger değişim işçiliği', 1, 2500],
    ],
  }).wo;
  pay(hasan, TL(3000), 'nakit', 60, wo2);

  // 3) Ahmet – Egea periyodik bakım (stoktan). Aynı gün kartla ödedi.
  const wo3 = order({
    vehicle: egea,
    customer: ahmet,
    status: 'teslim',
    complaint: 'Periyodik bakım (yağ ve filtreler)',
    createdDaysAgo: 60,
    deliveredDaysAgo: 60,
    km: 120100,
    items: [
      ['parca', 'Motor yağı 5W-30 (litre)', 4, 450, true, { stock: yag }],
      ['parca', 'Yağ filtresi', 1, 350, true, { stock: yagFiltresi }],
      ['parca', 'Hava filtresi', 1, 400, true, { stock: havaFiltresi }],
      ['parca', 'Polen filtresi', 1, 300, true, { stock: polenFiltresi }],
      ['iscilik', 'Bakım işçiliği', 1, 1000],
    ],
  }).wo;
  pay(ahmet, debtOf(wo3), 'kart', 60, wo3);

  // 4) Arslan Nakliyat – önceki dönemden devir borcu, 18 günde ödendi
  const devirAt = ago(70, 12);
  ledger.push({
    id: newId(),
    customerId: arslan.id,
    kind: 'borc',
    amount: TL(8000),
    date: devirAt,
    note: 'Eski defterden devir',
    ...stamp(devirAt),
  });
  pay(arslan, TL(8000), 'havale', 52, undefined, 'Devir ödemesi');

  // 5) Arslan – Transit alternatör (revizyon dışarıda nakit ödendi, kayış stoktan). Kısmen ödendi.
  const wo4 = order({
    vehicle: transit,
    customer: arslan,
    status: 'teslim',
    complaint: 'Akü şarj lambası yanıyor',
    createdDaysAgo: 24,
    deliveredDaysAgo: 22,
    km: 229800,
    items: [
      ['parca', 'Alternatör revizyonu', 1, 3400, true, { ext: { buy: 2400, pay: nakit } }],
      ['parca', 'V kayışı', 1, 900, true, { stock: kayis }],
      ['iscilik', 'Elektrik işçiliği', 1, 1500],
    ],
  }).wo;
  pay(arslan, TL(2000), 'havale', 10, wo4);

  // 6) Ayşe – Focus klima. Eski kayıt gibi: gazın alış fiyatı girilmemiş.
  const wo5 = order({
    vehicle: focus,
    customer: ayse,
    status: 'teslim',
    complaint: 'Klima soğutmuyor',
    createdDaysAgo: 40,
    deliveredDaysAgo: 40,
    km: 140600,
    items: [
      ['parca', 'Klima gazı dolumu', 1, 1200],
      ['iscilik', 'Klima kaçak testi', 1, 600],
    ],
  }).wo;
  pay(ayse, debtOf(wo5), 'nakit', 31, wo5);

  // 7) Mehmet – Clio ön takım (rotil stoktan). 12 gün önce teslim; 2 gün önce 3.000 ₺ verdi.
  const wo6 = order({
    vehicle: clio,
    customer: mehmet,
    status: 'teslim',
    complaint: 'Direksiyon sağa çekiyor, ön takımdan ses',
    createdDaysAgo: 13,
    deliveredDaysAgo: 12,
    km: 164000,
    items: [
      ['parca', 'Rotil', 2, 650, true, { stock: rotil }],
      ['iscilik', 'Rot balans ayarı', 1, 600],
      ['iscilik', 'Ön takım işçiliği', 1, 900],
    ],
  }).wo;
  pay(mehmet, TL(3000), 'nakit', 2, wo6);
  // Arslan dün transit için 2.500 ₺ nakit getirdi (borcu kısmen kapandı)
  pay(arslan, TL(2500), 'nakit', 1, wo4);

  // ---------- Açık iş emirleri ----------

  // 8) Ahmet – Egea cam motoru (Başkent'ten borçla alındı), HAZIR
  order({
    vehicle: egea,
    customer: ahmet,
    status: 'hazir',
    complaint: 'Sol arka cam inmiyor',
    createdDaysAgo: 2,
    readyDaysAgo: 0,
    km: 128400,
    items: [
      ['parca', 'Cam motoru (sol arka)', 1, 1450, true, { ext: { buy: 1050, supplier: baskent, pay: borc } }],
      ['iscilik', 'Kapı döşeme söküm-takım', 1, 500],
    ],
  });

  // 9) Fatma – Corolla (yeni sahibi), ONAY BEKLİYOR (debriyaj seti stoktan ayrıldı)
  const wo8 = order({
    vehicle: corolla,
    customer: fatma,
    status: 'onay_bekliyor',
    complaint: 'Yokuşta debriyaj kaçırıyor',
    createdDaysAgo: 1,
    km: 198500,
    items: [
      ['iscilik', 'Arıza tespiti', 1, 500, true],
      ['parca', 'Debriyaj seti (baskı, disk, rulman)', 1, 6500, false, { stock: debriyaj }],
      ['iscilik', 'Debriyaj değişim işçiliği', 1, 3000, false],
    ],
  });
  const sentAt = ago(0, 9, 40);
  quotes.push({
    id: newId(),
    workOrderId: wo8.wo.id,
    itemIds: wo8.items.filter((i) => !i.approved).map((i) => i.id),
    status: 'bekliyor',
    sentAt,
    decidedAt: null,
    decidedVia: null,
    ...stamp(sentAt),
  });

  // 10) Arslan – Doblo, SERVİSTE (bobin stokta yoktu, takıldı → stok eksiye düştü)
  order({
    vehicle: doblo,
    customer: arslan,
    status: 'serviste',
    complaint: 'Motor arıza lambası yanıyor, tekliyor',
    createdDaysAgo: 1,
    km: 176300,
    items: [
      ['iscilik', 'Arıza tespit (cihaz)', 1, 500],
      ['parca', 'Ateşleme bobini', 1, 1900, true, { stock: bobin }],
    ],
  });

  // 11) Ayşe – i20, KABUL (henüz kalem yok)
  order({
    vehicle: i20,
    customer: ayse,
    status: 'kabul',
    complaint: '30.000 km periyodik bakım',
    createdDaysAgo: 0,
    km: 29800,
    items: [],
  });

  // ---------- Parçacı ödemeleri ----------
  const paySupplier = (sup: Supplier, amount: number, method: PaymentMethod, daysAgo: number) => {
    const at = ago(daysAgo, 16);
    const entry: SupplierEntry = { id: newId(), supplierId: sup.id, kind: 'odeme', amount, method, date: at, note: 'Ödeme', ...stamp(at) };
    supplierEntries.push(entry);
    cash('cikis', amount, method, 'parcaci_odeme', sup.name, at, { supplierEntryId: entry.id });
  };
  paySupplier(baskent, TL(20000), 'havale', 60);
  paySupplier(baskent, TL(5000), 'nakit', 4);

  // ---------- Son 7 günün giderleri ----------
  cash('cikis', TL(150), 'nakit', 'yemek_cay', 'Çay ocağı haftalık', ago(6, 17));
  cash('cikis', TL(15000), 'havale', 'kira', 'Dükkan kirası', ago(5, 10));
  cash('cikis', TL(1850), 'havale', 'fatura', 'Elektrik faturası', ago(3, 12));
  cash('cikis', TL(400), 'nakit', 'yemek_cay', 'Öğle yemeği', ago(2, 13));
  cash('cikis', TL(3000), 'nakit', 'personel', 'Çırak haftalığı', ago(1, 18));
  cash('cikis', TL(120), 'nakit', 'yemek_cay', 'Çay', ago(0, 8, 30));

  // ---------- Gün sonu: 2 gün önce kapatıldı, kasada 50 ₺ eksik çıktı ----------
  const closedDay = dayKey(ago(2));
  const expected = expectedCash(cashEntries, [], closedDay);
  const counted = expected - TL(50);
  const closedAt = ago(2, 19);
  const dayCloses: DayClose[] = [
    {
      id: newId(),
      date: closedDay,
      expectedCash: expected,
      countedCash: counted,
      difference: counted - expected,
      note: 'Bozuk para eksik olabilir',
      closedAt,
      ...stamp(closedAt),
    },
  ];

  // ---------- Durum geçmişi (müşteri takip çizelgesi) ----------
  const statusLogs: WorkOrderStatusLog[] = [];
  const logStatus = (wo: WorkOrder, status: WorkOrderStatus, at: string) =>
    statusLogs.push({ id: newId(), workOrderId: wo.id, status, changedAt: at, ...stamp(at) });
  const plusMinutes = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 60000).toISOString();
  for (const wo of workOrders) {
    logStatus(wo, 'kabul', wo.createdAt);
    if (wo.status !== 'kabul') logStatus(wo, 'serviste', plusMinutes(wo.createdAt, 40));
    const q = quotes.find((x) => x.workOrderId === wo.id);
    if (q) logStatus(wo, 'onay_bekliyor', q.sentAt);
    if (wo.readyAt) logStatus(wo, 'hazir', wo.readyAt);
    if (wo.deliveredAt) logStatus(wo, 'teslim', wo.deliveredAt);
  }

  const templates: MessageTemplate[] = DEFAULT_TEMPLATES.map((t) => ({ id: newId(), ...t, ...stamp(shop.createdAt) }));

  return {
    shop,
    customers,
    vehicles,
    workOrders,
    items,
    quotes,
    ledger,
    templates,
    stockItems,
    stockMovements,
    suppliers,
    supplierEntries,
    cashEntries,
    dayCloses,
    statusLogs,
  };
}
