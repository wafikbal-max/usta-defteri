import { Capacitor } from '@capacitor/core';
import { useState } from 'react';
import { formAlanlari, ruhsatOnerileri, type AracFormAlani, type RuhsatBilgisi } from '../../domain/ruhsat';
import { FUEL_LABELS, type Fuel } from '../../domain/types';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { RuhsatTarayici } from './RuhsatTarayici';
import s from './RuhsatTarayici.module.css';

const adlar: Record<AracFormAlani, string> = {
  plate: 'Plaka', brand: 'Marka', model: 'Model', year: 'Model yılı', vin: 'Şasi no',
  engineNo: 'Motor no', fuel: 'Yakıt', color: 'Renk', engineSize: 'Motor hacmi',
};

interface Ozellikler {
  mevcut: Partial<Record<AracFormAlani, string | number | null>>;
  onSec(degerler: Partial<Record<AracFormAlani, string>>): void;
  guncelle?: boolean;
  ilkAc?: boolean;
}

export function RuhsatKontrol({ mevcut, onSec, guncelle, ilkAc }: Ozellikler) {
  const [acik, ac] = useState(!!ilkAc);
  const [bilgi, sonuc] = useState<RuhsatBilgisi | null>(null);
  const [secili, sec] = useState<AracFormAlani[]>([]);
  if (!Capacitor.isNativePlatform()) return null;

  function kontrol(b: RuhsatBilgisi) {
    ac(false);
    sonuc(b);
    sec(ruhsatOnerileri(b, mevcut).oneriler.filter(o => o.varsayilanSecili).map(o => o.alan));
  }

  if (!bilgi) return (
    <>
      <Button block onClick={() => ac(true)}>{guncelle ? 'Ruhsattan güncelle' : 'Ruhsatı okut'}</Button>
      <RuhsatTarayici open={acik} onClose={() => ac(false)} onSonuc={kontrol} />
    </>
  );

  const { oneriler, plakaFarkli } = ruhsatOnerileri(bilgi, mevcut);
  const kullan = () => {
    onSec(Object.fromEntries(oneriler.filter(o => secili.includes(o.alan)).map(o => [o.alan, o.okunan])));
    sonuc(null);
  };
  return (
    <BottomSheet open title="Kontrol edin" onClose={() => sonuc(null)} footer={
      <>
        <Button onClick={() => sonuc(null)}>Vazgeç</Button>
        <Button variant="primary" disabled={!secili.length} onClick={kullan}>Seçilenleri kullan</Button>
      </>
    }>
      {plakaFarkli && <strong role="alert" className={s.farkli}>Bu ruhsat başka araca ait görünüyor. Plaka değiştirilmedi.</strong>}
      {!oneriler.length && <p>Güncellenecek alan yok.</p>}
      {oneriler.map(({ alan, mevcut: eski, okunan, guven }) => (
        <label className={s.alan} key={alan}>
          <input type="checkbox" checked={secili.includes(alan)} onChange={e =>
            sec(e.target.checked ? [...secili, alan] : secili.filter(k => k !== alan))} />
          {adlar[alan]}
          {eski && <del>{alan === 'fuel' ? FUEL_LABELS[eski as Fuel] : eski}</del>}
          <strong>{alan === 'fuel' ? FUEL_LABELS[okunan as Fuel] : okunan}</strong>
          {guven === 'dusuk' && <span className={s.uyari}>Kontrol edin</span>}
        </label>
      ))}
      {(Object.keys(adlar) as AracFormAlani[]).map(alan => {
        const { deger, ham } = bilgi[formAlanlari[alan]];
        return deger === null && <div className={s.eksik} key={alan}>
          {adlar[alan]} — {ham ? ham + ' (okundu ama doğrulanamadı)' : 'okunamadı'}
        </div>;
      })}
      <Button onClick={() => { sonuc(null); ac(true); }}>Tekrar çek</Button>
      <Button onClick={() => sonuc(null)}>Elle gir</Button>
    </BottomSheet>
  );
}
