/** TalepRepo'nun Supabase uygulaması, gerçek SQL'e (PGlite) karşı; Storage sahte. */
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { RepoError } from '../src/data/types';
import { createTalepRepo, type DepolamaIstemcisi, type HazirMedya } from '../src/data/supabase/talep';
import { ortamKur, yeniDukkanRepo, type Ortam } from './destek/pgliteRepo';

let o: Ortam;
beforeAll(async () => {
  o = await ortamKur();
}, 60_000);

/** Sahte depolama: yüklenen ve silinen yolları tutar; storage.objects'e de satır yazar (politika testi SQL tarafında) */
function sahteDepolama() {
  const yuklenen: string[] = [];
  const silinen: string[] = [];
  const d: DepolamaIstemcisi = {
    async yukle(yol) {
      yuklenen.push(yol);
    },
    async sil(yol) {
      silinen.push(yol);
    },
    async imzaliAdresler(yollar) {
      return Object.fromEntries(yollar.map((y) => [y, `https://imzali.test/${y}`]));
    },
  };
  return { d, yuklenen, silinen };
}

const fotoHazirla = async (): Promise<HazirMedya> => ({ tur: 'foto', veri: new Blob(['x']), icerikTuru: 'image/jpeg', uzanti: 'jpg' });

async function kurulum() {
  const { rpc, dukkanId, repo } = await yeniDukkanRepo(o);
  await o.q('insert into dukkan_ayarlari (dukkan_id, randevu_sabah_kapasite, randevu_ogle_kapasite) values ($1, 1, 1) on conflict (dukkan_id) do update set randevu_sabah_kapasite = 1, randevu_ogle_kapasite = 1', [dukkanId]);
  const arac = await repo.createVehicle({
    plate: '42 TST 042',
    brand: 'Fiat',
    model: 'Egea',
    owner: { create: { name: 'Deneme Müşteri', phone: '0555 000 00 42', whatsappConsent: true } },
  });
  const depo = sahteDepolama();
  const t = createTalepRepo(rpc, depo.d, dukkanId, fotoHazirla);
  return { t, depo, rpc, dukkanId, aracId: arac.id, musteriId: arac.currentOwnerId };
}

/** Önümüzdeki ilk iş günü (Pazartesi–Cumartesi) */
function isGunu(): string {
  const d = new Date();
  do d.setDate(d.getDate() + 1);
  while (d.getDay() === 0);
  return d.toISOString().slice(0, 10);
}

describe('TalepRepo (Supabase, PGlite)', () => {
  it('telefonla gelen talep → liste → cevap → detay → iş emri', async () => {
    const { t, aracId, musteriId } = await kurulum();
    const id = await t.talepAcDukkan({ musteriId, aracId, tur: 'ariza', aciklama: '  Frenden ses  ' });
    const liste = await t.talepleriListele({ limit: 50, offset: 0, durum: 'acik' });
    expect(liste).toHaveLength(1);
    expect(liste[0].talep).toMatchObject({ id, aciklama: 'Frenden ses', kaynak: 'dukkan', durum: 'yeni' });
    expect(liste[0].arac?.plaka).toBe('42TST042');

    await t.talepCevapla(id, { tur: 'net', tutar: 120000, not: 'Balata değişecek' });
    const d = await t.talepDetayi(id);
    expect(d?.cevaplar).toHaveLength(1);
    expect(d?.cevaplar[0]).toMatchObject({ tur: 'net', tutar: 120000, not: 'Balata değişecek' });
    expect((await t.talepSayilari()).yeni).toBe(0);

    const ie = await t.talepIsEmrineCevir(id, 85000);
    expect(ie).toMatch(/^[0-9a-f-]{36}$/);
    expect((await t.talepDetayi(id))?.talep.durum).toBe('is_emrine_dondu');
  });

  it('beşinci fotoğraf reddedilir ve yüklenen dosya silinir', async () => {
    const { t, depo, aracId, musteriId } = await kurulum();
    const id = await t.talepAcDukkan({ musteriId, aracId, tur: 'ariza', aciklama: 'Fotoğraflı' });
    const dosya = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    for (let i = 0; i < 4; i++) await t.medyaYukle(id, dosya);
    await expect(t.medyaYukle(id, dosya)).rejects.toThrow('En çok 4 fotoğraf ve 1 video eklenebilir.');
    expect(depo.yuklenen).toHaveLength(5);
    expect(depo.silinen).toEqual([depo.yuklenen[4]]);
    const d = await t.talepDetayi(id);
    expect(d?.medya).toHaveLength(4);
    const adresler = await t.medyaAdresleri(d!.medya.map((m) => m.yol));
    expect(Object.keys(adresler)).toHaveLength(4);
  });

  it('kayıt yanıtı bağlantı hatasıyla kaybolursa dosya silinmez', async () => {
    const { t: hazir, rpc, dukkanId, aracId, musteriId } = await kurulum();
    const id = await hazir.talepAcDukkan({ musteriId, aracId, tur: 'ariza', aciklama: 'Bağlantı koptu' });
    // Sunucu kaydı yazar ama yanıt istemciye ulaşmaz
    const kopuk = {
      async cagir<T>(f: string, a?: Record<string, unknown>): Promise<T> {
        const r = await rpc.cagir<T>(f, a);
        if (f === 'talep_medya_ekle') throw new RepoError('Bağlantı yok. İnternet gelince tekrar deneyin.');
        return r;
      },
    };
    const depo = sahteDepolama();
    const t = createTalepRepo(kopuk, depo.d, dukkanId, fotoHazirla);
    await expect(t.medyaYukle(id, new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).rejects.toThrow('Bağlantı yok');
    expect(depo.silinen).toEqual([]);
    expect((await hazir.talepDetayi(id))?.medya).toHaveLength(1);
  });

  it('usta adına randevu: kapasite dolunca Türkçe hata; doluluk ve liste', async () => {
    const { t, aracId, musteriId } = await kurulum();
    const g = isGunu();
    const r = await t.randevuOlusturDukkan({ musteriId, aracId, gun: g, aralik: 'sabah', not: 'Bakım' });
    expect(r).toBeTruthy();
    await expect(t.randevuOlusturDukkan({ musteriId, aracId, gun: g, aralik: 'sabah' })).rejects.toThrow('Bu gün ve saat aralığı dolu.');
    const doluluk = await t.randevuDoluluk(g, g);
    expect(doluluk.find((x) => x.aralik === 'sabah')?.dolu).toBe(true);
    expect(doluluk.find((x) => x.aralik === 'ogle')?.dolu).toBe(false);
    const liste = await t.randevulariListele(g, g);
    expect(liste).toHaveLength(1);
    expect(liste[0].randevu).toMatchObject({ id: r, durum: 'onaylandi', aralik: 'sabah', not: 'Bakım' });
  });

  it('randevu ayarlarını sahip okur ve yazar', async () => {
    const { t } = await kurulum();
    await t.randevuAyarlariniGuncelle({ sabahKapasite: 3, ogleKapasite: 2, kapaliGunler: [0, 6], kapaliTarihler: [] });
    expect(await t.randevuAyarlari()).toEqual({ sabahKapasite: 3, ogleKapasite: 2, kapaliGunler: [0, 6], kapaliTarihler: [] });
  });

  it('boş mesaj ve hatalı cevap sunucuya gitmeden reddedilir', async () => {
    const { t } = await kurulum();
    const sahteId = randomUUID();
    await expect(t.talepMesajYaz(sahteId, '   ')).rejects.toThrow('Mesaj metni boş olamaz.');
    await expect(t.talepCevapla(sahteId, { tur: 'yaklasik', altTutar: 5, ustTutar: 4 })).rejects.toThrow('Alt fiyat üst fiyattan küçük olmalı.');
  });
});
