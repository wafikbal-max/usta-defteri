/**
 * Teklif ve onay sözleşmesi.
 * Dexie ve Supabase repo'ları aynı sözleşmeyi koşar: `yeni` her çağrıda boş bir dükkânlık repo verir.
 */
import { beforeEach, describe, expect, it as vit } from 'vitest';
import { RepoError, type Repo } from '../../src/data/types';
import { dayKey } from '../../src/lib/date';

/**
 * `atla`: bu repo için henüz çalışamayan testlerin adları (bağımlı olduğu metot başka görevde yazılıyor
 * ya da test bu repo'da anlamlı değil). Dexie hepsini koşar; sebebi çağıran yerde yazılıdır.
 */
export function kalemTeklifSozlesmesi(yeni: () => Promise<Repo>, { atla = [] }: { atla?: string[] } = {}): void {
  const it = (ad: string, govde: () => Promise<void> | void) => (atla.includes(ad) ? vit.skip(ad, govde) : vit(ad, govde));
  let repo: Repo;
  beforeEach(async () => {
    repo = await yeni();
  });

  async function newVehicleWithOrder() {
    const vehicle = await repo.createVehicle({
      plate: '34 abc 123',
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Ali Veli', phone: '0532 000 00 01', whatsappConsent: true } },
    });
    const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Fren sesi' });
    return { vehicle, wo };
  }

  describe('teklif ve onay', () => {
    it('teklifteki kalemler onaylanana kadar toplama girmez, onaylanınca girer', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'Tespit', qty: 1, unitPrice: 50000 });
      const a = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Debriyaj seti', qty: 1, unitPrice: 650000 });
      const quote = await repo.createQuote(wo.id, [a.id]);
  
      let d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.workOrder.status).toBe('onay_bekliyor');
      expect(d.totals.net).toBe(50000);
      expect(d.pendingTotals.net).toBe(650000);
      expect(d.pendingQuote?.id).toBe(quote.id);
  
      await repo.decideQuote(quote.id, 'onaylandi', 'usta');
      d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.workOrder.status).toBe('serviste');
      expect(d.totals.net).toBe(700000);
      expect(d.quotes[0].status).toBe('onaylandi');
      expect(d.quotes[0].decidedAt).not.toBeNull();
      expect(d.quotes[0].decidedVia).toBe('usta');
    });
  
    it('reddedilen kalemler kayıtta kalır ama borca girmez', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'Tespit', qty: 1, unitPrice: 50000 });
      const a = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Pahalı parça', qty: 1, unitPrice: 900000 });
      const q = await repo.createQuote(wo.id, [a.id]);
      await repo.decideQuote(q.id, 'reddedildi', 'usta');
      await repo.setWorkOrderStatus(wo.id, 'teslim');
      const d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.items).toHaveLength(2);
      expect(await repo.getCustomerBalance(wo.customerId)).toBe(60000);
    });
  
    it('bekleyen teklif varken teslim edilemez ve ikinci teklif açılamaz', async () => {
      const { wo } = await newVehicleWithOrder();
      const a = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'P', qty: 1, unitPrice: 100 });
      await repo.createQuote(wo.id, [a.id]);
      await expect(repo.setWorkOrderStatus(wo.id, 'teslim')).rejects.toThrow('teklif');
      await expect(repo.createQuote(wo.id, [a.id])).rejects.toThrow('zaten');
    });
  });

  describe('alış fiyatı sonradan girilen parça (Plan 3)', () => {
    async function maliyetsiz() {
      const { wo } = await newVehicleWithOrder();
      const item = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Ayna', qty: 2, unitPrice: 50000, source: 'disaridan' });
      return { wo, item };
    }

    it('maliyetsiz dışarıdan parça listelenir; girilince kasa çıkışı yazılır ve listeden düşer', async () => {
      const { wo, item } = await maliyetsiz();
      const liste = await repo.listItemsMissingCost();
      expect(liste.map((r) => [r.item.id, r.workOrderId, r.workOrderNo, r.plate])).toEqual([[item.id, wo.id, wo.no, '34ABC123']]);
      await repo.completeItemCost(item.id, { purchasePrice: 30000, purchasePayment: { mode: 'kasa', method: 'nakit' } });
      expect(await repo.listItemsMissingCost()).toEqual([]);
      const gun = await repo.getCashDay(dayKey());
      expect(gun.entries.filter((e) => e.entry.direction === 'cikis').map((e) => e.entry.amount)).toEqual([60000]);
      const d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.items.find((i) => i.id === item.id)?.purchasePrice).toBe(30000);
    });

    it('ikinci kez girilemez', async () => {
      const { item } = await maliyetsiz();
      await repo.completeItemCost(item.id, { purchasePrice: 30000, purchasePayment: { mode: 'kasa', method: 'nakit' } });
      await expect(repo.completeItemCost(item.id, { purchasePrice: 1, purchasePayment: { mode: 'kasa', method: 'nakit' } })).rejects.toThrow(
        'Bu parçanın alış fiyatı zaten girilmiş.',
      );
    });

    it('borçta parçacı zorunlu; stoktan kalemde girilemez', async () => {
      const { wo, item } = await maliyetsiz();
      await expect(repo.completeItemCost(item.id, { purchasePrice: 30000, purchasePayment: { mode: 'borc' } })).rejects.toThrow(
        'Borçlanmak için parçacı seçin.',
      );
      const stok = await repo.saveStockItem({ name: 'Filtre', brand: 'X', unit: 'adet', purchasePrice: 100, salePrice: 200, minQty: 0 });
      const k = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Filtre', qty: 1, unitPrice: 200, source: 'stok', stockItemId: stok.id });
      await expect(repo.completeItemCost(k.id, { purchasePrice: 1, purchasePayment: { mode: 'kasa', method: 'nakit' } })).rejects.toThrow(RepoError);
    });
  });
}
