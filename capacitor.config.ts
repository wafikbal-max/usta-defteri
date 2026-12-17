import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Android uygulaması (APK) ayarları.
 * Uygulama dosyaları (dist/) APK'nın içine gömülür; internet olmadan çalışır,
 * veriler telefondaki IndexedDB'de kalır (tarayıcı sürümüyle aynı).
 */
const config: CapacitorConfig = {
  appId: 'app.ustadefteri',
  appName: 'wafmobil',
  webDir: 'dist',
  // Kamera verisi ve OCR yanıtları hata ayıklama günlüğüne de girmesin (Android ve iOS).
  loggingBehavior: 'none',
  // WebView zemini: açılış ekranından giriş animasyonuna geçerken beyaz/siyah parlama olmasın (marka laciverti)
  backgroundColor: '#0E1D39',
  android: {
    // Sayfa https://localhost adresinden açılır; IndexedDB ve Web Share için güvenli bağlam
    allowMixedContent: false,
  },
};

export default config;
