/**
 * Supabase repo testleri (PGlite üzerinde). Sözleşmeler sonraki görevlerde buraya eklenir.
 */
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSupabaseRepo } from '../src/data/supabase/supabaseRepo';
import { RepoError } from '../src/data/types';
import type { Repo } from '../src/data/types';
import { expectedCash } from '../src/domain/cash';
import { approvedTotals } from '../src/domain/money';
import { consentFor } from '../src/domain/tracking';
import { dayKey } from '../src/lib/date';
import { ortamKur, pgliteRpc, yeniDukkanRepo, type Ortam } from './destek/pgliteRepo';
import { aracMusteriSozlesmesi } from './sozlesme/aracMusteri';
import { cariMesajSozlesmesi } from './sozlesme/cariMesaj';
import { isEmriSozlesmesi } from './sozlesme/isEmri';
import { kalemTeklifSozlesmesi } from './sozlesme/kalemTeklif';
import { musteriSozlesmesi } from './sozlesme/musteri';
import { stokKasaSozlesmesi } from './sozlesme/stokKasa';
import { takipSozlesmesi } from './sozlesme/takip';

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
  aracMusteriSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo);
});

describe('Supabase repo: müşteri (Plan 3)', () => {
  musteriSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo);
});

describe('Supabase repo: iş emri', () => {
  isEmriSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo);

  // Sözleşmeye ek Supabase testleri: kalemler yöneticiyle (ortam.q) doğrudan eklenir, kayıtlar ortam.q ile denetlenir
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

describe('Supabase repo: kalem ve teklif', () => {
  kalemTeklifSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo);

  async function hazirla(secenek: { kasaGorur?: boolean } = {}) {
    const sahip = await yeniDukkanRepo(ortam);
    const arac = await sahip.repo.createVehicle({
      plate: '42 KT 44',
      brand: 'Fiat',
      model: 'Doblo',
      owner: { create: { name: 'Test Müşteri', phone: '0555 000 00 41', whatsappConsent: true } },
    });
    const wo = await sahip.repo.openWorkOrder({ vehicleId: arac.id, complaint: 'Bakım' });
    const calisanId = randomUUID();
    await ortam.kullaniciEkle(calisanId, `calisan-${calisanId}@test.test`);
    await ortam.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur) values ($1, $2, 'calisan', $3)`, [
      sahip.dukkanId,
      calisanId,
      secenek.kasaGorur ?? false,
    ]);
    const calisan = createSupabaseRepo(pgliteRpc(ortam, calisanId), sahip.dukkanId);
    return { ...sahip, arac, wo, calisan };
  }

  it('onay metni domain consentFor ile birebir aynı (küsuratlı adet, kuruşlu tutar)', async () => {
    const { repo, wo, arac } = await hazirla();
    await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'Tespit', qty: 1, unitPrice: 50000 });
    const yag = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Motor yağı', qty: 4.5, unitPrice: 33333 });
    const conta = await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Conta', qty: 1, unitPrice: 100000, vatRate: 18 });
    const teklif = await repo.createQuote(wo.id, [yag.id, conta.id]);
    const once = (await repo.getWorkOrderDetail(wo.id))!;
    const beklenen = consentFor(teklif, once.items, wo.no, arac.plate);
    expect(beklenen).toContain('(4,5 adet)');
    expect(beklenen).toMatch(/,\d\d ₺/); // kuruşlu satır

    await repo.decideQuote(teklif.id, 'onaylandi', 'usta', { userAgent: 'UstaTel' });
    const d = (await repo.getWorkOrderDetail(wo.id))!;
    expect(d.approvals[0].consentText).toBe(beklenen);
    expect(d.approvals[0]).toMatchObject({ decidedVia: 'usta', decision: 'onaylandi', userAgent: 'UstaTel' });
  });

  it('kalem doğrulama metinleri Dexie ile aynı; hatalı girdi kalem yazmaz', async () => {
    const { repo, wo } = await hazirla();
    const temel = { workOrderId: wo.id, type: 'parca' as const, description: 'P', qty: 1, unitPrice: 100 };
    await expect(repo.addItem({ ...temel, description: '  ' })).rejects.toThrow('Açıklama yazın.');
    await expect(repo.addItem({ ...temel, qty: 0 })).rejects.toThrow('Adet sıfırdan büyük olmalı.');
    await expect(repo.addItem({ ...temel, unitPrice: 1.5 })).rejects.toThrow('Fiyat hatalı.');
    await expect(repo.addItem({ ...temel, vatRate: 101 })).rejects.toThrow('KDV oranı hatalı.');
    await expect(repo.addItem({ ...temel, source: 'stok' })).rejects.toThrow('Stoktan bir parça seçin.');
    await expect(repo.addItem({ ...temel, purchasePayment: { mode: 'kasa', method: 'nakit' } })).rejects.toThrow('Alış fiyatını yazın.');
    await expect(repo.addItem({ ...temel, purchasePrice: 50, purchasePayment: { mode: 'borc' } })).rejects.toThrow(
      'Borçlanmak için parçacı seçin.',
    );
    await expect(repo.createQuote(wo.id, [])).rejects.toThrow('Teklif için en az bir kalem seçin.');
    expect((await repo.getWorkOrderDetail(wo.id))!.items).toHaveLength(0);
  });

  it('dışarıdan + kasa: maliyet ve kasa çıkışı; düzenleyince tutar güncellenir, alan boşalınca alış fiyatı silinir', async () => {
    const { repo, wo } = await hazirla();
    const k = await repo.addItem({
      workOrderId: wo.id,
      type: 'parca',
      source: 'disaridan',
      description: 'Balata',
      qty: 2,
      unitPrice: 90000,
      purchasePrice: 60000,
      purchasePayment: { mode: 'kasa', method: 'kart' },
    });
    expect(k).toMatchObject({ source: 'disaridan', purchasePrice: 60000, approved: true, vatRate: 20 });
    const kasa = async () => await ortam.q(`select tutar::int as tutar, yontem from kasa_hareketleri where kalem_id = $1`, [k.id]);
    expect(await kasa()).toEqual([{ tutar: 120000, yontem: 'kart' }]);
    // Ekran düzenlemede bütün alanları gönderir (Dexie'de { ...item, ...patch }: undefined alan silinir)
    const tam = { type: 'parca' as const, description: 'Balata', unitPrice: 90000, vatRate: 20, source: 'disaridan' as const };
    await repo.updateItem(k.id, { ...tam, qty: 3, stockItemId: undefined, purchasePrice: 60000, supplierId: undefined });
    expect(await kasa()).toEqual([{ tutar: 180000, yontem: 'kart' }]);
    await repo.updateItem(k.id, { ...tam, qty: 3, purchasePrice: undefined });
    expect((await repo.getWorkOrderDetail(wo.id))!.items[0].purchasePrice).toBeUndefined();
    expect(await ortam.q(`select 1 from kalem_maliyetleri where kalem_id = $1`, [k.id])).toHaveLength(0);
  });

  it('kasa yetkisiz çalışan alış fiyatlı kalem ekleyemez; işçilik ekler, düzenler, siler', async () => {
    const { wo, calisan } = await hazirla({ kasaGorur: false });
    await expect(
      calisan.addItem({
        workOrderId: wo.id,
        type: 'parca',
        description: 'P',
        qty: 1,
        unitPrice: 100,
        purchasePrice: 50,
        purchasePayment: { mode: 'kasa', method: 'nakit' },
      }),
    ).rejects.toThrow('Kasa yetkiniz yok.');
    const k = await calisan.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 30000 });
    await calisan.updateItem(k.id, { unitPrice: 40000 });
    expect((await calisan.getWorkOrderDetail(wo.id))!.totals.net).toBe(40000);
    await calisan.deleteItem(k.id);
    expect((await calisan.getWorkOrderDetail(wo.id))!.items).toHaveLength(0);
  });

  it('bekleyen teklifteki kalem silinemez; kararlı teklif yeniden karara bağlanamaz; yazmalar haber verir', async () => {
    const { repo, wo } = await hazirla();
    let bildirim = 0;
    repo.subscribe(() => bildirim++);
    const k = await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İş', qty: 1, unitPrice: 100 });
    const q = await repo.createQuote(wo.id, [k.id]);
    expect(q).toMatchObject({ status: 'bekliyor', itemIds: [k.id], decidedAt: null, decidedVia: null });
    await expect(repo.deleteItem(k.id)).rejects.toThrow('Bu kalem onay bekleyen teklifte. Önce teklifi sonuçlandırın.');
    await repo.decideQuote(q.id, 'reddedildi', 'usta');
    await expect(repo.decideQuote(q.id, 'onaylandi', 'usta')).rejects.toThrow('Bu teklif zaten sonuçlanmış.');
    expect(bildirim).toBe(3);
  });

  it('servis fişi: yalnız onaylı kalemler, iç bilgi yok; başka dükkânın fişi açılmaz', async () => {
    const { repo, wo } = await hazirla();
    await repo.addItem({ workOrderId: wo.id, type: 'parca', description: 'Filtre', qty: 1, unitPrice: 10000, purchasePrice: 5000 });
    const ek = await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'Ek', qty: 1, unitPrice: 20000 });
    await repo.createQuote(wo.id, [ek.id]);
    const fis = (await repo.getReceipt(wo.id))!;
    expect(fis.lines.map((l) => l.description)).toEqual(['Filtre']);
    expect(fis.totals).toMatchObject({ net: 10000, gross: 12000, paid: 0, remaining: 12000 });
    expect(JSON.stringify(fis)).not.toMatch(/purchase|5000\b/);
    expect(await repo.getReceipt(randomUUID())).toBeNull();
    const yabanci = await yeniDukkanRepo(ortam);
    await expect(yabanci.repo.getReceipt(wo.id)).rejects.toThrow('yetkiniz yok');
  });
});

describe('Supabase repo: takip bağlantısı', () => {
  const takipRepo = async (): Promise<Repo> => (await yeniDukkanRepo(ortam)).repo;

  takipSozlesmesi(takipRepo, {
    // Sözleşme sahte saat (vi.useFakeTimers) kullanır; Supabase'de süre sunucu saatiyle (now()) denetlenir.
    // Süre dolumu supabase/test/uygulama.test.mjs'de son_kullanma geçmişe çekilerek sınanır.
    atla: ['teslimden 30 gün sonra süresi dolar; teslim edilmemişse dolmaz'],
  });

  it('görünümde müşteri telefonu ve maliyet yok', async () => {
    const repo = await takipRepo();
    const arac = await repo.createVehicle({
      plate: '42 TK 55',
      brand: 'Renault',
      model: 'Clio',
      owner: { create: { name: 'Takip Müşteri', phone: '0555 000 00 51', whatsappConsent: true } },
    });
    const wo = await repo.openWorkOrder({ vehicleId: arac.id, complaint: 'Ses' });
    await repo.addItem({
      workOrderId: wo.id,
      type: 'parca',
      description: 'Disk',
      qty: 1,
      unitPrice: 80000,
      purchasePrice: 51234,
      purchasePayment: { mode: 'kasa', method: 'nakit' },
    });
    const token = await repo.getOrCreateTrackingLink(wo.id);
    const view = (await repo.getPublicWorkOrderView(token))!;
    expect(view.receipt.customer).toEqual({ name: 'Takip Müşteri', phone: '' });
    expect(view.totals.gross).toBe(96000);
    const metin = JSON.stringify(view);
    expect(metin).not.toContain('905550000051');
    expect(metin).not.toContain('51234');
  });
});

describe('Supabase repo: cari ve mesaj', () => {
  cariMesajSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo);

  /** Aynı dükkânda, kasa yetkisi seçilebilir çalışan */
  async function calisanEkle(dukkanId: string, kasaGorur: boolean) {
    const id = randomUUID();
    await ortam.kullaniciEkle(id, `calisan-${id}@test.test`);
    await ortam.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur) values ($1, $2, 'calisan', $3)`, [
      dukkanId,
      id,
      kasaGorur,
    ]);
    return createSupabaseRepo(pgliteRpc(ortam, id), dukkanId);
  }

  async function teslimEdilmisIsEmri(repo: Repo, plaka: string, telefon: string) {
    const arac = await repo.createVehicle({
      plate: plaka,
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Cari Müşteri', phone: telefon, whatsappConsent: true } },
    });
    const wo = await repo.openWorkOrder({ vehicleId: arac.id, complaint: 'Bakım' });
    await repo.addItem({ workOrderId: wo.id, type: 'iscilik', description: 'İşçilik', qty: 1, unitPrice: 100000 });
    return wo;
  }

  const kasaKayitlari = async (musteriId: string) =>
    (await ortam.q(
      `select k.yon, k.tutar::int as tutar, k.yontem, k.kategori, k.aciklama
         from kasa_hareketleri k join cari_hareketler c on c.id = k.cari_hareket_id where c.musteri_id = $1 order by k.tarih`,
      [musteriId],
    )) as { yon: string; tutar: number; yontem: string; kategori: string; aciklama: string }[];

  it('ödeme kasaya müşteri adıyla girer (Dexie ile aynı açıklama); ödeme silinince kasa girişi de gider', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    const wo = await teslimEdilmisIsEmri(repo, '42 CM 11', '0555 000 00 61');
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    const p = await repo.addPayment({ customerId: wo.customerId, workOrderId: wo.id, amount: 150000, method: 'kart' });
    expect(await kasaKayitlari(wo.customerId)).toEqual([
      { yon: 'giris', tutar: 150000, yontem: 'kart', kategori: 'tahsilat', aciklama: 'Cari Müşteri' },
    ]);
    await repo.deletePayment(p.id);
    expect(await kasaKayitlari(wo.customerId)).toEqual([]);
    expect(await repo.getCustomerBalance(wo.customerId)).toBe(120000);
  });

  it('borç kaydı ödeme gibi silinemez', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    const wo = await teslimEdilmisIsEmri(repo, '42 CM 12', '0555 000 00 62');
    await repo.setWorkOrderStatus(wo.id, 'teslim');
    const borc = (await repo.getWorkOrderDetail(wo.id))!.ledger[0];
    await expect(repo.deletePayment(borc.id)).rejects.toThrow('Sadece ödemeler');
  });

  it('teslimdeki tahsilat da müşteri adıyla kasaya girer; hatalı yöntemde Dexie metni ve hiçbir kayıt yok', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    const wo = await teslimEdilmisIsEmri(repo, '42 CM 13', '0555 000 00 63');
    await expect(repo.deliverWorkOrder(wo.id, { amount: 100, method: 'cek' as never })).rejects.toThrow('Ödeme yöntemi hatalı.');
    expect((await repo.getWorkOrderDetail(wo.id))!.workOrder.status).toBe('kabul');
    await repo.deliverWorkOrder(wo.id, { amount: 50000, method: 'nakit' });
    expect(await kasaKayitlari(wo.customerId)).toEqual([
      { yon: 'giris', tutar: 50000, yontem: 'nakit', kategori: 'tahsilat', aciklama: 'Cari Müşteri' },
    ]);
  });

  it('kasa yetkisiz çalışan tahsilat alabilir (ödeme ve teslimde) ama ödemeyi silemez; sahip siler', async () => {
    const { repo: sahip, dukkanId } = await yeniDukkanRepo(ortam);
    const calisan = await calisanEkle(dukkanId, false);
    const wo = await teslimEdilmisIsEmri(sahip, '42 CM 14', '0555 000 00 64');
    await calisan.deliverWorkOrder(wo.id, { amount: 20000, method: 'nakit' });
    const p = await calisan.addPayment({ customerId: wo.customerId, amount: 30000, method: 'havale' });
    expect(await calisan.getCustomerBalance(wo.customerId)).toBe(120000 - 50000);
    expect((await kasaKayitlari(wo.customerId)).map((k) => k.tutar)).toEqual([20000, 30000]);
    await expect(calisan.deletePayment(p.id)).rejects.toThrow('Kasa yetkiniz yok.');
    expect(await calisan.getCustomerBalance(wo.customerId)).toBe(120000 - 50000);
    await sahip.deletePayment(p.id);
    expect(await sahip.getCustomerBalance(wo.customerId)).toBe(120000 - 20000);
  });

  it('başka dükkânın müşterisine ödeme ve mesaj yazılamaz; borçlular başka dükkânı göstermez', async () => {
    const a = await yeniDukkanRepo(ortam);
    const b = await yeniDukkanRepo(ortam);
    const wo = await teslimEdilmisIsEmri(a.repo, '42 CM 15', '0555 000 00 65');
    await a.repo.setWorkOrderStatus(wo.id, 'teslim');
    await expect(b.repo.addPayment({ customerId: wo.customerId, amount: 100, method: 'nakit' })).rejects.toThrow('yetkiniz yok');
    await expect(
      b.repo.logMessage({ customerId: wo.customerId, templateKey: 'arac_hazir', text: 'x' }),
    ).rejects.toThrow('yetkiniz yok');
    expect(await b.repo.listDebtors()).toEqual([]);
    expect((await a.repo.listDebtors()).map((d) => d.customer.id)).toEqual([wo.customerId]);
  });

  it('yazma abonelere haber verir; okuma vermez', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    let bildirim = 0;
    repo.subscribe(() => bildirim++);
    await repo.listTemplates();
    await repo.listDebtors();
    expect(bildirim).toBe(0);
    await repo.updateTemplate('arac_hazir', { body: 'Yeni metin' });
    expect(bildirim).toBe(1);
  });
});

describe('Supabase repo: dükkân ve bildirim', () => {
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

  it('örnek veri yükleme ve toptan silme canlı veride reddedilir', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    await expect(repo.loadSeed()).rejects.toThrow('Canlı veride örnek veri yüklenemez ve silme yapılamaz.');
    await expect(repo.resetAll()).rejects.toThrow(RepoError);
  });
});

describe('Supabase repo: stok, parçacı ve kasa', () => {
  stokKasaSozlesmesi(async () => (await yeniDukkanRepo(ortam)).repo);

  async function calisanEkle(dukkanId: string, kasaGorur: boolean) {
    const id = randomUUID();
    await ortam.kullaniciEkle(id, `calisan-${id}@test.test`);
    await ortam.q(`insert into dukkan_uyeleri (dukkan_id, kullanici_id, rol, kasa_gorur) values ($1, $2, 'calisan', $3)`, [
      dukkanId,
      id,
      kasaGorur,
    ]);
    return createSupabaseRepo(pgliteRpc(ortam, id), dukkanId);
  }

  const kart = { name: 'Yağ filtresi', brand: 'Mann', unit: 'adet' as const, purchasePrice: 18000, salePrice: 35000, minQty: 2 };
  const bugun = () => dayKey();

  it('kasa yetkisiz çalışan: kasa, parçacı hareketi ve alış kapalı; stok listesi alış fiyatsız; iş emri detayı çökmez', async () => {
    const { repo: sahip, dukkanId } = await yeniDukkanRepo(ortam);
    const calisan = await calisanEkle(dukkanId, false);
    const filtre = await sahip.saveStockItem(kart);
    const parcaci = await sahip.saveSupplier({ name: 'Başkent Oto', phone: '', note: '' });
    await sahip.addStockPurchase({ stockItemId: filtre.id, qty: 3, unitCost: 18000, supplierId: parcaci.id, payment: { mode: 'borc' } });

    await expect(calisan.getCashDay('2026-11-26')).rejects.toThrow(new RepoError('Kasa yetkiniz yok.'));
    await expect(
      calisan.addStockPurchase({ stockItemId: filtre.id, qty: 1, unitCost: 100, payment: { mode: 'kasa', method: 'nakit' } }),
    ).rejects.toThrow('Kasa yetkiniz yok.');
    await expect(calisan.paySupplier({ supplierId: parcaci.id, amount: 100, method: 'nakit' })).rejects.toThrow('Kasa yetkiniz yok.');
    await expect(calisan.addExpense({ amount: 100, method: 'nakit', category: 'kira', description: '' })).rejects.toThrow('Kasa yetkiniz yok.');
    await expect(calisan.closeDay({ date: '2026-11-26', countedCash: 0, note: '' })).rejects.toThrow('Kasa yetkiniz yok.');
    // Kapalı gün sorusu para göstermez: kasa yetkisiz çalışan da tahsilat/teslim ödemesi alırken uyarıyı görür
    expect(await calisan.isDayClosed('2026-11-26')).toBe(false);
    await sahip.closeDay({ date: '2026-11-26', countedCash: 0, note: '' });
    expect(await calisan.isDayClosed('2026-11-26')).toBe(true);
    await expect(calisan.getSupplierDetail(parcaci.id)).rejects.toThrow('Kasa yetkiniz yok.');
    const gider = await sahip.addExpense({ amount: 100, method: 'nakit', category: 'kira', description: '' });
    await expect(calisan.deleteCashEntry(gider.id)).rejects.toThrow('Kasa yetkiniz yok.');

    // Stok listesi ve detayı: miktar görünür, alış fiyatı 0, hareket geçmişi boş
    const liste = (await calisan.listStock()).find((s) => s.item.id === filtre.id)!;
    expect(liste).toMatchObject({ qty: 3, level: 'ok' });
    expect(liste.item).toMatchObject({ purchasePrice: 0, salePrice: 35000 });
    const detay = (await calisan.getStockDetail(filtre.id))!;
    expect(detay).toMatchObject({ qty: 3, movements: [] });
    expect(detay.item.purchasePrice).toBe(0);
    // Parçacı kartı görünür, borç bakiyesi gizli (null: ekranda gösterilmez)
    expect((await calisan.listSuppliers()).find((s) => s.supplier.id === parcaci.id)?.balance).toBeNull();
    expect((await sahip.listSuppliers()).find((s) => s.supplier.id === parcaci.id)?.balance).toBe(54000);
    // Sayım yapabilir; yeni kart açabilir ama alış fiyatı yazamaz
    await calisan.adjustStock(filtre.id, 2, ' sayım ');
    expect((await calisan.getStockDetail(filtre.id))!.qty).toBe(2);
    await expect(calisan.saveStockItem(kart)).rejects.toThrow('Kasa yetkiniz yok.');
    const yeni = await calisan.saveStockItem({ ...kart, purchasePrice: 0 });
    expect(yeni.purchasePrice).toBe(0);

    // İş emri detayı çökmez, maliyet gizli
    const arac = await sahip.createVehicle({
      plate: '42 SK 11',
      brand: 'Fiat',
      model: 'Egea',
      owner: { create: { name: 'Kasa Müşteri', phone: '0555 000 00 71', whatsappConsent: true } },
    });
    const wo = await sahip.openWorkOrder({ vehicleId: arac.id, complaint: 'Bakım' });
    await sahip.addItem({ workOrderId: wo.id, type: 'parca', source: 'stok', stockItemId: filtre.id, description: 'Filtre', qty: 1, unitPrice: 35000 });
    const d = (await calisan.getWorkOrderDetail(wo.id))!;
    expect(d.items[0].purchasePrice).toBeUndefined();
    expect(d.profit.unknownCostCount).toBe(1);
  });

  it('başka dükkânın stok kartı, parçacısı ve kasası kullanılamaz; hiçbir kayıt yazılmaz', async () => {
    const a = await yeniDukkanRepo(ortam);
    const b = await yeniDukkanRepo(ortam);
    const kartB = await b.repo.saveStockItem(kart);
    const parcaciB = await b.repo.saveSupplier({ name: 'B parçacı', phone: '', note: '' });
    const giderB = await b.repo.addExpense({ amount: 700, method: 'nakit', category: 'kira', description: '' });
    const sayim = async () =>
      (
        (await ortam.q(
          `select (select count(*)::int from stok_hareketleri where dukkan_id = $1) as stok,
                  (select count(*)::int from kasa_hareketleri where dukkan_id = $1) as kasa,
                  (select count(*)::int from parcaci_hareketleri where dukkan_id = $1) as parcaci`,
          [b.dukkanId],
        )) as unknown[]
      )[0];
    const once = await sayim();
    const yetkisiz = 'yetkiniz yok';
    await expect(
      a.repo.addStockPurchase({ stockItemId: kartB.id, qty: 1, unitCost: 100, payment: { mode: 'kasa', method: 'nakit' } }),
    ).rejects.toThrow(yetkisiz);
    await expect(a.repo.adjustStock(kartB.id, 9, '')).rejects.toThrow(yetkisiz);
    await expect(a.repo.getStockDetail(kartB.id)).rejects.toThrow(yetkisiz);
    await expect(a.repo.saveStockItem(kart, kartB.id)).rejects.toThrow('Stok kalemi bulunamadı.');
    await expect(a.repo.paySupplier({ supplierId: parcaciB.id, amount: 100, method: 'nakit' })).rejects.toThrow(yetkisiz);
    await expect(a.repo.getSupplierDetail(parcaciB.id)).rejects.toThrow(yetkisiz);
    await expect(a.repo.saveSupplier({ name: 'X', phone: '', note: '' }, parcaciB.id)).rejects.toThrow('Parçacı bulunamadı.');
    await expect(a.repo.deleteCashEntry(giderB.id)).rejects.toThrow(yetkisiz);
    const kartA = await a.repo.saveStockItem(kart);
    await expect(
      a.repo.addStockPurchase({ stockItemId: kartA.id, qty: 1, unitCost: 100, supplierId: parcaciB.id, payment: { mode: 'borc' } }),
    ).rejects.toThrow('Parçacı bulunamadı.');
    expect(await sayim()).toEqual(once);
    // A'nın listelerinde B yok
    expect((await a.repo.listStock()).map((s) => s.item.id)).toEqual([kartA.id]);
    expect(await a.repo.listSuppliers()).toEqual([]);
    expect((await a.repo.getCashDay(bugun())).entries).toEqual([]);
  });

  it('girdi doğrulama metinleri Dexie ile aynı; hatalı girdi hiçbir şey yazmaz', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    await expect(repo.saveStockItem({ ...kart, name: '  ' })).rejects.toThrow('Parça adını yazın.');
    await expect(repo.saveStockItem({ ...kart, purchasePrice: 1.5 })).rejects.toThrow('Alış fiyatı hatalı.');
    await expect(repo.saveStockItem({ ...kart, salePrice: -1 })).rejects.toThrow('Satış fiyatı hatalı.');
    await expect(repo.saveStockItem({ ...kart, minQty: -1 })).rejects.toThrow('Minimum miktar hatalı.');
    await expect(repo.saveStockItem({ ...kart, unit: 'kutu' as never })).rejects.toThrow('Birim hatalı.');
    await expect(repo.saveSupplier({ name: ' ', phone: '', note: '' })).rejects.toThrow('Parçacı adını yazın.');
    await expect(repo.saveSupplier({ name: 'X', phone: '12', note: '' })).rejects.toThrow('Telefon numarası hatalı.');
    const k = await repo.saveStockItem(kart);
    const nakit = { mode: 'kasa', method: 'nakit' } as const;
    await expect(repo.addStockPurchase({ stockItemId: k.id, qty: 0, unitCost: 100, payment: nakit })).rejects.toThrow('Adet sıfırdan büyük olmalı.');
    await expect(repo.addStockPurchase({ stockItemId: k.id, qty: 1, unitCost: 1.5, payment: nakit })).rejects.toThrow('Birim maliyet hatalı.');
    await expect(repo.addStockPurchase({ stockItemId: k.id, qty: 1, unitCost: 100, payment: { mode: 'borc' } })).rejects.toThrow(
      'Borçlanmak için parçacı seçin.',
    );
    await expect(repo.adjustStock(k.id, Number.NaN, '')).rejects.toThrow('Miktar hatalı.');
    await expect(repo.addExpense({ amount: 0, method: 'nakit', category: 'kira', description: '' })).rejects.toThrow('Tutar sıfırdan büyük olmalı.');
    await expect(repo.addExpense({ amount: 5, method: 'nakit', category: 'tahsilat', description: '' })).rejects.toThrow(
      'Tahsilat, müşteriden ödeme alınarak girilir.',
    );
    await expect(repo.closeDay({ date: '2026-13-x', countedCash: 0, note: '' })).rejects.toThrow('Tarih hatalı.');
    await expect(repo.closeDay({ date: '2026-11-26', countedCash: -5, note: '' })).rejects.toThrow('Sayılan para hatalı.');
    await expect(repo.getCashDay('dün')).rejects.toThrow('Tarih hatalı.');
    expect((await repo.getStockDetail(k.id))!.movements).toHaveLength(0);
    // Gider açıklaması boşsa kategori adı yazılır (Dexie ile aynı)
    const g = await repo.addExpense({ amount: 250, method: 'kart', category: 'yemek_cay', description: ' ' });
    expect(g).toMatchObject({ direction: 'cikis', amount: 250, method: 'kart', category: 'yemek_cay', description: 'Yemek / çay' });
    // Bağlı kayıtlar silinmez: parça alımının kasa çıkışı
    const alis = await repo.addStockPurchase({ stockItemId: k.id, qty: 1, unitCost: 100, payment: nakit });
    const [alisKasa] = (await ortam.q(`select id from kasa_hareketleri where stok_hareketi_id = $1`, [alis.id])) as { id: string }[];
    await expect(repo.deleteCashEntry(alisKasa.id)).rejects.toThrow('Bu kayıt bir parça alımına bağlı, buradan silinemez.');
    await repo.deleteCashEntry(g.id);
  });

  it('stok listesi: arama Türkçe, sıralama eksi/azalan/normal, pasif en altta; yazmalar haber verir, okuma vermez', async () => {
    const { repo } = await yeniDukkanRepo(ortam);
    let bildirim = 0;
    repo.subscribe(() => bildirim++);
    const normal = await repo.saveStockItem({ ...kart, name: 'Zincir', brand: 'ÇELİK', minQty: 0 });
    const azalan = await repo.saveStockItem({ ...kart, name: 'Balata', partCode: 'BL-9', minQty: 5 });
    const eksi = await repo.saveStockItem({ ...kart, name: 'Disk' });
    await repo.saveStockItem({ ...kart, name: 'Akü', active: false });
    await repo.addStockPurchase({ stockItemId: normal.id, qty: 2, unitCost: 0, payment: { mode: 'kasa', method: 'nakit' } }); // tutar 0: para hareketi yok
    await repo.adjustStock(azalan.id, 3, '');
    await repo.adjustStock(eksi.id, -1, 'Eksik');
    expect(bildirim).toBe(7);
    expect((await repo.listStock()).map((s) => [s.item.name, s.level])).toEqual([
      ['Disk', 'negative'],
      ['Balata', 'low'],
      ['Zincir', 'ok'],
      ['Akü', 'low'],
    ]);
    expect((await repo.listStock('çelik')).map((s) => s.item.id)).toEqual([normal.id]);
    expect((await repo.listStock(' bl-9 ')).map((s) => s.item.id)).toEqual([azalan.id]);
    expect(await repo.listStock('YOK')).toEqual([]);
    expect((await repo.getCashDay(bugun())).criticalStock).toBe(2); // Disk eksi, Balata azalan (Akü pasif)
    expect(bildirim).toBe(7);
  });

  it('beklenen nakit domain expectedCash ile aynı: çok günlü, kapatılmayan gün ve çoklu kapanış', async () => {
    const { repo, dukkanId } = await yeniDukkanRepo(ortam);
    const gunler = ['2019-06-03', '2019-06-04', '2019-06-05', '2019-06-06', '2019-06-07'];
    const ekle = (yon: 'giris' | 'cikis', tutar: number, yontem: string, gun: string, saat: string) =>
      ortam.q(`insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, tarih) values ($1, $2, $3, $4, 'diger', $5::timestamptz)`, [
        dukkanId,
        yon,
        tutar,
        yontem,
        `${gun}T${saat}Z`,
      ]);
    // Gün sınırı: 20:30Z (İstanbul 23:30) aynı gün, 21:30Z (İstanbul 00:30) ertesi gün
    await ekle('giris', 10000, 'nakit', gunler[0], '08:00:00');
    await ekle('cikis', 3000, 'nakit', gunler[0], '09:00:00');
    await ekle('giris', 5000, 'kart', gunler[0], '10:00:00');
    await ekle('giris', 700, 'nakit', gunler[0], '20:30:00');
    await ekle('giris', 900, 'nakit', gunler[0], '21:30:00'); // İstanbul'da 04'ü
    await ekle('giris', 400, 'nakit', gunler[1], '08:00:00');
    await ekle('cikis', 100, 'havale', gunler[1], '09:00:00');
    await ekle('giris', 250, 'nakit', gunler[2], '08:00:00'); // 05'i kapatılmayacak
    await ekle('cikis', 60, 'nakit', gunler[3], '08:00:00');
    await ekle('giris', 1000, 'nakit', gunler[4], '08:00:00');

    // Domain hesabı için her hareket İstanbul gününün öğlenine taşınır (dayKey yerel saatle çalışır)
    const hepsi = async () => {
      const satirlar = (await ortam.q(
        `select yon, tutar::int as tutar, yontem, istanbul_gunu(tarih)::text as gun from kasa_hareketleri where dukkan_id = $1`,
        [dukkanId],
      )) as { yon: 'giris' | 'cikis'; tutar: number; yontem: 'nakit' | 'kart' | 'havale'; gun: string }[];
      return satirlar.map((r) => {
        const [y, m, d] = r.gun.split('-').map(Number);
        return { direction: r.yon, amount: r.tutar, method: r.yontem, date: new Date(y, m - 1, d, 12).toISOString() };
      });
    };
    const kapanislar: { date: string; countedCash: number }[] = [];
    const karsilastir = async (gun: string) => {
      const beklenen = expectedCash(await hepsi(), kapanislar, gun);
      expect((await repo.getCashDay(gun)).expectedCash).toBe(beklenen);
      return beklenen;
    };
    expect(await karsilastir(gunler[0])).toBe(10000 - 3000 + 700); // 21:30Z hareketi ertesi günde
    expect(await karsilastir(gunler[1])).toBe(900 + 400); // önceki kapanış yok: yalnız o gün
    const k1 = await repo.closeDay({ date: gunler[0], countedCash: 7600, note: '' });
    expect(k1.expectedCash).toBe(7700);
    kapanislar.push({ date: gunler[0], countedCash: 7600 });
    expect(await karsilastir(gunler[1])).toBe(7600 + 900 + 400);
    const k2 = await repo.closeDay({ date: gunler[1], countedCash: 8900, note: '' });
    expect(k2.expectedCash).toBe(8900);
    kapanislar.push({ date: gunler[1], countedCash: 8900 });
    expect(await karsilastir(gunler[2])).toBe(8900 + 250);
    expect(await karsilastir(gunler[3])).toBe(8900 + 250 - 60); // 05 kapatılmadı, hareketi kaybolmaz
    expect(await karsilastir(gunler[4])).toBe(8900 + 250 - 60 + 1000);
    // Önceki bir günü sonradan kapatmak sonraki günleri etkiler; ikisi de aynı kuralla hesaplanır
    const k3 = await repo.closeDay({ date: gunler[3], countedCash: 9000, note: 'sayım' });
    expect(k3.expectedCash).toBe(8900 + 250 - 60);
    kapanislar.push({ date: gunler[3], countedCash: 9000 });
    expect(await karsilastir(gunler[4])).toBe(9000 + 1000);
    expect(await karsilastir(gunler[0])).toBe(7700); // geçmiş gün: kendinden önceki kapanış yok
    expect((await repo.getCashDay(gunler[3])).dayClose).toMatchObject({ date: gunler[3], countedCash: 9000, difference: 9000 - 9090, note: 'sayım' });
    expect(await repo.isDayClosed(gunler[3])).toBe(true);
    expect(await repo.isDayClosed(gunler[2])).toBe(false);
  });

  it('kasa günü: İstanbul 23:30 aynı günde, 00:30 ertesi günde; özet o günün hareketlerinden', async () => {
    const { repo, dukkanId } = await yeniDukkanRepo(ortam);
    const ekle = (tutar: number, an: string) =>
      ortam.q(`insert into kasa_hareketleri (dukkan_id, yon, tutar, yontem, kategori, tarih) values ($1, 'giris', $2, 'kart', 'diger', $3::timestamptz)`, [
        dukkanId,
        tutar,
        an,
      ]);
    await ekle(1111, '2019-08-14T20:30:00Z');
    await ekle(2222, '2019-08-14T21:30:00Z');
    const g14 = await repo.getCashDay('2019-08-14');
    const g15 = await repo.getCashDay('2019-08-15');
    expect(g14.entries.map((e) => e.entry.amount)).toEqual([1111]);
    expect(g15.entries.map((e) => e.entry.amount)).toEqual([2222]);
    expect(g14.summary).toMatchObject({ income: 1111, expense: 0, net: 1111 });
    expect(g14.summary.byMethod.kart.income).toBe(1111);
    expect(g15.date).toBe('2019-08-15');
  });
});

describe('Supabase repo: kasa yetkisiz çalışan (Plan 3)', () => {
  it('parçacı listesinde bakiye null gelir', async () => {
    const c = await yeniDukkanRepo(ortam, { rol: 'calisan', kasaGorur: false });
    await ortam.q(`insert into parcacilar (dukkan_id, ad) values ($1, 'Parçacı')`, [c.dukkanId]);
    const liste = await c.repo.listSuppliers();
    expect(liste).toHaveLength(1);
    expect(liste[0].balance).toBeNull();
  });
});
