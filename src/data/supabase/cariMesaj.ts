/**
 * Repo bölümü: müşteri carisi (ödeme, bakiye, veresiye) ve mesaj şablonları
 * (Dexie'de ledgerRepo.ts ve dexieRepo.ts'in mesaj kısmı).
 * Bakiye ve ortalama tahsil süresi sunucudan gelen cari kayıtlarından domain kurallarıyla hesaplanır.
 */
import { averageCollectionDays, customerBalance } from '../../domain/ledger';
import type { Customer, LedgerEntry, MessageLog, MessageTemplate, Vehicle } from '../../domain/types';
import { odemeYontemiDogrula, tutariDogrula } from '../ortak/dogrulama';
import type { Debtor, Repo } from '../types';
import type { RpcIstemcisi } from './rpc';

export type CariMesajBolumu = Pick<
  Repo,
  | 'addPayment'
  | 'deletePayment'
  | 'getCustomerBalance'
  | 'getAverageCollectionDays'
  | 'listDebtors'
  | 'listTemplates'
  | 'getTemplate'
  | 'updateTemplate'
  | 'logMessage'
>;

/** `borclular` öğesi: bakiye sunucuda hesaplanır, ortalama tahsil süresi burada */
type BorcluJson = { customer: Customer; balance: number; vehicles: Vehicle[]; ledger: LedgerEntry[] };

export function cariMesajBolumu(
  rpc: RpcIstemcisi,
  dukkanId: string,
  yaz: <T>(fn: () => Promise<T>) => Promise<T>,
): CariMesajBolumu {
  const cariKayitlari = (musteriId: string) => rpc.cagir<LedgerEntry[]>('musteri_cari', { p_musteri: musteriId });
  const sablonlar = () => rpc.cagir<MessageTemplate[]>('sablonlari_listele', { p_dukkan: dukkanId });

  return {
    async addPayment(input) {
      // Dexie ile aynı metinler; sunucu da ayrıca denetler
      tutariDogrula(input.amount);
      odemeYontemiDogrula(input.method);
      return yaz(() =>
        rpc.cagir<LedgerEntry>('odeme_ekle', {
          p_musteri: input.customerId,
          p_tutar: input.amount,
          p_yontem: input.method,
          p_is_emri: input.workOrderId ?? null,
          p_tarih: input.date ?? null,
        }),
      );
    },

    deletePayment: (ledgerEntryId) => yaz(() => rpc.cagir<void>('odeme_sil', { p_cari: ledgerEntryId })),

    async getCustomerBalance(customerId) {
      return customerBalance(await cariKayitlari(customerId));
    },

    async getAverageCollectionDays(customerId) {
      return averageCollectionDays(await cariKayitlari(customerId));
    },

    async listDebtors() {
      const liste = await rpc.cagir<BorcluJson[]>('borclular', { p_dukkan: dukkanId });
      const borclular: Debtor[] = liste.map(({ customer, balance, vehicles, ledger }) => ({
        customer,
        balance,
        avgCollectionDays: averageCollectionDays(ledger),
        vehicles,
      }));
      return borclular.sort((a, b) => b.balance - a.balance);
    },

    listTemplates: sablonlar,

    async getTemplate(key) {
      return (await sablonlar()).find((t) => t.key === key) ?? null;
    },

    updateTemplate: (key, patch) =>
      yaz(() => rpc.cagir<void>('sablon_guncelle', { p_dukkan: dukkanId, p_anahtar: key, p_bilgi: patch })),

    logMessage: (input) => yaz(() => rpc.cagir<MessageLog>('mesaj_kaydet', { p_bilgi: input })),
  };
}
