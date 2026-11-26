/**
 * İş emri sözleşmesi: numara, kalem toplamı, teslim, kilit.
 * Dexie ve Supabase repo'ları aynı sözleşmeyi koşar: `yeni` her çağrıda boş bir dükkânlık repo verir.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Repo } from '../../src/data/types';

export function isEmriSozlesmesi(yeni: () => Promise<Repo>): void {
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

  describe('iş emri', () => {
    it('sıralı iş emri numarası verir', async () => {
      const { vehicle, wo } = await newVehicleWithOrder();
      const wo2 = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Yağ' });
      const year = new Date().getFullYear();
      expect(wo.no).toBe(`${year}-0001`);
      expect(wo2.no).toBe(`${year}-0002`);
    });
  
    it('kalem ekleyince toplam, KDV ve genel toplam hesaplanır', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 2, unitPrice: 50000 });
      await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 100000 });
      const d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.totals).toEqual({ net: 200000, vat: 40000, gross: 240000 });
    });
  
    it('teslim edilince onaylı kalemler toplamı kadar borç oluşur', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 1, unitPrice: 375000 });
      const customerId = wo.customerId;
      expect(await repo.getCustomerBalance(customerId)).toBe(0);
  
      await repo.setWorkOrderStatus(wo.id, 'hazir');
      expect(await repo.getCustomerBalance(customerId)).toBe(0); // hazır olmak borç yazmaz
  
      await repo.setWorkOrderStatus(wo.id, 'teslim');
      expect(await repo.getCustomerBalance(customerId)).toBe(450000); // 3.750 + %20 KDV
      const d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.workOrder.deliveredAt).not.toBeNull();
      expect(d.ledger.filter((l) => l.kind === 'borc')).toHaveLength(1);
    });
  
    it('teslimden sonra iş emri kilitlenir, ikinci borç oluşmaz', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Filtre', qty: 1, unitPrice: 10000 });
      await repo.setWorkOrderStatus(wo.id, 'teslim');
      await expect(repo.setWorkOrderStatus(wo.id, 'hazir')).rejects.toThrow('Teslim');
      await expect(
        repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'X', qty: 1, unitPrice: 1 }),
      ).rejects.toThrow('Teslim');
      expect(await repo.getCustomerBalance(wo.customerId)).toBe(12000);
    });
  
    it('ödeme alınca bakiye düşer', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 1, unitPrice: 100000 });
      await repo.setWorkOrderStatus(wo.id, 'teslim');
      await repo.addPayment({ customerId: wo.customerId, workOrderId: wo.id, amount: 50000, method: 'nakit' });
      expect(await repo.getCustomerBalance(wo.customerId)).toBe(70000);
      const d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.paidForWorkOrder).toBe(50000);
    });
  });
}
