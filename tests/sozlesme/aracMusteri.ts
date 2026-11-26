/**
 * Araç, müşteri ve sahip değişimi sözleşmesi.
 * Dexie ve Supabase repo'ları aynı sözleşmeyi koşar: `yeni` her çağrıda boş bir dükkânlık repo verir.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Repo } from '../../src/data/types';

/**
 * `atla`: bu repo için henüz çalışamayan testlerin adları (bağımlı olduğu metot başka görevde yazılıyor).
 * Dexie hepsini koşar; atlama yalnız geçici ve sebebi çağıran yerde yazılıdır.
 */
export function aracMusteriSozlesmesi(yeni: () => Promise<Repo>, { atla = [] }: { atla?: string[] } = {}): void {
  const test = (ad: string, govde: () => Promise<void>) => (atla.includes(ad) ? it.skip(ad, govde) : it(ad, govde));
  let repo: Repo;
  beforeEach(async () => {
    repo = await yeni();
  });

  function newVehicle() {
    return repo.createVehicle({
      plate: '34 abc 123',
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Ali Veli', phone: '0532 000 00 01', whatsappConsent: true } },
    });
  }

  async function newVehicleWithOrder() {
    const vehicle = await newVehicle();
    const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Fren sesi' });
    return { vehicle, wo };
  }

  describe('araç ve müşteri', () => {
    test('plakayı ve telefonu normalize ederek kaydeder', async () => {
      const vehicle = await newVehicle();
      expect(vehicle.plate).toBe('34ABC123');
      const customers = await repo.listCustomers();
      expect(customers[0].phone).toBe('905320000001');
      expect(await repo.findVehicleByPlate('34abc 123')).not.toBeNull();
    });
  
    test('aynı plaka iki kez eklenemez', async () => {
      await newVehicle();
      await expect(
        repo.createVehicle({
          plate: '34ABC123',
          brand: 'X',
          model: 'Y',
          owner: { create: { name: 'B', phone: '05320000002', whatsappConsent: false } },
        }),
      ).rejects.toThrow('zaten kayıtlı');
    });
  
    test('hatalı plaka ve telefonu reddeder', async () => {
      await expect(
        repo.createVehicle({ plate: 'abc', brand: 'X', model: 'Y', owner: { create: { name: 'B', phone: '05320000002', whatsappConsent: false } } }),
      ).rejects.toThrow('Plaka');
      await expect(
        repo.createVehicle({ plate: '06 A 1234', brand: 'X', model: 'Y', owner: { create: { name: 'B', phone: '123', whatsappConsent: false } } }),
      ).rejects.toThrow('Telefon');
    });
  
    test('plakaya ve müşteri adına göre arar', async () => {
      await newVehicle();
      expect(await repo.listVehicles('34 ab')).toHaveLength(1);
      expect(await repo.listVehicles('ali')).toHaveLength(1);
      expect(await repo.listVehicles('VELİ')).toHaveLength(1);
      expect(await repo.listVehicles('06')).toHaveLength(0);
    });
  });

  describe('sahip değişimi', () => {
    test('eski sahibin borcu yeni sahibe geçmez, yeni iş yeni sahibe yazılır', async () => {
      const { vehicle, wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'P', qty: 1, unitPrice: 100000 });
      await repo.setWorkOrderStatus(wo.id, 'teslim');
      const oldOwner = wo.customerId;
  
      await repo.changeOwner(vehicle.id, { create: { name: 'Yeni Sahip', phone: '05320000009', whatsappConsent: true } });
      const detail = (await repo.getVehicleDetail(vehicle.id))!;
      const newOwner = detail.owner!.id;
      expect(newOwner).not.toBe(oldOwner);
      expect(detail.ownerHistory).toHaveLength(2);
      expect(detail.ownerHistory[0].to).not.toBeNull();
      expect(detail.ownerHistory[1].to).toBeNull();
  
      expect(await repo.getCustomerBalance(oldOwner)).toBe(120000);
      expect(await repo.getCustomerBalance(newOwner)).toBe(0);
  
      const wo2 = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Yağ' });
      expect(wo2.customerId).toBe(newOwner);
    });
  });
}
