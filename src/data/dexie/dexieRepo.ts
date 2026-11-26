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
 *   (bu dosya)     dükkan, araç/müşteri, mesajlar, bakım
 *
 * Birden çok tabloya yazan işlemler transaction içinde yapılır: ya hepsi
 * yazılır ya hiçbiri. İş kuralları src/domain içinden gelir.
 */
import { customerBalance } from '../../domain/ledger';
import { transferOwnership } from '../../domain/rules';
import type { Customer, ID, Vehicle } from '../../domain/types';
import { nowISO } from '../../lib/id';
import { normalizePhone } from '../../lib/phone';
import { isValidPlate, normalizePlate } from '../../lib/plate';
import { DEFAULT_TEMPLATES } from '../defaultTemplates';
import { buildSeed } from '../seed';
import { RepoError, type CustomerRef, type NewCustomerInput, type Repo, type VehicleSummary } from '../types';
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
  };
}

function validateCustomer(input: NewCustomerInput): NewCustomerInput {
  const name = input.name.trim();
  if (!name) throw new RepoError('Müşteri adını yazın.');
  const phone = normalizePhone(input.phone);
  if (!phone) throw new RepoError('Telefon numarası eksik ya da hatalı. Örnek: 0532 000 00 01');
  return { name, phone, whatsappConsent: input.whatsappConsent };
}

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
    async listVehicles(search = '') {
      await ensureShop();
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
          const vehicle: Vehicle = {
            ...b,
            plate,
            brand: input.brand.trim(),
            model: input.model.trim(),
            year: input.year,
            km: input.km,
            vin: input.vin?.trim().toLocaleUpperCase('tr-TR') || undefined,
            currentOwnerId: owner.id,
            ownerHistory: [{ customerId: owner.id, from: b.createdAt, to: null }],
          };
          await db.vehicles.add(vehicle);
          return vehicle;
        });
      }),

    updateVehicle: (vehicleId, patch) =>
      write(async () => {
        await mustGet(db.vehicles.get(vehicleId), 'Araç');
        await db.vehicles.update(vehicleId, { ...patch, updatedAt: nowISO() });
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
        const merged = validateCustomer({ ...current, ...patch });
        await db.customers.update(customerId, { ...merged, updatedAt: nowISO() });
      }),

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
