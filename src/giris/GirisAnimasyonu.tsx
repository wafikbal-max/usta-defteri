import { Capacitor, registerPlugin } from '@capacitor/core';
import { useEffect, useRef, useState } from 'react';
import { useOturum } from './oturum';
import {
  GECIS_MS,
  GIRIS_BAYRAGI,
  GIRIS_SABIT,
  GIRIS_VIDEO,
  OTURUM_BEKLEME_MS,
  SABIT_SURE_MS,
  VIDEO_UST_SINIR_MS,
  girisTuru,
  sesliOynasinMi,
  type GirisTuru,
} from './girisKarari';
import s from './GirisAnimasyonu.module.css';

/** Android yerel eklentisi (MainActivity → SesDurumuPlugin): zil sessiz / rahatsız etmeyin. */
const SesDurumu = registerPlugin<{ sorgula(): Promise<{ sessiz: boolean }> }>('SesDurumu');

/** iOS 16.4+ WebKit ses oturumu: "ambient" sessiz anahtarına uyar ve kullanıcının müziğini kesmez. */
type SesOturumu = { type: string };
function sesOturumu(): SesOturumu | undefined {
  return (navigator as Navigator & { audioSession?: SesOturumu }).audioSession;
}

async function sesKarari(): Promise<boolean> {
  const platform = Capacitor.getPlatform();
  if (platform === 'android') {
    try {
      const { sessiz } = await SesDurumu.sorgula();
      return sesliOynasinMi({ platform, cihazSessiz: sessiz });
    } catch {
      return false;
    }
  }
  if (platform === 'ios') {
    const oturum = sesOturumu();
    let ayarlandi = false;
    try {
      if (oturum) {
        oturum.type = 'ambient';
        ayarlandi = oturum.type === 'ambient';
      }
    } catch {
      ayarlandi = false;
    }
    return sesliOynasinMi({ platform, iosAmbientAyarlandi: ayarlandi });
  }
  return false;
}

function bayrakVarMi(): boolean {
  try {
    return sessionStorage.getItem(GIRIS_BAYRAGI) === '1';
  } catch {
    return false;
  }
}

function ilkTur(): GirisTuru {
  return girisTuru({
    yerelUygulama: Capacitor.isNativePlatform(),
    buAcilistaGosterildi: bayrakVarMi(),
    hareketAzalt: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  });
}

/** index.html'deki ön yükleme katmanı (React gelmeden lacivert + logo) ve geçici lacivert sayfa zemini kaldırılır. */
function onYuklemeyiKaldir() {
  document.getElementById('giris-onyukleme')?.remove();
  document.documentElement.style.removeProperty('background');
}

/**
 * Telefon uygulaması soğuk açıldığında bir kez giriş videosunu gösterir.
 * Uygulama (oturum, repo) bu sırada altta yüklenir; video bitince oturuma göre giriş ekranı
 * ya da ana sayfa zaten hazırdır ve katman yumuşakça kararıp kalkar.
 */
export function GirisAnimasyonu() {
  const oturum = useOturum();
  const [tur] = useState(ilkTur);
  const [sabit, setSabit] = useState(tur === 'sabit');
  const [animasyonBitti, setAnimasyonBitti] = useState(false);
  const [kararma, setKararma] = useState(false);
  const [kapandi, setKapandi] = useState(tur === 'yok');
  const videoRef = useRef<HTMLVideoElement>(null);

  // Başlangıç: bayrağı yaz (yeniden yüklemede tekrar oynamasın) ya da hiç gösterilmeyecekse ön katmanı kaldır
  useEffect(() => {
    if (tur === 'yok') {
      onYuklemeyiKaldir();
      return;
    }
    try {
      sessionStorage.setItem(GIRIS_BAYRAGI, '1');
    } catch {
      /* depolama yoksa yalnız bu açılış için gösterilir */
    }
  }, [tur]);

  // Video: önce ses kararı (sessiz mod), sonra oynat. Ses engellenirse sessiz dene, o da olmazsa sabit görsel.
  useEffect(() => {
    if (tur !== 'video' || sabit) return;
    const v = videoRef.current;
    if (!v) return;
    let iptal = false;
    void sesKarari().then((sesli) => {
      if (iptal) return;
      v.muted = !sesli;
      v.play().catch(() => {
        if (iptal) return;
        v.muted = true;
        v.play().catch(() => !iptal && videoHatasi());
      });
    });
    const ustSinir = window.setTimeout(() => setAnimasyonBitti(true), VIDEO_UST_SINIR_MS);
    return () => {
      iptal = true;
      window.clearTimeout(ustSinir);
    };
  }, [tur, sabit]);

  // Sabit görsel (hareket azaltma / video yüklenemedi): kısa süre göster
  useEffect(() => {
    if (!sabit || kapandi) return;
    const t = window.setTimeout(() => setAnimasyonBitti(true), SABIT_SURE_MS);
    return () => window.clearTimeout(t);
  }, [sabit, kapandi]);

  // Animasyon bitti: oturum hazırsa hemen, değilse en fazla OTURUM_BEKLEME_MS bekleyip kararmaya başla
  const oturumHazir = oturum.tur !== 'yukleniyor';
  useEffect(() => {
    if (!animasyonBitti || kararma) return;
    if (oturumHazir) {
      setKararma(true);
      return;
    }
    const t = window.setTimeout(() => setKararma(true), OTURUM_BEKLEME_MS);
    return () => window.clearTimeout(t);
  }, [animasyonBitti, oturumHazir, kararma]);

  // Kararma bitince katmanı kaldır
  useEffect(() => {
    if (!kararma) return;
    onYuklemeyiKaldir(); // altta uygulama görünsün diye ön katman da gider (katman zaten üstte ve aynı renkte)
    const t = window.setTimeout(() => setKapandi(true), GECIS_MS);
    return () => window.clearTimeout(t);
  }, [kararma]);

  // Kapanış: video kaynaklarını serbest bırak, iOS ses oturumunu varsayılana döndür
  useEffect(() => {
    if (!kapandi || tur === 'yok') return;
    onYuklemeyiKaldir();
    try {
      const o = sesOturumu();
      if (o && o.type === 'ambient') o.type = 'auto';
    } catch {
      /* desteklenmiyor */
    }
  }, [kapandi, tur]);

  /** Video öğesi DOM'dan çıkmadan önce kod çözücü ve ses kaynağı bırakılır. */
  function videoyuBirak() {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.removeAttribute('src');
    v.load();
  }

  function videoHatasi() {
    videoyuBirak();
    setSabit(true);
  }

  // Katman kalkarken (kararma bitti) video da bırakılır
  useEffect(() => {
    if (!kararma) return;
    const t = window.setTimeout(videoyuBirak, GECIS_MS - 20);
    return () => window.clearTimeout(t);
  }, [kararma]);

  if (kapandi) return null;

  return (
    <div className={`${s.katman} ${kararma ? s.kararma : ''}`} aria-hidden="true">
      {sabit ? (
        <img className={s.medya} src={GIRIS_SABIT} alt="" onLoad={onYuklemeyiKaldir} onError={onYuklemeyiKaldir} />
      ) : (
        <video
          ref={videoRef}
          className={s.medya}
          src={GIRIS_VIDEO}
          poster={GIRIS_SABIT}
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          disableRemotePlayback
          controls={false}
          onPlaying={onYuklemeyiKaldir}
          onEnded={() => setAnimasyonBitti(true)}
          onError={videoHatasi}
        />
      )}
    </div>
  );
}
