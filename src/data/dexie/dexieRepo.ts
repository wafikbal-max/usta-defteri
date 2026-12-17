/**
 * Repo'nun IndexedDB (Dexie) uygulaması.
 *
 * Alanlara bölündü; her dosya Repo'nun bir kısmını uygular:
 *   workOrderRepo  iş emri, kalem, teklif
 *   ledgerRepo     müşteri ödemeleri ve veresiye
 *   stockRepo      stok
 *   supplierRepo   parçacılar
 *   cashRepo       kasa ve gün sonu
 *   trackingRepo   müşteri takip bağlantısı ve bağlantıdan teklif kararı
 *   bakimRepo      bakım kayıtları, yaklaşanlar, hatırlatmalar
 *   (bu dosya)     dükkan, araç/müşteri, mesajlar, bakım
 *
 * Birden çok tabloya yazan işlemler transaction içinde yapılır: ya hepsi
 * yazılır ya hiçbiri. İş kuralları src/domain içinden gelir.
 */
import { averageCollectionDays, customerBalance } from '../../domain/ledger';
import { zamanCizelgesiKur } from '../../domain/zamanCizelgesi';
import { transferOwnership } from '../../domain/rules';
import type { Customer, ID, Vehicle } from '../../domain/types';
import { nowISO } from '../../lib/id';
import { normalizePhone } from '../../lib/phone';
import { isValidPlate, normalizePlate } from '../../lib/plate';
import { DEFAULT_TEMPLATES } from '../defaultTemplates';
import { buildSeed } from '../seed';
import { aracGirdisiniDogrula, musteriGirdisiniDogrula } from '../ortak/dogrulama';
import { RepoError, type CustomerInput, type CustomerRef, type CustomerSummary, type NewCustomerInput, type Repo, type VehicleSummary } from '../types';
import { bakimRepo } from './bakimRepo';
import { cashRepo } from './cashRepo';
import { createContext, type Ctx } from './context';
import { ledgerRepo } from './ledgerRepo';
import { stockRepo } from './stockRepo';
import { supplierRepo } from './supplierRepo';
import { trackingRepo } from './trackingRepo';
import { workOrderRepo } from './workOrderRepo';

export function createDexieRepo(dbName = 'usta-defteri'): Repo {
  const ctx = createContext(dbName);
  const { summarize, ...workOrders } = workOrderRepo(ctx);
  return {
    ...coreRepo(ctx, summarize),
    ...workOrders,
    ...ledgerRepo(ctx),
    ...stockRepo(ctx),
    ...supplierRepo(ctx),
    ...cashRepo(ctx),
    ...trackingRepo(ctx),
    ...bakimRepo(ctx),
  };
}

function validateCustomer(input: NewCustomerInput): NewCustomerInput {
  const name = input.name.trim();
  if (!name) throw new RepoError('Müşteri adını yazın.');
  const phone = normalizePhone(input.phone);
  if (!phone) throw new RepoError('Telefon numarası eksik ya da hatalı. Örnek: 0532 000 00 01');
  return { name, phone, whatsappConsent: input.whatsappConsent };
}

/** Dexie kaydında null tutulmaz: null alan silinmiş sayılır (isteğe bağlı alan yok olur) */
function nullsuz<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as T;
}

const TELEFON_KAYITLI = 'Bu telefon numarası başka bir müşteride kayıtlı.';

function coreRepo(
  ctx: Ctx,
  summarize: ReturnType<typeof workOrderRepo>['summarize'],
): Pick<
  Repo,
  | 'subscribe'
  | 'getShop'
  | 'updateShop'
  | 'listVehicles'
  | 'findVehicleByPlate'
  | 'getVehicleDetail'
  | 'createVehicle'
  | 'updateVehicle'
  | 'changeOwner'
  | 'listCustomers'
  | 'updateCustomer'
  | 'createCustomer'
  | 'findCustomerByPhone'
  | 'listCustomerSummaries'
  | 'getCustomerDetail'
  | 'listTemplates'
  | 'getTemplate'
  | 'updateTemplate'
  | 'logMessage'
  | 'loadSeed'
  | 'resetAll'
> {
  const { db, listeners, write, rw, ensureShop, base, mustGet } = ctx;

  /** Müşteri seçimi ya da yeni müşteri oluşturma (transaction içinde çağrılır) */
  async function resolveCustomer(ref: CustomerRef, shopId: ID): Promise<Customer> {
    if ('existingId' in ref) return mustGet(db.customers.get(ref.existingId), 'Müşteri');
    const customer: Customer = { ...base(shopId), ...validateCustomer(ref.create) };
    await db.customers.add(customer);
    return customer;
  }

  const balanceOf = async (customerId: ID) =>
    customerBalance(await db.ledger.where('customerId').equals(customerId).toArray());

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    // ----- Dükkan -----
    getShop: ensureShop,

    updateShop: (patch) =>
      write(async () => {
        const shop = await ensureShop();
        await db.shops.update(shop.id, { ...patch, updatedAt: nowISO() });
      }),

    // ----- Araç ve müşteri -----
    async listVehicles(search = '', page) {
      await ensureShop();
      if (page && (!(page.limit >= 1 && page.limit <= 200) || !(page.offset >= 0))) throw new RepoError('Sayfa bilgisi hatalı.');
      const [vehicles, customers, orders, ledger] = await Promise.all([
        db.vehicles.toArray(),
        db.customers.toArray(),
        db.workOrders.where('status').notEqual('teslim').toArray(),
        db.ledger.toArray(),
      ]);
      const cMap = new Map(customers.map((c) => [c.id, c]));

      const q = search.trim();
      const plateQ = normalizePlate(q);
      const nameQ = q.toLocaleLowerCase('tr-TR');
      const matches = (v: Vehicle) => {
        if (!q) return true;
        if (plateQ && v.plate.includes(plateQ)) return true;
        const owner = cMap.get(v.currentOwnerId);
        return !!owner && owner.name.toLocaleLowerCase('tr-TR').includes(nameQ);
      };

      const list: VehicleSummary[] = vehicles.filter(matches).map((vehicle) => {
        const open = orders
          .filter((o) => o.vehicleId === vehicle.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        return {
          vehicle,
          owner: cMap.get(vehicle.currentOwnerId) ?? null,
          openWorkOrder: open ?? null,
          balance: customerBalance(ledger.filter((l) => l.customerId === vehicle.currentOwnerId)),
        };
      });
      if (page)
        return list
          .sort((a, b) => a.vehicle.plate.localeCompare(b.vehicle.plate) || a.vehicle.id.localeCompare(b.vehicle.id))
          .slice(page.offset, page.offset + page.limit);
      // Açık işi olanlar üstte, sonra son güncellenen
      return list.sort((a, b) => {
        if (!!a.openWorkOrder !== !!b.openWorkOrder) return a.openWorkOrder ? -1 : 1;
        const at = a.openWorkOrder?.updatedAt ?? a.vehicle.updatedAt;
        const bt = b.openWorkOrder?.updatedAt ?? b.vehicle.updatedAt;
        return bt.localeCompare(at);
      });
    },

    async findVehicleByPlate(plate) {
      return (await db.vehicles.where('plate').equals(normalizePlate(plate)).first()) ?? null;
    },

    async getVehicleDetail(vehicleId) {
      const vehicle = await db.vehicles.get(vehicleId);
      if (!vehicle) return null;
      const orders = await db.workOrders.where('vehicleId').equals(vehicleId).toArray();
      orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const historyCustomers = await db.customers.bulkGet(vehicle.ownerHistory.map((p) => p.customerId));
      return {
        vehicle,
        owner: (await db.customers.get(vehicle.currentOwnerId)) ?? null,
        ownerHistory: vehicle.ownerHistory.map((p, i) => ({ customer: historyCustomers[i] ?? null, from: p.from, to: p.to })),
        workOrders: await summarize(orders),
        ownerBalance: await balanceOf(vehicle.currentOwnerId),
      };
    },

    createVehicle: (input) =>
      write(async () => {
        const shop = await ensureShop();
        const plate = normalizePlate(input.plate);
        if (!isValidPlate(plate)) throw new RepoError('Plaka hatalı görünüyor. Örnek: 34 ABC 123');
        if (!input.brand.trim()) throw new RepoError('Marka yazın.');
        return db.transaction('rw', db.vehicles, db.customers, async () => {
          if (await db.vehicles.where('plate').equals(plate).count()) throw new RepoError('Bu plaka zaten kayıtlı.');
          const owner = await resolveCustomer(input.owner, shop.id);
          const b = base(shop.id);
          const { owner: _sahip, plate: _plaka, ...ayrinti } = input;
          const vehicle: Vehicle = nullsuz({
            ...b,
            ...aracGirdisiniDogrula(ayrinti),
            plate,
            brand: input.brand.trim(),
            model: input.model.trim(),
            vin: input.vin?.trim().toLocaleUpperCase('tr-TR') || undefined,
            currentOwnerId: owner.id,
            ownerHistory: [{ customerId: owner.id, from: b.createdAt, to: null }],
          }) as Vehicle;
          await db.vehicles.add(vehicle);
          return vehicle;
        });
      }),

    updateVehicle: (vehicleId, patch) =>
      write(async () => {
        const current = await mustGet(db.vehicles.get(vehicleId), 'Araç');
        const temiz = aracGirdisiniDogrula(patch);
        // put: silinen (null) alanlar kayıttan çıkar
        await db.vehicles.put(nullsuz({ ...current, ...temiz, updatedAt: nowISO() }) as Vehicle);
      }),

    changeOwner: (vehicleId, ownerRef) =>
      write(async () => {
        const shop = await ensureShop();
        await db.transaction('rw', db.vehicles, db.customers, async () => {
          const vehicle = await mustGet(db.vehicles.get(vehicleId), 'Araç');
          const owner = await resolveCustomer(ownerRef, shop.id);
          if (owner.id === vehicle.currentOwnerId) throw new RepoError('Araç zaten bu müşteride.');
          const at = nowISO();
          await db.vehicles.update(vehicleId, { ...transferOwnership(vehicle, owner.id, at), updatedAt: at });
        });
      }),

    async listCustomers() {
      const list = await db.customers.toArray();
      return list.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    },

    updateCustomer: (customerId, patch) =>
      write(async () => {
        const current = await mustGet(db.customers.get(customerId), 'Müşteri');
        const temiz = musteriGirdisiniDogrula(patch);
        if (temiz.phone && temiz.phone !== current.phone && (await db.customers.where('phone').equals(temiz.phone).count()) > 0)
          throw new RepoError(TELEFON_KAYITLI);
        const merged = { ...current, ...temiz, ...validateCustomer({ ...current, ...temiz } as NewCustomerInput) };
        // put: silinen (null) alanlar kayıttan çıkar
        await db.customers.put(nullsuz({ ...merged, updatedAt: nowISO() }) as Customer);
      }),

    createCustomer: (input: CustomerInput) =>
      write(async () => {
        const shop = await ensureShop();
        const temiz = musteriGirdisiniDogrula(input) as CustomerInput;
        const temel = validateCustomer(temiz);
        if ((await db.customers.where('phone').equals(temel.phone).count()) > 0) throw new RepoError(TELEFON_KAYITLI);
        const customer = nullsuz({ ...base(shop.id), ...temiz, ...temel }) as Customer;
        await db.customers.add(customer);
        return customer;
      }),

    async findCustomerByPhone(phone) {
      const p = normalizePhone(phone);
      if (!p) return null;
      return (await db.customers.where('phone').equals(p).first()) ?? null;
    },

    async getCustomerDetail(customerId) {
      const customer = await db.customers.get(customerId);
      if (!customer) return null;
      const [vehicles, orders, ledger, messages] = await Promise.all([
        db.vehicles.toArray(),
        db.workOrders.where('customerId').equals(customerId).toArray(),
        db.ledger.where('customerId').equals(customerId).toArray(),
        db.messageLogs.where('customerId').equals(customerId).toArray(),
      ]);
      orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      const ids = orders.map((o) => o.id);
      const [statusHistory, approvals] = await Promise.all([
        db.statusLogs.where('workOrderId').anyOf(ids).toArray(),
        db.approvalRecords.where('workOrderId').anyOf(ids).toArray(),
      ]);
      const benim = vehicles.filter((v) => v.ownerHistory.some((p) => p.customerId === customerId));
      const ownerships = benim.flatMap((v) =>
        v.ownerHistory.filter((p) => p.customerId === customerId).map((p) => ({ vehicleId: v.id, plate: v.plate, from: p.from, to: p.to })),
      );
      return {
        customer,
        balance: customerBalance(ledger),
        avgCollectionDays: averageCollectionDays(ledger),
        appStatus: 'yok',
        vehicles: benim.sort((a, b) => a.plate.localeCompare(b.plate)).map((vehicle) => ({ vehicle, current: vehicle.currentOwnerId === customerId })),
        workOrders: await summarize(orders),
        ledger,
        timeline: zamanCizelgesiKur({ workOrders: orders, statusHistory, approvals, ledger, messages, ownerships, invites: [], requests: [], requestAnswers: [], appointments: [] }),
      };
    },

    async listCustomerSummaries(q) {
      if (!(q.limit >= 1 && q.limit <= 200) || !(q.offset >= 0)) throw new RepoError('Sayfa bilgisi hatalı.');
      const [customers, vehicles, orders, ledger] = await Promise.all([
        db.customers.toArray(),
        db.vehicles.toArray(),
        db.workOrders.toArray(),
        db.ledger.toArray(),
      ]);
      const ara = q.search?.trim() ?? '';
      const ad = ara.toLocaleLowerCase('tr-TR');
      const rakam = ara.replace(/\D/g, '');
      const plaka = ara.replace(/\s/g, '').toLocaleUpperCase('tr-TR');
      const satirlar: CustomerSummary[] = customers.map((customer) => {
        const plates = vehicles.filter((v) => v.currentOwnerId === customer.id).map((v) => v.plate).sort();
        const son = orders.filter((o) => o.customerId === customer.id).map((o) => o.createdAt).sort().at(-1) ?? null;
        return {
          customer,
          balance: customerBalance(ledger.filter((l) => l.customerId === customer.id)),
          plates,
          lastVisit: son,
          appStatus: 'yok',
        };
      });
      return satirlar
        .filter(
          (r) =>
            !ara ||
            r.customer.name.toLocaleLowerCase('tr-TR').includes(ad) ||
            (rakam.length >= 3 && r.customer.phone.includes(rakam)) ||
            (plaka !== '' && r.plates.some((p) => p.includes(plaka))),
        )
        .filter((r) => q.filter !== 'borclu' || r.balance > 0)
        .sort(
          (a, b) =>
            a.customer.name.toLocaleLowerCase('tr-TR').localeCompare(b.customer.name.toLocaleLowerCase('tr-TR'), 'tr') ||
            a.customer.id.localeCompare(b.customer.id),
        )
        .slice(q.offset, q.offset + q.limit);
    },

    // ----- Mesajlar -----
    async listTemplates() {
      await ensureShop();
      const list = await db.messageTemplates.toArray();
      const order = DEFAULT_TEMPLATES.map((t) => t.key);
      return list.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    },

    async getTemplate(key) {
      await ensureShop();
      return (await db.messageTemplates.where('key').equals(key).first()) ?? null;
    },

    updateTemplate: (key, patch) =>
      write(async () => {
        const t = await mustGet(db.messageTemplates.where('key').equals(key).first(), 'Şablon');
        if (patch.body !== undefined && !patch.body.trim()) throw new RepoError('Mesaj metni boş olamaz.');
        await db.messageTemplates.update(t.id, { ...patch, updatedAt: nowISO() });
      }),

    logMessage: (input) =>
      write(async () => {
        const shop = await ensureShop();
        const log = { ...base(shop.id), ...input };
        await db.messageLogs.add(log);
        return log;
      }),

    // ----- Bakım -----
    loadSeed: () =>
      write(async () => {
        const s = buildSeed();
        await rw(async () => {
          await Promise.all(db.allTables.map((t) => t.clear()));
          await db.shops.add(s.shop);
          await db.customers.bulkAdd(s.customers);
          await db.vehicles.bulkAdd(s.vehicles);
          await db.workOrders.bulkAdd(s.workOrders);
          await db.workOrderItems.bulkAdd(s.items);
          await db.quotes.bulkAdd(s.quotes);
          await db.ledger.bulkAdd(s.ledger);
          await db.messageTemplates.bulkAdd(s.templates);
          await db.stockItems.bulkAdd(s.stockItems);
          await db.stockMovements.bulkAdd(s.stockMovements);
          await db.suppliers.bulkAdd(s.suppliers);
          await db.supplierEntries.bulkAdd(s.supplierEntries);
          await db.cashEntries.bulkAdd(s.cashEntries);
          await db.dayCloses.bulkAdd(s.dayCloses);
          await db.statusLogs.bulkAdd(s.statusLogs);
        });
      }),

    resetAll: () =>
      write(async () => {
        await rw(async () => {
          await Promise.all(db.allTables.map((t) => t.clear()));
        });
        await ensureShop();
      }),
  };
}
