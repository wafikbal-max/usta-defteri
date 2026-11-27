import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { repo } from './data/repo';
import { useQuery } from './hooks/useQuery';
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
import { GirisEkrani } from './giris/GirisEkrani';
import { MusteriBekleme } from './giris/MusteriBekleme';
import { OturumSaglayici, useOturum } from './giris/oturum';
import { useGenisEkran } from './hooks/useGenisEkran';
import { IsEmirleriSayfasi } from './panel/IsEmirleriSayfasi';
import { MusterilerSayfasi } from './panel/MusterilerSayfasi';
import { AraclarSayfasi } from './panel/AraclarSayfasi';
import { MusteriDetaySayfasi } from './panel/MusteriDetaySayfasi';
import { DavetDugmesi } from './panel/DavetSheet';
import { PanelKabugu } from './panel/PanelKabugu';
import { BugunSayfasi } from './panel/BugunSayfasi';
import { onayBekleyenSayisi } from './domain/isEmriSayilari';
import type { ReactNode } from 'react';
import { FeedbackProvider } from './ui/feedback';
import { TabBar } from './ui/Layout';
import s from './App.module.css';

export function App() {
  return (
    <BrowserRouter>
      <FeedbackProvider>
        <OturumSaglayici>
        <Routes>
          {/* Girişsiz açılan sayfa: müşterinin takip bağlantısı */}
          <Route path="/takip/:token" element={<TrackingScreen />} />
          {/* Girişsiz: çalışan davet koduyla katılır */}
          <Route path="/calisan-katil" element={<CalisanKatil />} />

          {/* Diğer her şey oturum durumuna göre: demo/usta → uygulama, değilse giriş ekranları */}
          <Route element={<OturumKapisi />}>
          <Route path="/is-emri/:id/fis" element={<ReceiptScreen />} />

          {/* Usta uygulaması: geniş ekranda panel (sol menü), dar ekranda alt sekme çubuklu kabuk */}
          <Route element={<Kabuk />}>
            <Route path="/" element={<GenisDar genis={<BugunSayfasi />} dar={<VehiclesScreen />} />} />
            <Route path="/arac/:id" element={<VehicleDetailScreen />} />
            <Route path="/is-emirleri" element={<GenisDar genis={<IsEmirleriSayfasi />} dar={<WorkOrdersScreen />} />} />
            <Route path="/is-emri/:id" element={<WorkOrderDetailScreen />} />
            <Route path="/musteriler" element={<MusterilerSayfasi />} />
            <Route path="/musteri/:id" element={<MusteriDetaySayfasi davetDugmesi={(d) => <DavetDugmesi customer={d.customer} />} />} />
            <Route path="/araclar" element={<GenisDar genis={<AraclarSayfasi />} dar={<VehiclesScreen />} />} />
            <Route path="/veresiye" element={<CreditScreen />} />
            <Route path="/dukkan" element={<Navigate to="/dukkan/kasa" replace />} />
            <Route path="/dukkan/kasa" element={<CashScreen />} />
            <Route path="/dukkan/stok" element={<StockScreen />} />
            <Route path="/dukkan/stok/:id" element={<StockDetailScreen />} />
            <Route path="/dukkan/parcacilar" element={<SuppliersScreen />} />
            <Route path="/dukkan/parcaci/:id" element={<SupplierDetailScreen />} />
            <Route path="/ayarlar" element={<SettingsScreen />} />
            <Route path="/ayarlar/calisanlar" element={<CalisanlarSayfasi />} />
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
      return <GirisEkrani uyari={oturum.uyari} oturumVar={oturum.oturumVar} />;
  }
}

/** Ekran genişliğine göre kabuk: web'de ≥1024 px panel, değilse telefon kabuğu */
function Kabuk() {
  const genis = useGenisEkran();
  const onayBekleyen = useOnayBekleyen();
  return genis ? <PanelKabugu rozetler={{ '/is-emirleri': onayBekleyen }} /> : <AppShell onayBekleyen={onayBekleyen} />;
}

/** Aynı yolda geniş ekranda panel sayfası, dar ekranda telefon ekranı */
function GenisDar({ genis, dar }: { genis: ReactNode; dar: ReactNode }) {
  return <>{useGenisEkran() ? genis : dar}</>;
}

/** Onay bekleyen iş emri sayısı (sayaç sorgusu; tam liste indirilmez) */
function useOnayBekleyen(): number {
  const { data } = useQuery(() => repo.countOpenWorkOrders(), []);
  return data ? onayBekleyenSayisi(data) : 0;
}

/** Usta ekranlarının ortak kabuğu: ortalanmış telefon kolonu + alt sekme çubuğu */
function AppShell({ onayBekleyen }: { onayBekleyen: number }) {
  return (
    <div className={s.app}>
      <Outlet />
      {/* Sekme çubuğu: İş Emirleri sekmesinde onay bekleyen sayısı (Kabuk'taki tek sorgudan) */}
      <TabBar badges={{ '/is-emirleri': onayBekleyen }} />
    </div>
  );
}
