/**
 * Repo'nun Supabase (RPC) uygulaması. Bölümler ayrı dosyalarda; burada birleştirilir.
 * Henüz yazılmamış bölümler `Henüz hazır değil.` hatası verir ve sonraki görevlerde dolar.
 */
import { RepoError, type Repo } from '../types';
import { aracMusteriBolumu, type AracMusteriBolumu } from './aracMusteri';
import type { Canlilik } from './canlilik';
import type { RpcIstemcisi } from './rpc';

const hazirDegil = async (): Promise<never> => {
  throw new RepoError('Henüz hazır değil.');
};

type Bekleyen = Omit<Repo, keyof AracMusteriBolumu | 'subscribe'>;

const bekleyen: Bekleyen = {
  openWorkOrder: hazirDegil,
  listOpenWorkOrders: hazirDegil,
  getWorkOrderDetail: hazirDegil,
  setWorkOrderStatus: hazirDegil,
  updateComplaint: hazirDegil,
  addItem: hazirDegil,
  updateItem: hazirDegil,
  deleteItem: hazirDegil,
  createQuote: hazirDegil,
  decideQuote: hazirDegil,
  getReceipt: hazirDegil,
  getOrCreateTrackingLink: hazirDegil,
  revokeTrackingLink: hazirDegil,
  getPublicWorkOrderView: hazirDegil,
  decideQuoteViaLink: hazirDegil,
  addPayment: hazirDegil,
  deletePayment: hazirDegil,
  getCustomerBalance: hazirDegil,
  getAverageCollectionDays: hazirDegil,
  listDebtors: hazirDegil,
  listTemplates: hazirDegil,
  getTemplate: hazirDegil,
  updateTemplate: hazirDegil,
  logMessage: hazirDegil,
  listStock: hazirDegil,
  getStockDetail: hazirDegil,
  saveStockItem: hazirDegil,
  addStockPurchase: hazirDegil,
  adjustStock: hazirDegil,
  listSuppliers: hazirDegil,
  getSupplierDetail: hazirDegil,
  saveSupplier: hazirDegil,
  paySupplier: hazirDegil,
  getCashDay: hazirDegil,
  addExpense: hazirDegil,
  deleteCashEntry: hazirDegil,
  closeDay: hazirDegil,
  isDayClosed: hazirDegil,
  loadSeed: hazirDegil,
  resetAll: hazirDegil,
};

export function createSupabaseRepo(rpc: RpcIstemcisi, dukkanId: string, canlilik?: Canlilik): Repo {
  const dinleyiciler = new Set<() => void>();
  const bildir = () => dinleyiciler.forEach((l) => l());

  /** Yazma RPC'sini sarar: başarılı olunca ekranlara "veri değişti" der (Dexie `write` ile aynı) */
  async function yaz<T>(fn: () => Promise<T>): Promise<T> {
    const sonuc = await fn();
    bildir();
    return sonuc;
  }

  // Canlılık sonraki görevde (Task 7) bağlanır: `canlilik.baslat(bildir)`.
  void canlilik;

  return {
    subscribe(listener) {
      dinleyiciler.add(listener);
      return () => dinleyiciler.delete(listener);
    },
    ...aracMusteriBolumu(rpc, dukkanId, yaz),
    ...bekleyen,
  };
}
