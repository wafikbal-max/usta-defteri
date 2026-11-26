import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
} from "react-router-dom";
import { repo } from "./data/repo";
import { useQuery } from "./hooks/useQuery";
import { CreditScreen } from "./screens/credit/CreditScreen";
import { ReceiptScreen } from "./screens/receipt/ReceiptScreen";
import { SettingsScreen } from "./screens/settings/SettingsScreen";
import { CashScreen } from "./screens/shop/CashScreen";
import { StockDetailScreen } from "./screens/shop/StockDetailScreen";
import { StockScreen } from "./screens/shop/StockScreen";
import { SupplierDetailScreen } from "./screens/shop/SupplierDetailScreen";
import { SuppliersScreen } from "./screens/shop/SuppliersScreen";
import { TrackingScreen } from "./screens/tracking/TrackingScreen";
import { VehicleDetailScreen } from "./screens/vehicles/VehicleDetailScreen";
import { VehiclesScreen } from "./screens/vehicles/VehiclesScreen";
import { WorkOrderDetailScreen } from "./screens/workOrders/WorkOrderDetailScreen";
import { WorkOrdersScreen } from "./screens/workOrders/WorkOrdersScreen";
import { DukkanSec } from "./giris/DukkanSec";
import { GirisEkrani } from "./giris/GirisEkrani";
import { OturumSaglayici, useOturum } from "./giris/oturum";
import { FeedbackProvider } from "./ui/feedback";
import { TabBar } from "./ui/Layout";
import s from "./App.module.css";

export function App() {
  return (
    <BrowserRouter>
      <FeedbackProvider>
        <OturumSaglayici>
          <Routes>
            {/* Girişsiz açılan sayfa: müşterinin takip bağlantısı */}
            <Route path="/takip/:token" element={<TrackingScreen />} />

            {/* Diğer her şey oturum durumuna göre: demo/usta → uygulama, değilse giriş ekranları */}
            <Route element={<OturumKapisi />}>
              <Route path="/is-emri/:id/fis" element={<ReceiptScreen />} />

              {/* Usta uygulaması: alt sekme çubuklu kabuk */}
              <Route element={<AppShell />}>
                <Route path="/" element={<VehiclesScreen />} />
                <Route path="/arac/:id" element={<VehicleDetailScreen />} />
                <Route path="/is-emirleri" element={<WorkOrdersScreen />} />
                <Route
                  path="/is-emri/:id"
                  element={<WorkOrderDetailScreen />}
                />
                <Route path="/veresiye" element={<CreditScreen />} />
                <Route
                  path="/dukkan"
                  element={<Navigate to="/dukkan/kasa" replace />}
                />
                <Route path="/dukkan/kasa" element={<CashScreen />} />
                <Route path="/dukkan/stok" element={<StockScreen />} />
                <Route
                  path="/dukkan/stok/:id"
                  element={<StockDetailScreen />}
                />
                <Route
                  path="/dukkan/parcacilar"
                  element={<SuppliersScreen />}
                />
                <Route
                  path="/dukkan/parcaci/:id"
                  element={<SupplierDetailScreen />}
                />
                <Route path="/ayarlar" element={<SettingsScreen />} />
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
    case "demo":
    case "usta":
      return <Outlet />;
    case "yukleniyor":
      return <p style={{ padding: 24, color: "var(--muted)" }}>Yükleniyor…</p>;
    case "dukkan_sec":
      return <DukkanSec uyelikler={oturum.uyelikler} />;
    case "musteri":
      // Müşteri ana ekranı Task 9'da gelir
      return (
        <p style={{ padding: 24, color: "var(--muted)" }}>
          Müşteri ekranı çok yakında.
        </p>
      );
    case "girissiz":
      return <GirisEkrani uyari={oturum.uyari} />;
  }
}

/** Usta ekranlarının ortak kabuğu: ortalanmış telefon kolonu + alt sekme çubuğu */
function AppShell() {
  return (
    <div className={s.app}>
      <Outlet />
      <Tabs />
    </div>
  );
}

/** Sekme çubuğu: İş Emirleri sekmesinde onay bekleyen sayısını rozet olarak gösterir */
function Tabs() {
  const { data } = useQuery(() => repo.listOpenWorkOrders(), []);
  const waiting =
    data?.filter((o) => o.workOrder.status === "onay_bekliyor").length ?? 0;
  return <TabBar badges={{ "/is-emirleri": waiting }} />;
}
