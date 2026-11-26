import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Android uygulaması (APK) ayarları.
 * Uygulama dosyaları (dist/) APK'nın içine gömülür; internet olmadan çalışır,
 * veriler telefondaki IndexedDB'de kalır (tarayıcı sürümüyle aynı).
 */
const config: CapacitorConfig = {
  appId: 'app.ustadefteri',
  appName: 'Usta Defteri',
  webDir: 'dist',
  android: {
    // Sayfa https://localhost adresinden açılır; IndexedDB ve Web Share için güvenli bağlam
    allowMixedContent: false,
  },
};

export default config;
