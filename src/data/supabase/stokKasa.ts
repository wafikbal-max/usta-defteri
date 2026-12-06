/**
 * Repo bölümü: stok, parçacılar ve kasa (Dexie'de stockRepo.ts, supplierRepo.ts ve cashRepo.ts).
 * Alış fiyatı, parçacı borcu, kasa hareketi ve gün sonu sunucuda tek işlemde yazılır; beklenen nakit sunucuda hesaplanır.
 * Miktar düzeyi (`level`) ve kasa özeti (`summary`) burada domain kurallarıyla kurulur.
 * Kasa yetkisi olmayan çalışan: stok listesi gelir (alış fiyatı 0), kasa ve parçacı hareketleri `Kasa yetkiniz yok.` der.
 */
import { summarizeEntries } from '../../domain/cash';
import { donemOzeti, type KasaToplami } from '../../domain/kasaDonemi';
import { stockLevel } from '../../domain/stock';
import type { CashEntry, DayClose, StockItem, StockMovement, Supplier, SupplierEntry } from '../../domain/types';
import { CASH_CATEGORY_LABELS } from '../../domain/types';
import { odemeYontemiDogrula, parcaciyiDogrula, stokKartiniDogrula, tutariDogrula } from '../ortak/dogrulama';
import {
  RepoError,
  type CashDayView,
  type CashEntryView,
  type Repo,
  type StockDetail,
  type StockMovementView,
  type StockSummary,
  type SupplierSummary,
} from '../types';
import type { RpcIstemcisi } from './rpc';

export type StokKasaBolumu = Pick<
  Repo,
  | 'listStock'
  | 'getStockDetail'
  | 'saveStockItem'
  | 'addStockPurchase'
  | 'adjustStock'
  | 'listSuppliers'
  | 'getSupplierDetail'
  | 'saveSupplier'
  | 'paySupplier'
  | 'getCashDay'
  | 'kasaDonemi'
  | 'addExpense'
  | 'deleteCashEntry'
  | 'closeDay'
  | 'isDayClosed'
>;

const GUN_ANAHTARI = /^\d{4}-\d{2}-\d{2}$/;

function gunuDogrula(gun: string): void {
  if (!GUN_ANAHTARI.test(gun)) throw new RepoError('Tarih hatalı.');
}

/** `kasa_gunu` çıktısı: özet ve gün anahtarı hariç */
type KasaGunuJson = Omit<CashDayView, 'date' | 'summary'>;

export function stokKasaBolumu(
  rpc: RpcIstemcisi,
  dukkanId: string,
  yaz: <T>(fn: () => Promise<T>) => Promise<T>,
): StokKasaBolumu {
  return {
    async listStock(search = '') {
      const liste = await rpc.cagir<{ item: StockItem; qty: number }[]>('stok_listele', {
        p_dukkan: dukkanId,
        p_arama: search.trim(),
      });
      const sira = { negative: 0, low: 1, ok: 2 };
      return liste
        .map(({ item, qty }): StockSummary => ({ item, qty, level: stockLevel(qty, item) }))
        .sort((a, b) => {
          // pasifler en altta, sonra eksi, azalan, normal; aynı grupta ada göre (Dexie ile aynı)
          if (a.item.active !== b.item.active) return a.item.active ? -1 : 1;
          if (a.level !== b.level) return sira[a.level] - sira[b.level];
          return a.item.name.localeCompare(b.item.name, 'tr');
        });
    },

    async getStockDetail(stockItemId) {
      const d = await rpc.cagir<{ item: StockItem; qty: number; movements: StockMovementView[] } | null>('stok_detay', {
        p_stok: stockItemId,
      });
      if (!d) return null;
      const detay: StockDetail = { ...d, level: stockLevel(d.qty, d.item) };
      return detay;
    },

    async saveStockItem(input, stockItemId) {
      const veri = stokKartiniDogrula(input);
      return yaz(() =>
        rpc.cagir<StockItem>('stok_karti_kaydet', { p_dukkan: dukkanId, p_bilgi: veri, p_id: stockItemId ?? null }),
      );
    },

    async addStockPurchase(input) {
      if (!(input.qty > 0)) throw new RepoError('Adet sıfırdan büyük olmalı.');
      tutariDogrula(input.unitCost, 'Birim maliyet', true);
      return yaz(() => rpc.cagir<StockMovement>('stok_alisi', { p_bilgi: input }));
    },

    async adjustStock(stockItemId, countedQty, note) {
      if (!Number.isFinite(countedQty)) throw new RepoError('Miktar hatalı.');
      return yaz(() => rpc.cagir<void>('stok_sayim', { p_stok: stockItemId, p_sayilan: countedQty, p_not: note }));
    },

    async listSuppliers() {
      const liste = await rpc.cagir<SupplierSummary[]>('parcacilari_listele', { p_dukkan: dukkanId });
      return liste.sort((a, b) => (b.balance ?? 0) - (a.balance ?? 0) || a.supplier.name.localeCompare(b.supplier.name, 'tr'));
    },

    async getSupplierDetail(supplierId) {
      const d = await rpc.cagir<{ supplier: Supplier; balance: number; entries: SupplierEntry[] } | null>('parcaci_detay', {
        p_parcaci: supplierId,
      });
      if (!d) return null;
      return {
        supplier: d.supplier,
        balance: d.balance,
        entries: d.entries.map((entry) => ({
          entry,
          label: entry.note || (entry.kind === 'borc' ? 'Parça alışı' : 'Ödeme'),
        })),
      };
    },

    async saveSupplier(input, supplierId) {
      const veri = parcaciyiDogrula(input);
      return yaz(() =>
        rpc.cagir<Supplier>('parcaci_kaydet', { p_dukkan: dukkanId, p_bilgi: veri, p_id: supplierId ?? null }),
      );
    },

    async paySupplier(input) {
      tutariDogrula(input.amount);
      odemeYontemiDogrula(input.method);
      return yaz(() =>
        rpc.cagir<void>('parcaci_odeme', {
          p_parcaci: input.supplierId,
          p_tutar: input.amount,
          p_yontem: input.method,
          p_tarih: input.date ?? null,
        }),
      );
    },

    async getCashDay(date) {
      gunuDogrula(date);
      const g = await rpc.cagir<KasaGunuJson>('kasa_gunu', { p_dukkan: dukkanId, p_gun: date });
      const entries: CashEntryView[] = g.entries;
      return { ...g, date, summary: summarizeEntries(entries.map((e) => e.entry)) };
    },

    async kasaDonemi(baslangic, bitis) {
      gunuDogrula(bitis);
      if (baslangic !== null) gunuDogrula(baslangic);
      const toplamlar = await rpc.cagir<KasaToplami[]>('kasa_donemi', {
        p_dukkan: dukkanId,
        p_baslangic: baslangic,
        p_bitis: bitis,
      });
      return { baslangic, bitis, ...donemOzeti(toplamlar) };
    },

    async addExpense(input) {
      tutariDogrula(input.amount);
      if (input.category === 'tahsilat') throw new RepoError('Tahsilat, müşteriden ödeme alınarak girilir.');
      odemeYontemiDogrula(input.method);
      return yaz(() =>
        rpc.cagir<CashEntry>('gider_ekle', {
          p_dukkan: dukkanId,
          p_bilgi: {
            amount: input.amount,
            method: input.method,
            category: input.category,
            description: input.description.trim() || CASH_CATEGORY_LABELS[input.category],
            date: input.date,
          },
        }),
      );
    },

    deleteCashEntry: (cashEntryId) => yaz(() => rpc.cagir<void>('kasa_kaydi_sil', { p_kasa: cashEntryId })),

    async closeDay(input) {
      tutariDogrula(input.countedCash, 'Sayılan para', true);
      gunuDogrula(input.date);
      return yaz(() =>
        rpc.cagir<DayClose>('gun_sonu_kapat', {
          p_dukkan: dukkanId,
          p_gun: input.date,
          p_sayilan: input.countedCash,
          p_not: input.note.trim(),
        }),
      );
    },

    async isDayClosed(date) {
      gunuDogrula(date);
      return rpc.cagir<boolean>('gun_kapali_mi', { p_dukkan: dukkanId, p_gun: date });
    },
  };
}
