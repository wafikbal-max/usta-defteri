/**
 * Randevu formu, iki kipte:
 *  - yeni: usta adına doğrudan onaylı randevu (müşteri + araç sabit verilebilir; talepten gelince talebe bağlanır)
 *  - oner: bir isteğe/onaylı randevuya başka gün önerme
 */
import { useState } from 'react';
import { RepoError, talepRepo } from '../data/repo';
import { formatPlate } from '../lib/plate';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { useAction } from '../ui/feedback';
import { Field, TextArea } from '../ui/Fields';
import { GunAralikSecici, type GunAralik } from './GunAralikSecici';
import { MusteriAracSecici, type MusteriSecimi } from './MusteriAracSecici';
import s from './talep.module.css';

export function RandevuFormu({
  open,
  onClose,
  onKaydedildi,
  sabit,
  oneriRandevuId,
}: {
  open: boolean;
  onClose: () => void;
  onKaydedildi: () => void;
  sabit?: { musteriId: string; musteriAd: string; aracId: string; plaka: string; talepId?: string };
  /** Verilirse "başka zaman öner" kipi */
  oneriRandevuId?: string;
}) {
  const run = useAction();
  const [musteri, setMusteri] = useState<MusteriSecimi | null>(null);
  const [aracId, setAracId] = useState('');
  const [gun, setGun] = useState<GunAralik | null>(null);
  const [not, setNot] = useState('');
  const [kayit, setKayit] = useState(false);
  const oneri = !!oneriRandevuId;

  const kaydet = async () => {
    setKayit(true);
    const ok = await run(
      async () => {
        if (!gun) throw new RepoError('Gün ve saat aralığını seçin.');
        if (oneri) return talepRepo!.randevuBaskaZamanOner(oneriRandevuId!, gun.gun, gun.aralik);
        const mId = sabit?.musteriId ?? musteri?.musteriId;
        const aId = sabit?.aracId ?? aracId;
        if (!mId || !aId) throw new RepoError('Müşteriyi ve aracı seçin.');
        await talepRepo!.randevuOlusturDukkan({ musteriId: mId, aracId: aId, gun: gun.gun, aralik: gun.aralik, talepId: sabit?.talepId, not });
      },
      oneri ? 'Yeni zaman önerildi' : 'Randevu kaydedildi',
    );
    setKayit(false);
    if (ok) {
      setGun(null);
      setNot('');
      setMusteri(null);
      setAracId('');
      onKaydedildi();
    }
  };

  return (
    <BottomSheet
      open={open}
      title={oneri ? 'Başka zaman öner' : 'Randevu ver'}
      onClose={onClose}
      footer={
        <Button variant="primary" block onClick={kaydet} disabled={kayit}>
          {oneri ? 'Öneriyi gönder' : 'Randevuyu kaydet'}
        </Button>
      }
    >
      <div className={s.liste}>
        {!oneri &&
          (sabit ? (
            <p>
              <strong>{sabit.musteriAd}</strong> · {formatPlate(sabit.plaka)}
            </p>
          ) : (
            <MusteriAracSecici musteri={musteri} onMusteri={setMusteri} aracId={aracId} onArac={setAracId} />
          ))}
        <Field label="Gün ve saat" group>
          <GunAralikSecici deger={gun} onChange={setGun} />
        </Field>
        {!oneri && (
          <Field label="Not (isteğe bağlı)">
            <TextArea value={not} onChange={(e) => setNot(e.target.value)} rows={2} maxLength={2000} placeholder="Örn. Periyodik bakım" />
          </Field>
        )}
      </div>
    </BottomSheet>
  );
}
