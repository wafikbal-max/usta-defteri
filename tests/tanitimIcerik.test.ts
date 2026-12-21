import { describe, expect, it } from 'vitest';
import { ACILIS, GECIS, HIKAYE, KAPANIS, ORNEK_PANO, ORNEK_TEKLIF, OZELLIKLER, SSS } from '../src/tanitim/icerik';

const HAZIR = ['İş emri ve teklif', 'Link ile teklif onayı', 'Canlı takip linki', 'Talep ve randevu', 'Veresiye',
  'Kasa özeti', 'Stok ve parçacı', 'Fiş ve WhatsApp', 'Eski programdan aktarma', 'Çalışan ve yetki'];
const YAKINDA = ['Müşteri uygulaması', 'Kampanya ve puan', 'Bakım ve muayene hatırlatma', 'Ruhsattan araç kaydı'];

describe('tanıtım içeriği doğruluk kuralı', () => {
  it('hazır ve yakında listeleri spec ile aynı', () => {
    expect(OZELLIKLER.filter((o) => o.durum === 'yakinda').map((o) => o.baslik)).toEqual(YAKINDA);
    expect(OZELLIKLER.filter((o) => o.durum === 'hazir').map((o) => o.baslik)).toEqual(HAZIR);
  });

  it('hazır metinlerde yakında özelliği yok', () => {
    const metinler = [
      ...OZELLIKLER.filter((o) => o.durum === 'hazir').flatMap((o) => [o.baslik, o.metin]),
      ...HIKAYE.flatMap((a) => [a.usta, a.musteri]),
    ];
    for (const m of metinler) expect(m).not.toMatch(/bildirim|puan|kampanya|ruhsat/i);
  });

  it('iddia yok (yüzde, "+" sayılar, yıldız)', () => {
    const hepsi = [
      ...OZELLIKLER.flatMap((o) => [o.baslik, o.metin]),
      ...HIKAYE.flatMap((a) => [a.adim, a.usta, a.musteri]),
      ...ACILIS.baslik, ACILIS.metin, ACILIS.not,
      GECIS.baslik, GECIS.metin, ...GECIS.adimlar.flatMap((a) => [a.baslik, a.metin]),
      ...SSS.flatMap((s) => [s.soru, s.cevap]),
      KAPANIS.baslik, KAPANIS.iletisimsizBaslik,
    ].join(' ');
    expect(hepsi).not.toMatch(/%\s?\d|\d\s?%|\d+\s?\+|yıldız/);
    // süre ya da hız sözü yok (dayanağı yok)
    expect(hepsi).not.toMatch(/yarım saat|dakikada|dakika içinde|tek dokunuş/i);
  });

  it('gerçek davranış: müşteri kalem seçemez, onay sonrası durum Serviste', () => {
    const metinler = [...OZELLIKLER.map((o) => o.metin), ...HIKAYE.flatMap((a) => [a.usta, a.musteri])].join(' ');
    expect(metinler).not.toMatch(/kalem kalem onay|istediğini onaylar|yeşile döner|Tamirde/i);
    expect(HIKAYE.find((a) => a.adim === 'Onay')?.usta).toMatch(/Serviste/);
  });

  it('hikâye altı adım, doğru sırada', () => {
    expect(HIKAYE.map((a) => a.adim)).toEqual(['Kabul', 'Teklif', 'Onay', 'Tamir', 'Hazır', 'Tahsilat']);
  });

  it('örnek teklif kuruş ve tam sayı', () => {
    expect(ORNEK_TEKLIF.length).toBeGreaterThanOrEqual(3);
    for (const k of ORNEK_TEKLIF) {
      expect(Number.isInteger(k.unitPrice)).toBe(true);
      expect(k.unitPrice).toBeGreaterThan(0);
    }
  });

  it('panodaki örnek kasa tutarlı', () => {
    const { giren, cikan, kalan } = ORNEK_PANO.kasa;
    expect(kalan).toBe(giren - cikan);
  });

  it('SSS beş soru', () => {
    expect(SSS).toHaveLength(5);
  });
});
