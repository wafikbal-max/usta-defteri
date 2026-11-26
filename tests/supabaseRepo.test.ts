/**
 * Supabase repo testleri (PGlite üzerinde). Sözleşmeler sonraki görevlerde buraya eklenir.
 */
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSupabaseRepo } from '../src/data/supabase/supabaseRepo';
import { RepoError } from '../src/data/types';
import { approvedTotals } from '../src/domain/money';
import { ortamKur, pgliteRpc, yeniDukkanRepo, type Ortam } from './destek/pgliteRepo';
import { aracMusteriSozlesmesi } from './sozlesme/aracMusteri';
import { isEmriSozlesmesi } from './sozlesme/isEmri';

let ortam: Ortam;
beforeAll(async () => {
  ortam = await ortamKur();
}, 60_000);

describe('test ortamı', () => {
  it('yeni dükkân sahibi kendi dükkânının üyesi, başka dükkânın değil', async () => {
    const a = await yeniDukkanRepo(ortam);
    const b = await yeniDukkanRepo(ortam);
    expect(await a.rpc.cagir<boolean>('dukkan_uyesi_mi', { p_dukkan: a.dukkanId })).toBe(true);
    expect(await a.rpc.cagir<boolean>('dukkan_uyesi_mi', { p_dukkan: b.dukkanId })).toBe(false);
  });

  it('çalışan seçenekleri üyeliğe yazılır', async () => {
    const c = await yeniDukkanRepo(ortam, { rol: 'calisan', kasaGorur: false });
    const [u] = await ortam.q(`select rol, kasa_gorur from dukkan_uyeleri where kullanici_id = $1`, [c.kullaniciId]);
    expect(u).toEqual({ rol: 'calisan', kasa_gorur: false });
  });
});

describe('Supabase repo: araç ve müşteri', () => {
  aracMusteriSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo, {
    // addItem Task 4'te, getCustomerBalance Task 5'te yazılır; o zaman bu satır silinir
    atla: ['eski sahibin borcu yeni sahibe geçmez, yeni iş yeni sahibe yazılır'],
  });
});

describe('Supabase repo: iş emri', () => {
  isEmriSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo, {
    atla: [
      // addItem: Task 4
      'kalem ekleyince toplam, KDV ve genel toplam hesaplanır',
      // addItem: Task 4, getCustomerBalance: Task 5
      'teslim edilince onaylı kalemler toplamı kadar borç oluşur',
      'teslimden sonra iş emri kilitlenir, ikinci borç oluşmaz',
      'teslimde ödeme borçtan büyük olabilir (eski borç da ödenir)',
      // addItem: Task 4, addPayment/getCustomerBalance: Task 5
      'ödeme alınca bakiye düşer',
      // addItem: Task 4, getCashDay: Task 6 (createQuote: Task 4)
      'ödemesiz teslim: borç = onaylı toplam, kasa girişi yok',
      'ödemeli teslim: borç + ödeme + nakit kasa girişi aynı anda yazılır',
      'bekleyen teklif varken teslim reddedilir, hiçbir kayıt yazılmaz',
      'sıfır tutarlı ödemeyle teslim reddedilir, hiçbir kayıt yazılmaz',
    ],
  });

  // Atlanan sözleşme testlerinin Supabase karşılığı: kalemler (Task 4 öncesi) yöneticiyle eklenir
  async function hazirla(secenek: { kasaGorur?: boolean } = {}) {
    const sahip = await yeniDukkanRepo(ortam);
    const arac = await sahip.repo.createVehicle({
      plate: '42 TS 33',
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Test Müşteri', phone: '0555 000 00 31', whatsappConsent: true } },
    });
    const wo = await sahip.repo.openWorkOrder({ vehicleId: arac.id, complaint: ' Fren ', km: 1000 });
    const kalem = async (k: { adet: number; birim: number; onayli?: boolean; tur?: 'parca' | 'iscilik'; kaynak?: 'stok' | 'disaridan' | null }) => {
      const [r] = (await ortam.q(
        `insert into is_emri_kalemleri (dukkan_id, is_emri_id, tur, aciklama, adet, birim_fiyat, kdv_orani, onayli, kaynak)
         values ($1, $2, $3, 'Kalem', $4, $5, 20, $6, $7) returning id`,
        [sahip.dukkanId, wo.id, k.tur ?? 'parca', k.adet, k.birim, k.onayli ?? true, k.kaynak === undefined ? 'disaridan' : k.kaynak],
      )) as { id: string }[];
      return r.id;
    };
    // Aynı dükkânda (kasa yetkisi seçilebilir) çalışan
    const calisanId = randomUUID();
    await ortam.kullaniciEkle(calisanId, `calisan-${calisanId}@test.test`);
    await ortam.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur) values ($1, $2, 'calisan', $3)`, [
      sahip.dukkanId,
      calisanId,
      secenek.kasaGorur ?? false,
    ]);
    const calisan = createSupabaseRepo(pgliteRpc(ortam, calisanId), sahip.dukkanId);
    const sayim = async () =>
      (
        (await ortam.q(
          `select (select count(*)::int from cari_hareketler where is_emri_id = $1) as cari,
                  (select count(*)::int from kasa_hareketleri where is_emri_id = $1) as kasa,
                  (select durum from is_emirleri where id = $1) as durum`,
          [wo.id],
        )) as { cari: number; kasa: number; durum: string }[]
      )[0];
    return { ...sahip, arac, wo, kalem, calisan, sayim };
  }

  it('açılış: numara sunucuda, şikâyet kırpılır, müşteri bugünkü sahip', async () => {
    const { wo, arac } = await hazirla();
    expect(wo).toMatchObject({ no: `${new Date().getFullYear()}-0001`, status: 'kabul', complaint: 'Fren', km: 1000 });
    expect(wo.customerId).toBe(arac.currentOwnerId);
  });

  it('ödemeli teslim: borç = domain toplamı (küsuratlı adet dahil), ödeme ve kasa aynı işlemde', async () => {
    const { repo, wo, kalem, sayim } = await hazirla();
    await kalem({ adet: 0.25, birim: 10 });
    await kalem({ adet: 1, birim: 100000 });
    await kalem({ adet: 1, birim: 50000, onayli: false });
    const once = (await repo.getWorkOrderDetail(wo.id))!;
    expect(once.totals.gross).toBe(approvedTotals(once.items).gross);
    expect(once.totals.gross).toBe(120004);

    let bildirim = 0;
    repo.subscribe(() => bildirim++);
    await repo.deliverWorkOrder(wo.id, { amount: 50000, method: 'nakit' });
    expect(bildirim).toBe(1);
    const d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.workOrder.status).toBe('teslim');
    expect(d.workOrder.deliveredAt).not.toBeNull();
    expect(d.ledger.find((l) => l.kind === 'borc')?.amount).toBe(once.totals.gross);
    expect(d.paidForWorkOrder).toBe(50000);
    expect(d.customerBalance).toBe(120004 - 50000);
    expect(await sayim()).toEqual({ cari: 2, kasa: 1, durum: 'teslim' });
    expect((await repo.listOpenWorkOrders()).some((x) => x.workOrder.id === wo.id)).toBe(false);
  });

  it('bekleyen teklif varken teslim reddedilir, hiçbir kayıt yazılmaz', async () => {
    const { repo, wo, kalem, sayim, dukkanId } = await hazirla();
    await kalem({ adet: 1, birim: 100000 });
    const ek = await kalem({ adet: 1, birim: 50000, onayli: false });
    await ortam.q(`insert into teklifler (dukkan_id, is_emri_id, kalem_idler) values ($1, $2, $3)`, [dukkanId, wo.id, [ek]]);
    expect((await repo.listOpenWorkOrders()).find((x) => x.workOrder.id === wo.id)?.hasPendingQuote).toBe(true);
    const hata = repo.deliverWorkOrder(wo.id, { amount: 50000, method: 'nakit' });
    await expect(hata).rejects.toThrow(RepoError);
    await expect(hata).rejects.toThrow('Önce bekleyen teklif için müşterinin cevabını işleyin.');
    await expect(repo.setWorkOrderStatus(wo.id, 'hazir')).rejects.toThrow('Önce bekleyen teklif');
    expect(await sayim()).toEqual({ cari: 0, kasa: 0, durum: 'kabul' });
  });

  it('sıfır ya da eksi tutarla teslim reddedilir, hiçbir kayıt yazılmaz', async () => {
    const { repo, wo, kalem, sayim } = await hazirla();
    await kalem({ adet: 1, birim: 100000 });
    await expect(repo.deliverWorkOrder(wo.id, { amount: 0, method: 'nakit' })).rejects.toThrow(RepoError);
    await expect(repo.deliverWorkOrder(wo.id, { amount: -1, method: 'nakit' })).rejects.toThrow(RepoError);
    expect(await sayim()).toEqual({ cari: 0, kasa: 0, durum: 'kabul' });
  });

  it('durum değişikliği: hazır, elle "Onay bekliyor" yok, teslim ödemesiz teslime gider', async () => {
    const { repo, wo, kalem, sayim } = await hazirla();
    await kalem({ adet: 2, birim: 5000 });
    await repo.setWorkOrderStatus(wo.id, 'hazir');
    expect((await repo.getWorkOrderDetail(wo.id))!.workOrder.readyAt).not.toBeNull();
    await expect(repo.setWorkOrderStatus(wo.id, 'onay_bekliyor')).rejects.toThrow('"Onay bekliyor" durumuna buradan geçilemez.');
    await expect(repo.setWorkOrderStatus(wo.id, 'hazir')).rejects.toThrow('"Hazır" durumuna buradan geçilemez.');
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    expect(await sayim()).toEqual({ cari: 1, kasa: 0, durum: 'teslim' });
    await expect(repo.setWorkOrderStatus(wo.id, 'serviste')).rejects.toThrow('Teslim edilmiş iş emri değiştirilemez.');
  });

  it('kasa yetkisiz çalışan detayı açar: alış fiyatı yok, kâr "bilinmiyor"', async () => {
    const { wo, kalem, calisan, repo, dukkanId } = await hazirla({ kasaGorur: false });
    const k = await kalem({ adet: 1, birim: 100000 });
    await kalem({ adet: 1, birim: 30000, tur: 'iscilik', kaynak: null });
    await ortam.q(`insert into kalem_maliyetleri (kalem_id, dukkan_id, alis_fiyati) values ($1, $2, 60000)`, [k, dukkanId]);
    const d = (await calisan.getWorkOrderDetail(wo.id))!;
    expect(d.items.every((i) => i.purchasePrice === undefined)).toBe(true);
    expect(d.profit).toMatchObject({ unknownCostCount: 1, partsSale: 0, labor: 30000 });
    const sahipGorur = (await repo.getWorkOrderDetail(wo.id))!;
    expect(sahipGorur.items.find((i) => i.id === k)?.purchasePrice).toBe(60000);
    expect(sahipGorur.profit).toMatchObject({ unknownCostCount: 0, partsSale: 100000, partsCost: 60000, profit: 70000 });
  });

  it('başka dükkânın iş emri açılamaz, teslim edilemez', async () => {
    const { wo } = await hazirla();
    const yabanci = await yeniDukkanRepo(ortam);
    await expect(yabanci.repo.getWorkOrderDetail(wo.id)).rejects.toThrow('yetkiniz yok');
    await expect(yabanci.repo.deliverWorkOrder(wo.id)).rejects.toThrow('yetkiniz yok');
    await expect(yabanci.repo.updateComplaint(wo.id, 'X')).rejects.toThrow('yetkiniz yok');
  });
});

describe('Supabase repo: dükkân, bildirim ve eksik bölümler', () => {
  it('dükkân bilgisini okur ve günceller; yazma abonelere haber verir', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    let bildirim = 0;
    const bitir = repo.subscribe(() => bildirim++);
    await repo.updateShop({ name: 'Test Oto', taxNo: '1234567890' });
    const dukkan = await repo.getShop();
    expect(dukkan).toMatchObject({ name: 'Test Oto', taxNo: '1234567890', address: '', nextWorkOrderNo: 1 });
    expect(bildirim).toBe(1);
    bitir();
    await repo.updateShop({ phone: '05320000000' });
    expect(bildirim).toBe(1);
  });

  it('sahip değişimi ve müşteri güncelleme çalışır; hata yazma bildirimi göndermez', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    const arac = await repo.createVehicle({
      plate: '06 AB 123',
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Ali Veli', phone: '0532 000 00 11', whatsappConsent: true } },
    });
    await repo.changeOwner(arac.id, { create: { name: 'Yeni Sahip', phone: '0532 000 00 12', whatsappConsent: false } });
    const detay = (await repo.getVehicleDetail(arac.id))!;
    expect(detay.ownerHistory).toHaveLength(2);
    expect(detay.ownerHistory[0].customer?.name).toBe('Ali Veli');
    expect(detay.owner?.name).toBe('Yeni Sahip');
    await expect(repo.changeOwner(arac.id, { existingId: detay.owner!.id })).rejects.toThrow('zaten bu müşteride');
    await repo.updateCustomer(detay.owner!.id, { name: ' Yeni Ad ', phone: '0532 000 00 13' });
    expect((await repo.listCustomers()).find((c) => c.id === detay.owner!.id)).toMatchObject({ name: 'Yeni Ad', phone: '905320000013' });
    await expect(repo.updateCustomer(detay.owner!.id, { phone: '12' })).rejects.toThrow('Telefon');
  });

  it('henüz yazılmamış bölümler "Henüz hazır değil." der', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    await expect(repo.listStock()).rejects.toThrow('Henüz hazır değil.');
  });
});
