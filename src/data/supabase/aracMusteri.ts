/**
 * Repo bölümü: dükkân, araç ve müşteri (Dexie'de dexieRepo.ts içindeki coreRepo'nun karşılığı).
 * Plaka ve telefon burada normalleştirilir; SQL kısıtları ikinci kapıdır.
 */
import { approvedTotals } from '../../domain/money';
import { cevapOzeti, type CevapTuru } from '../../domain/talep';
import type { Customer, Shop, Vehicle, WorkOrderItem } from '../../domain/types';
import { normalizePhone } from '../../lib/phone';
import { isValidPlate, normalizePlate } from '../../lib/plate';
import { averageCollectionDays, customerBalance } from '../../domain/ledger';
import { zamanCizelgesiKur, type ZamanHam } from '../../domain/zamanCizelgesi';
import { aracGirdisiniDogrula, musteriGirdisiniDogrula } from '../ortak/dogrulama';
import {
  RepoError,
  type CustomerRef,
  type CustomerDetail,
  type CustomerSummary,
  type NewCustomerInput,
  type Repo,
  type VehicleDetail,
  type VehicleSummary,
  type WorkOrderSummary,
} from '../types';
import type { RpcIstemcisi } from './rpc';

/** `musteri_detay` çıktısı: toplamlar, bakiye ve zaman çizelgesi burada kurulur */
type MusteriDetayJson = Omit<CustomerDetail, 'balance' | 'avgCollectionDays' | 'timeline' | 'workOrders'> &
  Omit<ZamanHam, 'workOrders' | 'ledger' | 'requestAnswers'> & {
    workOrders: (Omit<WorkOrderSummary, 'totals'> & { items: WorkOrderItem[] })[];
    /** Cevap özeti metni burada kurulur (cevapOzeti) */
    requestAnswers: { requestId: string; createdAt: string; tur: CevapTuru; tutar: number | null; altTutar: number | null; ustTutar: number | null; acceptedAt: string | null }[];
  };

export type AracMusteriBolumu = Pick<
  Repo,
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
>;

const TELEFON_HATASI = 'Telefon numarası eksik ya da hatalı. Örnek: 0532 000 00 01';

// Dexie repo'daki metinlerle aynı (dexieRepo.ts validateCustomer)
function musteriyiDogrula(input: NewCustomerInput): NewCustomerInput {
  const name = input.name.trim();
  if (!name) throw new RepoError('Müşteri adını yazın.');
  const phone = normalizePhone(input.phone);
  if (!phone) throw new RepoError(TELEFON_HATASI);
  return { name, phone, whatsappConsent: input.whatsappConsent };
}

function sahibiHazirla(ref: CustomerRef): CustomerRef {
  return 'existingId' in ref ? ref : { create: musteriyiDogrula(ref.create) };
}

/** `arac_detay` çıktısı: iş emirlerinde ham kalemler gelir, toplam burada hesaplanır */
interface AracDetayJson extends Omit<VehicleDetail, 'workOrders'> {
  workOrders: (Omit<WorkOrderSummary, 'totals'> & { items: WorkOrderItem[] })[];
}

/** `yaz`: her başarılı yazmadan sonra dinleyicilere haber verir */
export function aracMusteriBolumu(
  rpc: RpcIstemcisi,
  dukkanId: string,
  yaz: <T>(fn: () => Promise<T>) => Promise<T>,
): AracMusteriBolumu {
  return {
    getShop: () => rpc.cagir<Shop>('dukkan_getir', { p_dukkan: dukkanId }),

    updateShop: (patch) => yaz(() => rpc.cagir<void>('dukkan_guncelle', { p_dukkan: dukkanId, p_bilgi: patch })),

    listVehicles(search = '', page) {
      const q = search.trim();
      return rpc.cagir<VehicleSummary[]>('araclari_listele', {
        p_dukkan: dukkanId,
        p_arama: q.toLocaleLowerCase('tr-TR'),
        p_plaka_arama: normalizePlate(q) || null,
        p_sayfa: page ?? null,
      });
    },

    findVehicleByPlate: (plate) =>
      rpc.cagir<Vehicle | null>('arac_plakayla', { p_dukkan: dukkanId, p_plaka: normalizePlate(plate) }),

    async getVehicleDetail(vehicleId) {
      const d = await rpc.cagir<AracDetayJson | null>('arac_detay', { p_arac: vehicleId });
      if (!d) return null;
      return {
        ...d,
        workOrders: d.workOrders.map(({ items, ...ozet }) => ({ ...ozet, totals: approvedTotals(items) })),
      };
    },

    async createVehicle(input) {
      const plate = normalizePlate(input.plate);
      if (!isValidPlate(plate)) throw new RepoError('Plaka hatalı görünüyor. Örnek: 34 ABC 123');
      if (!input.brand.trim()) throw new RepoError('Marka yazın.');
      const bilgi = {
        plate,
        brand: input.brand.trim(),
        model: input.model.trim(),
        vin: input.vin?.trim().toLocaleUpperCase('tr-TR') || undefined,
        ...aracGirdisiniDogrula({
          year: input.year,
          km: input.km,
          fuel: input.fuel,
          transmission: input.transmission,
          engineSize: input.engineSize,
          engineNo: input.engineNo,
          color: input.color,
          inspectionUntil: input.inspectionUntil,
          insuranceUntil: input.insuranceUntil,
          cascoUntil: input.cascoUntil,
          note: input.note,
        }),
        owner: sahibiHazirla(input.owner),
      };
      return yaz(() => rpc.cagir<Vehicle>('arac_olustur', { p_dukkan: dukkanId, p_bilgi: bilgi }));
    },

    async updateVehicle(vehicleId, patch) {
      const bilgi = aracGirdisiniDogrula(patch);
      await yaz(() => rpc.cagir<void>('arac_guncelle', { p_arac: vehicleId, p_bilgi: bilgi }));
    },

    async changeOwner(vehicleId, owner) {
      const p_sahip = sahibiHazirla(owner);
      await yaz(() => rpc.cagir<void>('sahip_degistir', { p_arac: vehicleId, p_sahip }));
    },

    async listCustomers() {
      const list = await rpc.cagir<Customer[]>('musterileri_listele', { p_dukkan: dukkanId });
      return list.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    },

    async updateCustomer(customerId, patch) {
      const bilgi = musteriGirdisiniDogrula(patch);
      await yaz(() => rpc.cagir<void>('musteri_guncelle', { p_musteri: customerId, p_bilgi: bilgi }));
    },

    async createCustomer(input) {
      const bilgi = musteriGirdisiniDogrula(input);
      return yaz(() => rpc.cagir<Customer>('musteri_olustur', { p_dukkan: dukkanId, p_bilgi: bilgi }));
    },

    async findCustomerByPhone(phone) {
      const p = normalizePhone(phone);
      if (!p) return null;
      return rpc.cagir<Customer | null>('musteri_telefonla', { p_dukkan: dukkanId, p_telefon: p });
    },

    async getCustomerDetail(customerId) {
      const d = await rpc.cagir<MusteriDetayJson | null>('musteri_detay', { p_musteri: customerId });
      if (!d) return null;
      const { statusHistory, approvals, messages, ownerships, invites, requests, requestAnswers, appointments, workOrders, ...geri } = d;
      return {
        ...geri,
        workOrders: workOrders.map(({ items, ...ozet }) => ({ ...ozet, totals: approvedTotals(items) })),
        balance: customerBalance(d.ledger),
        avgCollectionDays: averageCollectionDays(d.ledger),
        timeline: zamanCizelgesiKur({
          workOrders: workOrders.map((w) => w.workOrder),
          statusHistory,
          approvals,
          ledger: d.ledger,
          messages,
          ownerships,
          invites,
          requests,
          requestAnswers: requestAnswers.map((c) => ({ requestId: c.requestId, createdAt: c.createdAt, tur: c.tur, ozet: cevapOzeti(c), acceptedAt: c.acceptedAt })),
          appointments,
        }),
      };
    },

    listCustomerSummaries: (q) => rpc.cagir<CustomerSummary[]>('musteri_ozetleri', { p_dukkan: dukkanId, p_sorgu: q }),
  };
}
