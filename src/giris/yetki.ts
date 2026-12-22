/** Girişteki üyelikten arayüz yetkisi: rol, kasa görme, demo mu. Kural sunucuda; arayüz yalnız gizler. */
import { useOturum, type OturumDurumu } from './oturum';

export type Yetki = { rol: 'sahip' | 'calisan'; kasaGorur: boolean; demo: boolean };

export function yetkiHesapla(durum: OturumDurumu): Yetki {
  if (durum.tur === 'usta') {
    const { rol, kasaGorur } = durum.uyelik;
    return { rol, kasaGorur: rol === 'sahip' || kasaGorur, demo: false };
  }
  // Demo (cihaz içi veri): tek kullanıcı, her şeyi görür. Diğer durumlarda usta ekranları çizilmez.
  return { rol: 'sahip', kasaGorur: true, demo: durum.tur === 'demo' };
}

export function useYetki(): Yetki {
  return yetkiHesapla(useOturum());
}

export type MenuOgesi = { yol: string; etiket: string; ikon: string; esles: string[] };

/** kasa: kasa yetkisi ister · sahip: yalnız sahip (demoda yok) · bulut: talep/randevu, demoda yok · platform: yalnız wafmobil yöneticisi */
const MENU: (MenuOgesi & { kasa?: true; sahip?: true; bulut?: true; platform?: true })[] = [
  { yol: '/', etiket: 'Bugün', ikon: 'bugun', esles: ['/'] },
  { yol: '/talepler', etiket: 'Talepler', ikon: 'talep', esles: ['/talepler', '/talep'], bulut: true },
  { yol: '/randevular', etiket: 'Randevular', ikon: 'randevu', esles: ['/randevular'], bulut: true },
  { yol: '/is-emirleri', etiket: 'İş emirleri', ikon: 'is', esles: ['/is-emirleri', '/is-emri'] },
  { yol: '/musteriler', etiket: 'Müşteriler', ikon: 'musteri', esles: ['/musteriler', '/musteri'] },
  { yol: '/araclar', etiket: 'Araçlar', ikon: 'arac', esles: ['/araclar', '/arac'] },
  { yol: '/yaklasanlar', etiket: 'Yaklaşanlar', ikon: 'yaklasan', esles: ['/yaklasanlar'] },
  { yol: '/veresiye', etiket: 'Veresiye', ikon: 'veresiye', esles: ['/veresiye'] },
  { yol: '/dukkan/stok', etiket: 'Stok', ikon: 'stok', esles: ['/dukkan/stok'] },
  { yol: '/dukkan/parcacilar', etiket: 'Parçacılar', ikon: 'parcaci', esles: ['/dukkan/parcacilar', '/dukkan/parcaci'] },
  { yol: '/dukkan/kasa', etiket: 'Kasa', ikon: 'kasa', esles: ['/dukkan/kasa'], kasa: true },
  { yol: '/ayarlar', etiket: 'Ayarlar', ikon: 'ayar', esles: ['/ayarlar'] },
  { yol: '/ayarlar/calisanlar', etiket: 'Çalışanlar', ikon: 'calisan', esles: ['/ayarlar/calisanlar'], sahip: true },
  { yol: '/demo-talepleri', etiket: 'Demo talepleri', ikon: 'demo', esles: ['/demo-talepleri'], platform: true },
];

export function panelMenusu(y: Yetki, platformYoneticisi = false): MenuOgesi[] {
  return MENU.filter((o) => (!o.kasa || y.kasaGorur) && (!o.sahip || (y.rol === 'sahip' && !y.demo)) && (!o.bulut || !y.demo) && (!o.platform || platformYoneticisi)).map(
    ({ yol, etiket, ikon, esles }) => ({ yol, etiket, ikon, esles }),
  );
}
