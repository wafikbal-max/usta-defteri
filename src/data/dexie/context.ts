/**
 * Dexie repo parçalarının ortak kullandığı bağlam: veritabanı, değişiklik
 * bildirimi ve küçük yardımcılar. Her alan (iş emri, stok, kasa…) kendi
 * dosyasında bu bağlamı alıp Repo'nun bir kısmını uygular.
 */
import type { ID, Shop, WorkOrder, WorkOrderStatus } from '../../domain/types';
import { newId, nowISO } from '../../lib/id';
import { DEFAULT_TEMPLATES } from '../defaultTemplates';
import { RepoError } from '../types';
import { UstaDB } from './db';

export function createContext(dbName: string) {
  const db = new UstaDB(dbName);

  // ---------- Değişiklik bildirimi ----------
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  /** Yazma işlemini sarar: bitince ekranlara "veri değişti" der */
  async function write<T>(fn: () => Promise<T>): Promise<T> {
    const result = await fn();
    notify();
    return result;
  }

  /**
   * Bütün tabloları kapsayan yazma transaction'ı.
   * Birbirine bağlı kayıtlar (kalem + stok hareketi + parçacı borcu,
   * ödeme + kasa girişi…) bunun içinde yazılır: ya hepsi ya hiçbiri.
   * Tek kullanıcılı yerel veritabanında tüm tabloları kilitlemenin
   * performans maliyeti yok, hata riskini ise sıfırlıyor.
   */
  function rw<T>(fn: () => Promise<T>): Promise<T> {
    return db.transaction('rw', db.allTables, fn);
  }

  /**
   * Dükkan kaydı yoksa boş bir dükkan ve varsayılan şablonlar oluşturur.
   * İlk açılışta birkaç ekran aynı anda çağırabildiği için devam eden
   * çağrı paylaşılır ve "var mı?" kontrolü yazmayla aynı transaction'da yapılır.
   */
  let ensuring: Promise<Shop> | null = null;
  function ensureShop(): Promise<Shop> {
    ensuring ??= createShopIfMissing().finally(() => {
      ensuring = null;
    });
    return ensuring;
  }

  function createShopIfMissing(): Promise<Shop> {
    return db.transaction('rw', db.shops, db.messageTemplates, async () => {
      const existing = await db.shops.toCollection().first();
      if (existing) return existing;
      const at = nowISO();
      const shop: Shop = {
        id: newId(),
        name: 'Dükkanım',
        address: '',
        phone: '',
        taxOffice: '',
        taxNo: '',
        nextWorkOrderNo: 1,
        workOrderYear: new Date().getFullYear(),
        createdAt: at,
        updatedAt: at,
      };
      await db.shops.add(shop);
      await db.messageTemplates.bulkAdd(
        DEFAULT_TEMPLATES.map((t) => ({ id: newId(), shopId: shop.id, ...t, createdAt: at, updatedAt: at })),
      );
      return shop;
    });
  }

  /** Yeni kaydın ortak alanları */
  const base = (shopId: ID, at = nowISO()) => ({ id: newId(), shopId, createdAt: at, updatedAt: at });

  async function mustGet<T>(p: Promise<T | undefined>, what: string): Promise<T> {
    const v = await p;
    if (!v) throw new RepoError(`${what} bulunamadı.`);
    return v;
  }

  async function assertEditable(workOrderId: ID): Promise<WorkOrder> {
    const wo = await mustGet(db.workOrders.get(workOrderId), 'İş emri');
    if (wo.status === 'teslim') throw new RepoError('Teslim edilmiş iş emri değiştirilemez.');
    return wo;
  }

  /** Durum değişikliğini geçmişe yazar (müşteri takip çizelgesi için). Transaction içinde çağrılır. */
  async function logStatus(wo: Pick<WorkOrder, 'id' | 'shopId'>, status: WorkOrderStatus, at = nowISO()) {
    await db.statusLogs.add({ ...base(wo.shopId, at), workOrderId: wo.id, status, changedAt: at });
  }

  return { db, listeners, notify, write, rw, ensureShop, base, mustGet, assertEditable, logStatus };
}

export type Ctx = ReturnType<typeof createContext>;

/** Tutar doğrulaması: kuruş, tam sayı, sıfırdan büyük (allowZero ile sıfır da olur) */
export function assertAmount(amount: number, what = 'Tutar', allowZero = false) {
  if (!Number.isInteger(amount) || amount < 0 || (!allowZero && amount === 0)) {
    throw new RepoError(`${what} ${allowZero ? 'hatalı' : 'sıfırdan büyük olmalı'}.`);
  }
}
