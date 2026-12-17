import { describe, expect, it } from 'vitest';
import {
  ayEkle,
  bakimDurumu,
  bakimGirdisiHatasi,
  gecerliTarih,
  hatirlatmaMesaji,
  sonBakimlar,
  sonrakiBakim,
  tahminiKm,
  yaklasanlariKur,
  type Bakim,
  type YaklasanKaynagi,
} from '../src/domain/bakim';

const BUGUN = '2026-12-17';

function bakim(p: Partial<Bakim>): Bakim {
  return {
    id: p.id ?? 'b1',
    shopId: 's',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    aracId: 'a1',
    tur: 'yag',
    yapilanTarih: '2026-01-01',
    ...p,
  };
}

function kaynak(p: Partial<YaklasanKaynagi> = {}): YaklasanKaynagi {
  return {
    arac: { id: 'a1', plate: '42TST001', brand: 'Örnek', model: 'Model' },
    sahip: { id: 'm1', name: 'Deneme Müşteri', phone: '905550000001', whatsappConsent: true },
    bakimlar: [],
    kmNoktalari: [],
    hatirlatmalar: [],
    ...p,
  };
}

describe('ayEkle', () => {
  it('ay ekler, ay sonunu taşırmaz', () => {
    expect(ayEkle('2026-01-15', 12)).toBe('2027-01-15');
    expect(ayEkle('2026-01-31', 1)).toBe('2026-02-28');
    expect(ayEkle('2027-12-31', 2)).toBe('2028-02-29');
  });
});

describe('sonrakiBakim', () => {
  it('yağ: 10.000 km ve 12 ay', () => {
    expect(sonrakiBakim('yag', '2026-03-10', 85000)).toEqual({ sonrakiKm: 95000, sonrakiTarih: '2027-03-10' });
  });
  it('km bilinmiyorsa yalnız tarih', () => {
    expect(sonrakiBakim('yag', '2026-03-10')).toEqual({ sonrakiKm: undefined, sonrakiTarih: '2027-03-10' });
  });
  it('fren hidroliği yalnız tarihe bağlı, diğer hiçbirine', () => {
    expect(sonrakiBakim('fren_hidroligi', '2026-03-10', 50000)).toEqual({ sonrakiKm: undefined, sonrakiTarih: '2028-03-10' });
    expect(sonrakiBakim('diger', '2026-03-10', 50000)).toEqual({ sonrakiKm: undefined, sonrakiTarih: undefined });
  });
});

describe('tahminiKm', () => {
  it('okuma yoksa null, tek okumada o km', () => {
    expect(tahminiKm([], BUGUN)).toBeNull();
    expect(tahminiKm([{ tarih: '2026-06-01', km: 50000 }], BUGUN)).toBe(50000);
  });
  it('günlük ortalamayla bugüne taşır', () => {
    // 100 günde 3.000 km → günde 30 km; son okumadan 100 gün sonra +3.000
    expect(tahminiKm([{ tarih: '2026-05-01', km: 50000 }, { tarih: '2026-08-09', km: 53000 }], '2026-11-17')).toBe(56000);
  });
  it('alt sınır: tarihsiz araç km\'si tahminin altına inmez, tek başına da yeter', () => {
    expect(tahminiKm([], BUGUN, 70000)).toBe(70000);
    expect(tahminiKm([{ tarih: '2026-12-01', km: 50000 }], BUGUN, 70000)).toBe(70000);
    // Alt sınır eğime katılmaz: 100 günde 3.000 km, +100 gün → 56.000
    expect(tahminiKm([{ tarih: '2026-05-01', km: 50000 }, { tarih: '2026-08-09', km: 53000 }], '2026-11-17', 54000)).toBe(56000);
  });
  it('30 günden kısa aralıkta son okuma; km geri gitmez (en yüksek okuma)', () => {
    expect(tahminiKm([{ tarih: '2026-12-01', km: 50000 }, { tarih: '2026-12-10', km: 51000 }], BUGUN)).toBe(51000);
    expect(tahminiKm([{ tarih: '2026-01-01', km: 60000 }, { tarih: '2026-06-01', km: 50000 }], BUGUN)).toBe(60000);
  });
});

describe('sonBakimlar', () => {
  it('her türün en yenisi, diğer adına göre ayrı', () => {
    const list = sonBakimlar([
      bakim({ id: 'eski', yapilanTarih: '2025-01-01' }),
      bakim({ id: 'yeni', yapilanTarih: '2026-01-01' }),
      bakim({ id: 't', tur: 'triger' }),
      bakim({ id: 'd1', tur: 'diger', ad: 'Debriyaj' }),
      bakim({ id: 'd2', tur: 'diger', ad: 'Balata' }),
    ]);
    expect(list.map((b) => b.id).sort()).toEqual(['d1', 'd2', 't', 'yeni']);
  });
});

describe('bakimDurumu', () => {
  it('tarih geçmişse gecti, 30 gün içindeyse yaklasti', () => {
    expect(bakimDurumu({ sonrakiTarih: '2026-12-01' }, null, BUGUN)).toMatchObject({ durum: 'gecti', kalanGun: -16 });
    expect(bakimDurumu({ sonrakiTarih: '2027-01-10' }, null, BUGUN)).toMatchObject({ durum: 'yaklasti', kalanGun: 24 });
    expect(bakimDurumu({ sonrakiTarih: '2027-06-10' }, null, BUGUN).durum).toBe('tamam');
  });
  it('km ve tarihten önce geleni geçerli', () => {
    expect(bakimDurumu({ sonrakiTarih: '2027-06-10', sonrakiKm: 95000 }, 94500, BUGUN)).toMatchObject({ durum: 'yaklasti', kalanKm: 500 });
    expect(bakimDurumu({ sonrakiTarih: '2027-06-10', sonrakiKm: 95000 }, 96000, BUGUN).durum).toBe('gecti');
  });
  it('km bilinmiyorsa yalnız tarihe bakar; hiçbiri yoksa yok', () => {
    expect(bakimDurumu({ sonrakiKm: 95000 }, null, BUGUN).durum).toBe('yok');
    expect(bakimDurumu({}, 1000, BUGUN).durum).toBe('yok');
  });
});

describe('yaklasanlariKur', () => {
  it('geçmiş ve yaklaşan belgeler; uzaktaki ve boş olan yok', () => {
    const s = yaklasanlariKur(
      [kaynak({ arac: { id: 'a1', plate: '42TST001', brand: 'Örnek', model: 'Model', inspectionUntil: '2026-12-01', insuranceUntil: '2027-01-05', cascoUntil: '2027-08-01' } })],
      BUGUN,
    );
    expect(s.map((x) => [x.konu, x.durum])).toEqual([
      ['muayene', 'gecti'],
      ['sigorta', 'yaklasti'],
    ]);
    expect(s[0].hedef).toBe('2026-12-01');
  });

  it('bakım tahmini km ile yaklaşır; hedef bakım kaydının id\'si', () => {
    const s = yaklasanlariKur(
      [
        kaynak({
          bakimlar: [bakim({ id: 'y1', yapilanKm: 85000, sonrakiKm: 95000, sonrakiTarih: '2027-06-01' })],
          kmNoktalari: [{ tarih: '2026-12-10', km: 94300 }],
        }),
      ],
      BUGUN,
    );
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ konu: 'bakim:yag', hedef: 'y1', durum: 'yaklasti', kalanKm: 700, konuAdi: 'Yağ ve yağ filtresi' });
  });

  it('yalnız aynı dönemin hatırlatması sayılır', () => {
    const arac = { id: 'a1', plate: '42TST001', brand: 'Örnek', model: 'Model', inspectionUntil: '2026-12-20' };
    const s = yaklasanlariKur(
      [
        kaynak({
          arac,
          hatirlatmalar: [
            { konu: 'muayene', hedef: '2024-12-20', createdAt: '2024-12-01T10:00:00Z' },
            { konu: 'muayene', hedef: '2026-12-20', createdAt: '2026-12-10T10:00:00Z' },
          ],
        }),
        kaynak({ arac: { ...arac, id: 'a2', plate: '42TST002' }, hatirlatmalar: [{ konu: 'muayene', hedef: '2024-12-20', createdAt: '2024-12-01T10:00:00Z' }] }),
      ],
      BUGUN,
    );
    expect(s.find((x) => x.aracId === 'a1')?.hatirlatildi).toBe('2026-12-10T10:00:00Z');
    expect(s.find((x) => x.aracId === 'a2')?.hatirlatildi).toBeNull();
  });

  it('önce geçenler, sonra en yakını', () => {
    const s = yaklasanlariKur(
      [
        kaynak({ arac: { id: 'a1', plate: '42TST001', brand: '', model: '', inspectionUntil: '2027-01-10' } }),
        kaynak({ arac: { id: 'a2', plate: '42TST002', brand: '', model: '', inspectionUntil: '2026-12-20' } }),
        kaynak({ arac: { id: 'a3', plate: '42TST003', brand: '', model: '', inspectionUntil: '2026-11-01' } }),
      ],
      BUGUN,
    );
    expect(s.map((x) => x.aracId)).toEqual(['a3', 'a2', 'a1']);
  });
});

describe('hatirlatmaMesaji', () => {
  it('belge için bitiş tarihli metin', () => {
    const [s] = yaklasanlariKur([kaynak({ arac: { id: 'a1', plate: '42TST001', brand: '', model: '', inspectionUntil: '2027-01-05' } })], BUGUN);
    expect(hatirlatmaMesaji(s, 'Örnek Servis')).toBe(
      'Merhaba Deneme Müşteri, 42 TST 001 plakalı aracınızın muayene süresi 05.01.2027 tarihinde bitiyor. Randevu için bize yazabilirsiniz.\nÖrnek Servis',
    );
  });
  it('bakım için geçti metni', () => {
    const [s] = yaklasanlariKur([kaynak({ bakimlar: [bakim({ sonrakiTarih: '2026-12-01' })] })], BUGUN);
    expect(hatirlatmaMesaji(s, '')).toBe(
      'Merhaba Deneme Müşteri, 42 TST 001 plakalı aracınızın yağ ve yağ filtresi bakım zamanı geçti. Randevu için bize yazabilirsiniz.',
    );
  });
});

describe('bakimGirdisiHatasi', () => {
  const g = { aracId: 'a1', yapilanTarih: '2026-12-01', yapilanKm: 85000, kalemler: [{ tur: 'yag' as const, sonrakiKm: 95000, sonrakiTarih: '2027-12-01' }] };
  it('doğru girdi', () => expect(bakimGirdisiHatasi(g, BUGUN)).toBeNull());
  it('taşan takvim tarihi ve uzun ad reddedilir', () => {
    expect(gecerliTarih('2026-02-31')).toBe(false);
    expect(gecerliTarih('2028-02-29')).toBe(true);
    expect(bakimGirdisiHatasi({ ...g, yapilanTarih: '2026-02-31' }, BUGUN)).toMatch(/tarihi hatalı/);
    expect(bakimGirdisiHatasi({ ...g, kalemler: [{ tur: 'yag', sonrakiTarih: '2027-02-30' }] }, BUGUN)).toMatch(/tarihi/);
    expect(bakimGirdisiHatasi({ ...g, kalemler: [{ tur: 'diger', ad: 'x'.repeat(81) }] }, BUGUN)).toMatch(/80/);
  });
  it('kalemsiz, ileri tarih, eksi km', () => {
    expect(bakimGirdisiHatasi({ ...g, kalemler: [] }, BUGUN)).toMatch(/kalem/);
    expect(bakimGirdisiHatasi({ ...g, yapilanTarih: '2027-01-01' }, BUGUN)).toMatch(/ileri/);
    expect(bakimGirdisiHatasi({ ...g, yapilanKm: -5 }, BUGUN)).toMatch(/Km/);
  });
  it('sonraki km/tarih yapılandan büyük olmalı; diğerin adı zorunlu', () => {
    expect(bakimGirdisiHatasi({ ...g, kalemler: [{ tur: 'yag', sonrakiKm: 80000 }] }, BUGUN)).toMatch(/km/);
    expect(bakimGirdisiHatasi({ ...g, kalemler: [{ tur: 'yag', sonrakiTarih: '2026-11-01' }] }, BUGUN)).toMatch(/tarihi/);
    expect(bakimGirdisiHatasi({ ...g, kalemler: [{ tur: 'diger', ad: ' ' }] }, BUGUN)).toMatch(/adını/);
  });
});
