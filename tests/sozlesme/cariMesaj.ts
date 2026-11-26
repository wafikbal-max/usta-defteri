/**
 * Cari (müşteri/parçacı ödemeleri) ve kasa girişi sözleşmesi.
 * Dexie ve Supabase repo'ları aynı sözleşmeyi koşar: `yeni` her çağrıda boş bir dükkânlık repo verir.
 */
import { beforeEach, describe, expect, it as vit } from 'vitest';
import { DEFAULT_TEMPLATES } from '../../src/data/defaultTemplates';
import type { Repo } from '../../src/data/types';
import { dayKey } from '../../src/lib/date';

/**
 * `atla`: bu repo için henüz çalışamayan testlerin adları (bağımlı olduğu metot başka görevde yazılıyor).
 * Dexie hepsini koşar; atlama yalnız geçici ve sebebi çağıran yerde yazılıdır.
 */
export function cariMesajSozlesmesi(yeni: () => Promise<Repo>, { atla = [] }: { atla?: string[] } = {}): void {
  const it = (ad: string, govde: () => Promise<void>) => (atla.includes(ad) ? vit.skip(ad, govde) : vit(ad, govde));
  let repo: Repo;
  beforeEach(async () => {
    repo = await yeni();
  });

  async function setup() {
    const vehicle = await repo.createVehicle({
      plate: '06 ABC 42',
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Ali Veli', phone: '05320000001', whatsappConsent: true } },
    });
    const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Bakım' });
    const filter = await repo.saveStockItem({
      name: 'Yağ filtresi',
      brand: 'Mann',
      unit: 'adet',
      purchasePrice: 18000,
      salePrice: 35000,
      minQty: 2,
    });
    const supplier = await repo.saveSupplier({ name: 'Başkent Oto', phone: '0532 000 00 11', note: '' });
    await repo.addStockPurchase({ stockItemId: filter.id, qty: 5, unitCost: 18000, supplierId: supplier.id, payment: { mode: 'borc' } });
    return { vehicle, wo, filter, supplier };
  }

  const supplierBalance = async (id: string) => (await repo.getSupplierDetail(id))!.balance;
  const today = () => dayKey();

  describe('ödeme ve kasa', () => {
    it('müşteri ödemesi kasaya aynı tutar ve yöntemle girer; ödeme silinince kasa girişi de silinir', async () => {
      const { wo } = await setup();
      const p = await repo.addPayment({ customerId: wo.customerId, workOrderId: wo.id, amount: 150000, method: 'kart' });
      let day = await repo.getCashDay(today());
      expect(day.entries).toHaveLength(1);
      expect(day.entries[0].entry).toMatchObject({ direction: 'giris', amount: 150000, method: 'kart', category: 'tahsilat', ledgerEntryId: p.id });
      expect(day.summary.byMethod.kart.income).toBe(150000);

      await expect(repo.deleteCashEntry(day.entries[0].entry.id)).rejects.toThrow('ödemesine bağlı');

      await repo.deletePayment(p.id);
      day = await repo.getCashDay(today());
      expect(day.entries).toHaveLength(0);
      expect(await repo.getCustomerBalance(wo.customerId)).toBe(0);
    });

    it('borç kaydı ödeme gibi silinemez', async () => {
      const { wo } = await setup();
      await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 1000 });
      await repo.setWorkOrderStatus(wo.id, 'teslim');
      const debt = (await repo.getWorkOrderDetail(wo.id))!.ledger[0];
      await expect(repo.deletePayment(debt.id)).rejects.toThrow('Sadece ödemeler');
    });

    it('parçacıya ödeme: parçacı borcu düşer, kasadan çıkar', async () => {
      const { supplier } = await setup();
      await repo.paySupplier({ supplierId: supplier.id, amount: 40000, method: 'havale' });
      expect(await supplierBalance(supplier.id)).toBe(50000);
      const day = await repo.getCashDay(today());
      expect(day.entries[0].entry).toMatchObject({ direction: 'cikis', category: 'parcaci_odeme', amount: 40000, method: 'havale' });
      expect(day.supplierDebt).toBe(50000);
    });

    it('elle girilen gider silinebilir', async () => {
      const e = await repo.addExpense({ amount: 12000, method: 'nakit', category: 'yemek_cay', description: '' });
      expect(e.description).toBe('Yemek / çay');
      await repo.deleteCashEntry(e.id);
      expect((await repo.getCashDay(today())).entries).toHaveLength(0);
    });
  });

  // ---------- Parça/kasa gerektirmeyen cari testleri ----------
  async function musteriIsEmri(plate: string, phone: string, tutar: number) {
    const vehicle = await repo.createVehicle({
      plate,
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: `Müşteri ${plate}`, phone, whatsappConsent: true } },
    });
    const wo = await repo.openWorkOrder({ vehicleId: vehicle.id, complaint: 'Bakım' });
    await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: tutar });
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    return { vehicle, wo, customerId: wo.customerId };
  }

  describe('cari', () => {
    it('ödeme bakiyeyi düşürür, silinince bakiye geri gelir; ödeme yöntemi ve tutarı kayda geçer', async () => {
      const { wo, customerId } = await musteriIsEmri('34 CR 100', '0532 000 10 01', 100000);
      expect(await repo.getCustomerBalance(customerId)).toBe(120000);
      const p = await repo.addPayment({ customerId, workOrderId: wo.id, amount: 70000, method: 'kart' });
      expect(p).toMatchObject({ customerId, workOrderId: wo.id, kind: 'odeme', amount: 70000, method: 'kart' });
      expect(await repo.getCustomerBalance(customerId)).toBe(50000);
      await repo.deletePayment(p.id);
      expect(await repo.getCustomerBalance(customerId)).toBe(120000);
    });

    it('ödeme girdisi doğrulanır: tutar, yöntem, müşteri', async () => {
      const { customerId } = await musteriIsEmri('34 CR 101', '0532 000 10 02', 1000);
      await expect(repo.addPayment({ customerId, amount: 0, method: 'nakit' })).rejects.toThrow('Tutar sıfırdan büyük');
      await expect(repo.addPayment({ customerId, amount: 10.5, method: 'nakit' })).rejects.toThrow('Tutar sıfırdan büyük');
      await expect(repo.addPayment({ customerId, amount: 100, method: 'cek' as never })).rejects.toThrow('Ödeme yöntemi hatalı.');
      await expect(
        repo.addPayment({ customerId: '00000000-0000-4000-8000-000000000000', amount: 100, method: 'nakit' }),
      ).rejects.toThrow('Müşteri bulunamadı.');
      expect(await repo.getCustomerBalance(customerId)).toBe(1200);
    });

    it('olmayan ödeme silinemez', async () => {
      await expect(repo.deletePayment('00000000-0000-4000-8000-000000000000')).rejects.toThrow('Ödeme bulunamadı.');
    });

    it('veresiye listesi: yalnız borçlular, bakiyeye göre azalan; araçlar ve ortalama tahsil süresi', async () => {
      const gunSonra = (n: number) => new Date(Date.now() + n * 86400000).toISOString();
      // B: ilk borcu 5 gün sonra tam ödendi, ikinci borç açık → bakiye 60.000, ortalama 5 gün
      const b = await musteriIsEmri('34 CR 200', '0532 000 20 01', 100000);
      await repo.addPayment({ customerId: b.customerId, amount: 120000, method: 'nakit', date: gunSonra(5) });
      const ikinci = await repo.openWorkOrder({ vehicleId: b.vehicle.id, complaint: 'Yağ' });
      await repo.addItem({ workOrderId: ikinci.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 50000 });
      await repo.setWorkOrderStatus(ikinci.id, 'teslim');
      // C: kısmen ödedi → bakiye 100.000, kapanmış borç yok
      const c = await musteriIsEmri('34 CR 201', '0532 000 20 02', 100000);
      await repo.addPayment({ customerId: c.customerId, amount: 20000, method: 'nakit' });
      // D: tam ödedi → listede yok
      const d = await musteriIsEmri('34 CR 202', '0532 000 20 03', 100000);
      await repo.addPayment({ customerId: d.customerId, amount: 120000, method: 'havale' });

      const liste = await repo.listDebtors();
      expect(liste.map((x) => x.customer.id)).toEqual([c.customerId, b.customerId]);
      expect(liste.map((x) => x.balance)).toEqual([100000, 60000]);
      expect(liste[0].avgCollectionDays).toBeNull();
      expect(liste[1].avgCollectionDays).toBe(5);
      expect(liste[0].vehicles.map((v) => v.id)).toEqual([c.vehicle.id]);
      expect(await repo.getAverageCollectionDays(b.customerId)).toBe(5);
      expect(await repo.getAverageCollectionDays(d.customerId)).toBe(0);
    });
  });

  describe('mesaj şablonları', () => {
    it('yeni dükkânda 6 varsayılan şablon, metinleriyle ve sırasıyla gelir', async () => {
      const liste = await repo.listTemplates();
      expect(liste.map((t) => [t.key, t.title, t.body])).toEqual(DEFAULT_TEMPLATES.map((t) => [t.key, t.title, t.body]));
      expect((await repo.getTemplate('borc_hatirlatma'))?.title).toBe('Borç hatırlatma');
    });

    it('şablon başlığı ve metni güncellenir; boş metin ve olmayan şablon reddedilir', async () => {
      await repo.listTemplates(); // ilk açılışta şablonlar oluşur (Dexie)
      await repo.updateTemplate('parca_geldi', { body: 'Parçanız geldi {musteri}' });
      expect(await repo.getTemplate('parca_geldi')).toMatchObject({ title: 'Parça geldi', body: 'Parçanız geldi {musteri}' });
      await repo.updateTemplate('parca_geldi', { title: 'Yeni başlık' });
      expect(await repo.getTemplate('parca_geldi')).toMatchObject({ title: 'Yeni başlık', body: 'Parçanız geldi {musteri}' });
      await expect(repo.updateTemplate('parca_geldi', { body: '   ' })).rejects.toThrow('Mesaj metni boş olamaz.');
      await expect(repo.updateTemplate('yok' as never, { body: 'x' })).rejects.toThrow('Şablon bulunamadı.');
      expect(await repo.getTemplate('yok' as never)).toBeNull();
    });

    it('gönderilen mesaj kayda geçer', async () => {
      const { wo, customerId } = await musteriIsEmri('34 CR 300', '0532 000 30 01', 1000);
      const log = await repo.logMessage({ customerId, workOrderId: wo.id, templateKey: 'arac_hazir', text: 'Merhaba' });
      expect(log).toMatchObject({ customerId, workOrderId: wo.id, templateKey: 'arac_hazir', text: 'Merhaba' });
      expect(log.id).toBeTruthy();
      const logsiz = await repo.logMessage({ customerId, templateKey: 'borc_hatirlatma', text: 'Hatırlatma' });
      expect(logsiz.workOrderId).toBeUndefined();
    });
  });
}
