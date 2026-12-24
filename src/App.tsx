import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { CreditScreen } from './screens/credit/CreditScreen';
import { ReceiptScreen } from './screens/receipt/ReceiptScreen';
import { SettingsScreen } from './screens/settings/SettingsScreen';
import { CashScreen } from './screens/shop/CashScreen';
import { StockDetailScreen } from './screens/shop/StockDetailScreen';
import { StockScreen } from './screens/shop/StockScreen';
import { SupplierDetailScreen } from './screens/shop/SupplierDetailScreen';
import { SuppliersScreen } from './screens/shop/SuppliersScreen';
import { TrackingScreen } from './screens/tracking/TrackingScreen';
import { VehicleDetailScreen } from './screens/vehicles/VehicleDetailScreen';
import { VehiclesScreen } from './screens/vehicles/VehiclesScreen';
import { WorkOrderDetailScreen } from './screens/workOrders/WorkOrderDetailScreen';
import { WorkOrdersScreen } from './screens/workOrders/WorkOrdersScreen';
import { CalisanKatil } from './giris/CalisanKatil';
import { DukkanSec } from './giris/DukkanSec';
import { CalisanlarSayfasi } from './panel/CalisanlarSayfasi';
import { GirissizEkran } from './giris/GirissizEkran';
import { MusteriBekleme } from './giris/MusteriBekleme';
import { UcretsizDene } from './giris/UcretsizDene';
import { OturumSaglayici, useOturum } from './giris/oturum';
import { GirisAnimasyonu } from './giris/GirisAnimasyonu';
import { useGenisEkran } from './hooks/useGenisEkran';
import { IsEmirleriSayfasi } from './panel/IsEmirleriSayfasi';
import { MusterilerSayfasi } from './panel/MusterilerSayfasi';
import { EskiKayitAktarma } from './panel/EskiKayitAktarma';
import { AraclarSayfasi } from './panel/AraclarSayfasi';
import { MusteriDetaySayfasi } from './panel/MusteriDetaySayfasi';
import { TaleplerSayfasi } from './panel/TaleplerSayfasi';
import { DemoTalepleriSayfasi } from './panel/DemoTalepleriSayfasi';
import { TalepDetaySayfasi } from './panel/TalepDetaySayfasi';
import { RandevularSayfasi } from './panel/RandevularSayfasi';
import { RandevuAyarlariSayfasi } from './panel/RandevuAyarlariSayfasi';
import { DavetDugmesi } from './panel/DavetSheet';
import { PanelKabugu } from './panel/PanelKabugu';
import { BugunSayfasi } from './panel/BugunSayfasi';
import { RozetSaglayici, useRozetSorgusu, type Rozetler } from './panel/rozetler';
import type { ReactNode } from 'react';
import { FeedbackProvider } from './ui/feedback';
import { TabBar } from './ui/Layout';
import { DenemeSeridi } from './ui/DenemeSeridi';
import { YaklasanlarSayfasi } from './screens/yaklasanlar/YaklasanlarSayfasi';
import s from './App.module.css';

const GizlilikSayfasi = lazy(() => import('./tanitim/GizlilikSayfasi'));

export function App() {
  return (
    <BrowserRouter>
      <FeedbackProvider>
        <OturumSaglayici>
        {/* Telefon uygulaması soğuk açılışında bir kez: uygulama altta yüklenirken giriş videosu */}
        <GirisAnimasyonu />
        <Routes>
          {/* Girişsiz açılan sayfa: müşterinin takip bağlantısı */}
          <Route path="/takip/:token" element={<TrackingScreen />} />
          {/* Girişsiz: çalışan davet koduyla katılır */}
          <Route path="/calisan-katil" element={<CalisanKatil />} />
          {/* Girişsiz (yalnız web): 14 günlük ücretsiz deneme */}
          <Route path="/ucretsiz-dene" element={<UcretsizDene />} />
          {/* Girişsiz: demo formu ve deneme kaydının gizlilik metni */}
          <Route path="/gizlilik" element={<Suspense fallback={<div />}><GizlilikSayfasi /></Suspense>} />

          {/* Diğer her şey oturum durumuna göre: demo/usta → uygulama, değilse giriş ekranları */}
          <Route element={<OturumKapisi />}>
          <Route path="/is-emri/:id/fis" element={<ReceiptScreen />} />

          {/* Usta uygulaması: geniş ekranda panel (sol menü), dar ekranda alt sekme çubuklu kabuk */}
          <Route element={<Kabuk />}>
            <Route path="/" element={<GenisDar genis={<BugunSayfasi />} dar={<VehiclesScreen />} />} />
            <Route path="/arac/:id" element={<VehicleDetailScreen />} />
            <Route path="/is-emirleri" element={<GenisDar genis={<IsEmirleriSayfasi />} dar={<WorkOrdersScreen />} />} />
            <Route path="/is-emri/:id" element={<WorkOrderDetailScreen />} />
            <Route path="/talepler" element={<TaleplerSayfasi />} />
            <Route path="/talep/:id" element={<TalepDetaySayfasi />} />
            <Route path="/randevular" element={<RandevularSayfasi />} />
            <Route path="/ayarlar/randevu" element={<RandevuAyarlariSayfasi />} />
            <Route path="/musteriler" element={<MusterilerSayfasi />} />
            <Route path="/musteriler/aktar" element={<EskiKayitAktarma />} />
            <Route path="/musteri/:id" element={<MusteriDetaySayfasi davetDugmesi={(d) => <DavetDugmesi customer={d.customer} />} />} />
            <Route path="/araclar" element={<GenisDar genis={<AraclarSayfasi />} dar={<VehiclesScreen />} />} />
            <Route path="/yaklasanlar" element={<YaklasanlarSayfasi />} />
            <Route path="/veresiye" element={<CreditScreen />} />
            <Route path="/dukkan" element={<Navigate to="/dukkan/kasa" replace />} />
            <Route path="/dukkan/kasa" element={<CashScreen />} />
            <Route path="/dukkan/stok" element={<StockScreen />} />
            <Route path="/dukkan/stok/:id" element={<StockDetailScreen />} />
            <Route path="/dukkan/parcacilar" element={<SuppliersScreen />} />
            <Route path="/dukkan/parcaci/:id" element={<SupplierDetailScreen />} />
            <Route path="/ayarlar" element={<SettingsScreen />} />
            <Route path="/ayarlar/calisanlar" element={<CalisanlarSayfasi />} />
            <Route path="/demo-talepleri" element={<DemoTalepleriSayfasi />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
          </Route>
        </Routes>
        </OturumSaglayici>
      </FeedbackProvider>
    </BrowserRouter>
  );
}

/** Oturum durumuna göre ekranı seçer. Usta ekranları yalnız repo bağlandıktan sonra çizilir. */
function OturumKapisi() {
  const oturum = useOturum();
  switch (oturum.tur) {
    case 'demo':
    case 'usta':
      return <Outlet />;
    case 'yukleniyor':
      return <p className={s.bekle}>Yükleniyor…</p>;
    case 'dukkan_sec':
      return <DukkanSec uyelikler={oturum.uyelikler} />;
    case 'musteri':
      return <MusteriBekleme kayitlar={oturum.kayitlar} />;
    case 'girissiz':
      return <GirissizEkran uyari={oturum.uyari} oturumVar={oturum.oturumVar} />;
  }
}

/** Ekran genişliğine göre kabuk: web'de ≥1024 px panel, değilse telefon kabuğu */
function Kabuk() {
  const genis = useGenisEkran();
  const r = useRozetSorgusu();
  return (
    <RozetSaglayici deger={r}>
      <DenemeSeridi />
      {genis ? <PanelKabugu rozetler={{ '/is-emirleri': r.isEmirleri, '/talepler': r.talepler, '/randevular': r.randevular }} /> : <AppShell rozetler={r} />}
    </RozetSaglayici>
  );
}

/** Aynı yolda geniş ekranda panel sayfası, dar ekranda telefon ekranı */
function GenisDar({ genis, dar }: { genis: ReactNode; dar: ReactNode }) {
  return <>{useGenisEkran() ? genis : dar}</>;
}

/** Usta ekranlarının ortak kabuğu: ortalanmış telefon kolonu + alt sekme çubuğu */
function AppShell({ rozetler }: { rozetler: Rozetler }) {
  return (
    <div className={s.app}>
      <Outlet />
      {/* İş Emirleri sekmesinin rozeti: alt sekmelerin (iş emri, talep, randevu) toplamı — Kabuk'taki tek sorgudan */}
      <TabBar badges={{ '/is-emirleri': rozetler.isEmirleri + rozetler.talepler + rozetler.randevular }} />
    </div>
  );
}
