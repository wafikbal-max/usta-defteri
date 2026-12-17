// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { panelMenusu, yetkiHesapla, type Yetki } from '../src/giris/yetki';
import { OturumTestSaglayici, type OturumBaglami } from '../src/giris/oturum';
import { ProfitRow } from '../src/screens/workOrders/ProfitRow';
import { ShopLayout } from '../src/screens/shop/ShopLayout';
import { ItemSheet } from '../src/screens/workOrders/ItemSheet';
import { FeedbackProvider } from '../src/ui/feedback';

afterEach(cleanup);

const calisan: Yetki = { rol: 'calisan', kasaGorur: false, demo: false };

describe('panelMenusu', () => {
  it('kasa yetkisiz çalışan: Kasa ve Çalışanlar yok, Bugün ilk sırada', () => {
    const m = panelMenusu(calisan).map((o) => o.etiket);
    expect(m[0]).toBe('Bugün');
    expect(m).not.toContain('Kasa');
    expect(m).not.toContain('Çalışanlar');
  });
  it('kasa yetkili çalışan: Kasa var, Çalışanlar yok', () => {
    const m = panelMenusu({ rol: 'calisan', kasaGorur: true, demo: false }).map((o) => o.etiket);
    expect(m).toContain('Kasa');
    expect(m).not.toContain('Çalışanlar');
  });
  it('demo: Talepler ve Randevular yok', () => {
    const m = panelMenusu({ rol: 'sahip', kasaGorur: true, demo: true }).map((o) => o.etiket);
    expect(m).not.toContain('Talepler');
    expect(m).not.toContain('Randevular');
  });
  it('talep menüsü /talep/:id sayfasında da seçili sayılır', () => {
    const t = panelMenusu(calisan).find((o) => o.yol === '/talepler');
    expect(t?.esles).toEqual(['/talepler', '/talep']);
  });
  it('demo sahip: Çalışanlar yok', () => {
    expect(panelMenusu({ rol: 'sahip', kasaGorur: true, demo: true }).map((o) => o.etiket)).not.toContain('Çalışanlar');
  });
  it('sahip: on üç öğe, verilen sırada (Talepler 2., Randevular 3.)', () => {
    expect(panelMenusu({ rol: 'sahip', kasaGorur: true, demo: false }).map((o) => [o.etiket, o.yol])).toEqual([
      ['Bugün', '/'],
      ['Talepler', '/talepler'],
      ['Randevular', '/randevular'],
      ['İş emirleri', '/is-emirleri'],
      ['Müşteriler', '/musteriler'],
      ['Araçlar', '/araclar'],
      ['Yaklaşanlar', '/yaklasanlar'],
      ['Veresiye', '/veresiye'],
      ['Stok', '/dukkan/stok'],
      ['Parçacılar', '/dukkan/parcacilar'],
      ['Kasa', '/dukkan/kasa'],
      ['Ayarlar', '/ayarlar'],
      ['Çalışanlar', '/ayarlar/calisanlar'],
    ]);
  });
});

describe('yetkiHesapla', () => {
  it('demo → sahip, kasa görür', () => {
    expect(yetkiHesapla({ tur: 'demo' })).toEqual({ rol: 'sahip', kasaGorur: true, demo: true });
  });
  it('sahip her zaman kasa görür', () => {
    const u = { dukkanId: 'd', dukkanAdi: 'D', rol: 'sahip' as const, kasaGorur: false };
    expect(yetkiHesapla({ tur: 'usta', uyelik: u })).toEqual({ rol: 'sahip', kasaGorur: true, demo: false });
  });
  it('çalışan üyelikteki kasaGorur değerini alır', () => {
    const u = { dukkanId: 'd', dukkanAdi: 'D', rol: 'calisan' as const, kasaGorur: false };
    expect(yetkiHesapla({ tur: 'usta', uyelik: u })).toEqual(calisan);
  });
});

function sarmala(kasaGorur: boolean, cocuk: ReactNode) {
  const baglam: OturumBaglami = {
    tur: 'usta',
    uyelik: { dukkanId: 'd', dukkanAdi: 'D', rol: 'calisan', kasaGorur },
    uyelikler: [],
    cikis: async () => {},
    dukkanSec: () => {},
    dukkanDegistir: () => {},
    yeniden: async () => {},
  };
  return createElement(MemoryRouter, null, createElement(OturumTestSaglayici, { value: baglam }, cocuk));
}

const kar = { revenue: 100, cost: 50, profit: 50, unknownCostCount: 0 } as never;

describe('kasa yetkisiz çalışanda gizlenenler', () => {
  it('kâr satırı çizilmez', () => {
    render(sarmala(false, createElement(ProfitRow, { profit: kar })));
    expect(screen.queryByText('Kâr (KDV hariç)')).toBeNull();
  });
  it('kasa yetkilide kâr satırı var', () => {
    render(sarmala(true, createElement(ProfitRow, { profit: kar })));
    expect(screen.queryByText('Kâr (KDV hariç)')).not.toBeNull();
  });
  it('Dükkan alt sekmelerinde Kasa yok', () => {
    render(sarmala(false, createElement(ShopLayout, null, 'içerik')));
    expect(screen.queryByText('Kasa')).toBeNull();
    expect(screen.queryByText('Stok')).not.toBeNull();
  });
});

describe('ItemSheet: dışarıdan parça', () => {
  const kalem = {
    id: 'k1', shopId: 's', createdAt: '', updatedAt: '', workOrderId: 'w1', type: 'parca', description: 'Ayna',
    qty: 1, unitPrice: 50000, vatRate: 20, approved: true, source: 'disaridan',
  } as never;
  const ciz = (kasaGorur: boolean) =>
    render(sarmala(kasaGorur, createElement(FeedbackProvider, null, createElement(ItemSheet, { open: true, onClose: () => {}, workOrderId: 'w1', item: kalem }))));

  it('kasa yetkisiz çalışanda alış fiyatı alanı yok, not var', () => {
    ciz(false);
    expect(screen.queryByText(/Kaça aldınız/)).toBeNull();
    expect(screen.queryByText('Alış fiyatını dükkân sahibi girecek.')).not.toBeNull();
  });
  it('kasa yetkilide alış fiyatı alanı var', () => {
    ciz(true);
    expect(screen.queryByText(/Kaça aldınız/)).not.toBeNull();
  });
});
