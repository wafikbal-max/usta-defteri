import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { okunanAlanSayisi, ruhsatAyristir, type RuhsatBilgisi } from '../../domain/ruhsat';
import { kameraBaslat, kameraDurdur, KameraHatasi, kareYakala } from '../../lib/kamera';
import { mlKitMetinTanima, type MetinTanima } from '../../lib/metinTanima';
import { Button } from '../../ui/Button';
import s from './RuhsatTarayici.module.css';

interface Ozellikler {
  open: boolean;
  onClose(): void;
  onSonuc(b: RuhsatBilgisi): void;
  tanima?: MetinTanima;
}

export function RuhsatTarayici(p: Ozellikler) {
  return p.open ? <Tarama {...p} /> : <></>;
}

const mesaj = {
  basliyor: 'Kamera açılıyor…',
  hazir: 'Ruhsatı çerçeveye yerleştirin',
  okuyor: 'Okunuyor…',
  durdu: 'Kamera durdu',
  izin: "Kamera izni verilmedi. Telefon ayarlarından wafmobil'e kamera izni verin.",
  yok: 'Kamera açılamadı.',
  hata: 'Okunamadı. Daha aydınlık yerde, düz tutarak tekrar deneyin.',
};

function Tarama({ onClose, onSonuc, tanima }: Ozellikler) {
  const video = useRef<HTMLVideoElement>(null);
  const [durum, durumAyarla] = useState<keyof typeof mesaj>('basliyor');
  const [deneme, tekrar] = useState(0);
  const [kare, kareAyarla] = useState('');
  const cek = useRef<() => void>(() => {});
  const hedef = useRef({ onSonuc, tanima });
  hedef.current = { onSonuc, tanima };

  useEffect(() => {
    const ekran = video.current!;
    let aktif = true;
    let akis: MediaStream | null = null;
    let adres = '';
    function durdur() {
      kameraDurdur(akis);
      akis = null;
      ekran.srcObject = null;
      if (adres) URL.revokeObjectURL(adres);
      adres = '';
    }
    function gizle() {
      if (!document.hidden) return;
      aktif = false;
      durdur();
      kareAyarla('');
      durumAyarla('durdu');
    }
    document.addEventListener('visibilitychange', gizle);
    durumAyarla('basliyor');
    if (document.hidden) gizle();
    else kameraBaslat(ekran, a => {
      // Oynatma beklenirken ekran kapanırsa gizle() bu akışı da durdurabilsin
      if (aktif) akis = a;
      else kameraDurdur(a);
    }).then(a => {
      if (!aktif) return kameraDurdur(a);
      akis = a;
      durumAyarla('hazir');
    }).catch(h => {
      if (aktif) durumAyarla(h instanceof KameraHatasi ? h.neden : 'yok');
    });

    cek.current = async () => {
      if (!aktif || !akis) return;
      durumAyarla('okuyor');
      ekran.pause();
      try {
        const resim = await kareYakala(ekran);
        if (!aktif) return;
        durdur();
        adres = URL.createObjectURL(resim);
        kareAyarla(adres);
        const ocr = await (hedef.current.tanima ?? mlKitMetinTanima()).tani(resim);
        if (!aktif) return;
        const bilgi = ruhsatAyristir(ocr, new Date());
        if (okunanAlanSayisi(bilgi) < 3) durumAyarla('hata');
        else hedef.current.onSonuc(bilgi);
      } catch {
        if (aktif) durumAyarla('hata');
      } finally {
        durdur();
        if (aktif) kareAyarla('');
      }
    };
    return () => {
      aktif = false;
      document.removeEventListener('visibilitychange', gizle);
      durdur();
    };
  }, [deneme]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Ruhsat tarayıcı" className={s.tarama}>
      <strong role="status">{mesaj[durum]}</strong>
      <div className={s.goruntu}>
        <video key={deneme} ref={video} muted playsInline />
        {kare && <img src={kare} alt="Çekilen kare" />}
        {durum === 'hazir' && <div className={s.cerceve} />}
      </div>
      {durum === 'hazir' && <Button variant="primary" onClick={() => cek.current()}>Çek</Button>}
      {['izin', 'yok', 'hata', 'durdu'].includes(durum) && (
        <Button variant="primary" onClick={() => tekrar(n => n + 1)}>
          {durum === 'durdu' ? 'Tekrar başlat' : 'Tekrar çek'}
        </Button>
      )}
      <Button onClick={onClose}>Elle gir</Button>
    </div>, document.body,
  );
}
