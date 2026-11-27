/**
 * İş emri sözleşmesi: numara, kalem toplamı, teslim, kilit.
 * Dexie ve Supabase repo'ları aynı sözleşmeyi koşar: `yeni` her çağrıda boş bir dükkânlık repo verir.
 */
import { beforeEach, describe, expect, it as vit } from 'vitest';
import { RepoError, type Repo } from '../../src/data/types';
import { dayKey } from '../../src/lib/date';

/**
 * `atla`: bu repo için henüz çalışamayan testlerin adları (bağımlı olduğu metot başka görevde yazılıyor).
 * Dexie hepsini koşar; atlama yalnız geçici ve sebebi çağıran yerde yazılıdır.
 */
export function isEmriSozlesmesi(yeni: () => Promise<Repo>, { atla = [] }: { atla?: string[] } = {}): void {
  const it = (ad: string, govde: () => Promise<void>) => (atla.includes(ad) ? vit.skip(ad, govde) : vit(ad, govde));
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

  describe('teslim (deliverWorkOrder)', () => {
    /** Teslimden önce yazılan kayıtları sayar: hiçbir şey yazılmadığını göstermek için */
    async function kayitlar(woId: string, customerId: string) {
      const d = (await repo.getWorkOrderDetail(woId))!;
      return {
        status: d.workOrder.status,
        ledger: d.ledger.length,
        balance: await repo.getCustomerBalance(customerId),
        cash: (await repo.getCashDay(dayKey())).entries.length,
      };
    }

    it('ödemesiz teslim: borç = onaylı toplam, kasa girişi yok', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 1, unitPrice: 100000 });
      await repo.deliverWorkOrder(wo.id);
      const d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.workOrder.status).toBe('teslim');
      expect(d.workOrder.deliveredAt).not.toBeNull();
      expect(d.ledger.map((l) => [l.kind, l.amount])).toEqual([['borc', 120000]]);
      expect(await repo.getCustomerBalance(wo.customerId)).toBe(120000);
      expect((await repo.getCashDay(dayKey())).entries).toHaveLength(0);
    });

    it('ödemeli teslim: borç + ödeme + nakit kasa girişi aynı anda yazılır', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 1, unitPrice: 100000 });
      await repo.deliverWorkOrder(wo.id, { amount: 50000, method: 'nakit' });
      const d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.ledger.map((l) => l.kind).sort()).toEqual(['borc', 'odeme']);
      expect(d.paidForWorkOrder).toBe(50000);
      expect(await repo.getCustomerBalance(wo.customerId)).toBe(120000 - 50000);
      const kasa = (await repo.getCashDay(dayKey())).entries;
      expect(kasa).toHaveLength(1);
      expect(kasa[0].entry).toMatchObject({ direction: 'giris', amount: 50000, method: 'nakit', category: 'tahsilat' });
    });

    it('teslimde ödeme borçtan büyük olabilir (eski borç da ödenir)', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 10000 });
      await repo.deliverWorkOrder(wo.id, { amount: 20000, method: 'kart' });
      expect(await repo.getCustomerBalance(wo.customerId)).toBe(12000 - 20000);
    });

    it('bekleyen teklif varken teslim reddedilir, hiçbir kayıt yazılmaz', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 1, unitPrice: 100000 });
      const ek = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Disk', qty: 1, unitPrice: 50000 });
      await repo.createQuote(wo.id, [ek.id]);
      const once = await kayitlar(wo.id, wo.customerId);
      const hata = repo.deliverWorkOrder(wo.id, { amount: 50000, method: 'nakit' });
      await expect(hata).rejects.toThrow(RepoError);
      await expect(hata).rejects.toThrow('Önce bekleyen teklif için müşterinin cevabını işleyin.');
      expect(await kayitlar(wo.id, wo.customerId)).toEqual(once);
    });

    it('sıfır tutarlı ödemeyle teslim reddedilir, hiçbir kayıt yazılmaz', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Balata', qty: 1, unitPrice: 100000 });
      const once = await kayitlar(wo.id, wo.customerId);
      await expect(repo.deliverWorkOrder(wo.id, { amount: 0, method: 'nakit' })).rejects.toThrow(RepoError);
      await expect(repo.deliverWorkOrder(wo.id, { amount: -100, method: 'nakit' })).rejects.toThrow(RepoError);
      expect(await kayitlar(wo.id, wo.customerId)).toEqual(once);
    });

    it('toplam sıfırsa borç yazılmaz', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.deliverWorkOrder(wo.id);
      const d = (await repo.getWorkOrderDetail(wo.id))!;
      expect(d.workOrder.status).toBe('teslim');
      expect(d.ledger).toHaveLength(0);
    });

    it('teslimden sonra şikâyet değiştirilemez, ikinci teslim reddedilir', async () => {
      const { wo } = await newVehicleWithOrder();
      await repo.deliverWorkOrder(wo.id);
      await expect(repo.updateComplaint(wo.id, 'Yeni')).rejects.toThrow('Teslim edilmiş iş emri değiştirilemez.');
      await expect(repo.deliverWorkOrder(wo.id)).rejects.toThrow('Teslim edilmiş iş emri değiştirilemez.');
    });
  });

  describe('sayaç ve sayfalı liste', () => {
    async function arac(plate: string, name: string, phone: string) {
      return repo.createVehicle({ plate, brand: 'Fiat', model: 'Egea', owner: { create: { name, phone, whatsappConsent: true } } });
    }

    it('açık iş emirlerini durumlara göre sayar, teslim sayılmaz', async () => {
      const a = await arac('34 abc 123', 'Ali Veli', '0532 000 00 01');
      const w1 = await repo.openWorkOrder({ vehicleId: a.id, complaint: 'a' });
      const w2 = await repo.openWorkOrder({ vehicleId: a.id, complaint: 'b' });
      await repo.openWorkOrder({ vehicleId: a.id, complaint: 'c' });
      const w4 = await repo.openWorkOrder({ vehicleId: a.id, complaint: 'd' });
      await repo.setWorkOrderStatus(w1.id, 'serviste');
      await repo.setWorkOrderStatus(w2.id, 'hazir');
      await repo.deliverWorkOrder(w4.id);
      const s = await repo.countOpenWorkOrders();
      expect(s).toEqual({ kabul: 1, serviste: 1, onay_bekliyor: 0, hazir: 1 });
      expect('teslim' in s).toBe(false);
    });

    it('duruma ve aramaya göre süzer', async () => {
      const a = await arac('34 abc 123', 'İSMAİL TEST', '0532 000 00 01');
      const b = await arac('06 xy 99', 'Veli Kaya', '0532 000 00 02');
      const wa = await repo.openWorkOrder({ vehicleId: a.id, complaint: 'a' });
      await repo.openWorkOrder({ vehicleId: b.id, complaint: 'b' });
      await repo.deliverWorkOrder(wa.id);
      const sayfa = { limit: 50, offset: 0 };
      expect((await repo.listWorkOrders({ ...sayfa, status: 'teslim' })).map((r) => r.workOrder.id)).toEqual([wa.id]);
      expect(await repo.listWorkOrders({ ...sayfa, status: 'acik' })).toHaveLength(1);
      expect(await repo.listWorkOrders(sayfa)).toHaveLength(2);
      expect((await repo.listWorkOrders({ ...sayfa, search: '34 abc' })).map((r) => r.vehicle.plate)).toEqual(['34ABC123']);
      expect((await repo.listWorkOrders({ ...sayfa, search: 'ismail' })).map((r) => r.workOrder.id)).toEqual([wa.id]);
      expect((await repo.listWorkOrders({ ...sayfa, search: wa.no })).map((r) => r.workOrder.id)).toEqual([wa.id]);
    });

    it('sayfalar kesişmez, birleşimi tamdır', async () => {
      const a = await arac('34 abc 123', 'Ali Veli', '0532 000 00 01');
      for (const c of ['a', 'b', 'c']) await repo.openWorkOrder({ vehicleId: a.id, complaint: c });
      const s1 = (await repo.listWorkOrders({ limit: 2, offset: 0 })).map((r) => r.workOrder.id);
      const s2 = (await repo.listWorkOrders({ limit: 2, offset: 2 })).map((r) => r.workOrder.id);
      expect(s1).toHaveLength(2);
      expect(s2).toHaveLength(1);
      expect(new Set([...s1, ...s2]).size).toBe(3);
    });
  });
}
