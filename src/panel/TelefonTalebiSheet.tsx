/** Müşteri aradı ya da dükkâna geldi: usta talebi onun adına kaydeder (kaynak = dükkân) */
import { useState } from 'react';
import { RepoError, talepRepo } from '../data/repo';
import type { TalepTuru } from '../domain/talep';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { useAction } from '../ui/feedback';
import { Field, Segmented, TextArea } from '../ui/Fields';
import { MusteriAracSecici, type MusteriSecimi } from './MusteriAracSecici';
import s from './talep.module.css';

export function TelefonTalebiSheet({ open, onClose, onKaydedildi }: { open: boolean; onClose: () => void; onKaydedildi: (talepId: string) => void }) {
  const run = useAction();
  const [musteri, setMusteri] = useState<MusteriSecimi | null>(null);
  const [aracId, setAracId] = useState('');
  const [tur, setTur] = useState<TalepTuru>('ariza');
  const [aciklama, setAciklama] = useState('');
  const [kayit, setKayit] = useState(false);

  const kaydet = async () => {
    setKayit(true);
    let id = '';
    const ok = await run(async () => {
      if (!musteri) throw new RepoError('Müşteriyi seçin.');
      if (tur === 'ariza' && !aracId) throw new RepoError('Aracı seçin.');
      if (!aciklama.trim()) throw new RepoError('Sorunu kısaca yazın.');
      id = await talepRepo!.talepAcDukkan({ musteriId: musteri.musteriId, aracId: tur === 'ariza' ? aracId : null, tur, aciklama });
    }, 'Talep kaydedildi');
    setKayit(false);
    if (ok) {
      setMusteri(null);
      setAracId('');
      setAciklama('');
      setTur('ariza');
      onKaydedildi(id);
    }
  };

  return (
    <BottomSheet
      open={open}
      title="Telefonla gelen talep"
      onClose={onClose}
      footer={
        <Button variant="primary" block onClick={kaydet} disabled={kayit}>
          Talebi kaydet
        </Button>
      }
    >
      <div className={s.liste}>
        <Segmented
          label="Talep türü"
          value={tur}
          onChange={setTur}
          options={[
            { value: 'ariza', label: 'Arıza / iş' },
            { value: 'genel_soru', label: 'Genel soru' },
          ]}
        />
        <MusteriAracSecici musteri={musteri} onMusteri={setMusteri} aracId={aracId} onArac={setAracId} aracGoster={tur === 'ariza'} />
        <Field label="Müşterinin anlattığı">
          <TextArea value={aciklama} onChange={(e) => setAciklama(e.target.value)} rows={3} maxLength={2000} placeholder="Örn. Frenden ses geliyor" />
        </Field>
      </div>
    </BottomSheet>
  );
}
