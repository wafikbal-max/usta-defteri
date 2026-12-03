/** Talebe üç türden biriyle cevap: net fiyat, yaklaşık fiyat, yalnız randevu (+ not, isteğe bağlı önerilen gün) */
import { useState } from 'react';
import { cevapGirdisiniDogrula } from '../data/ortak/dogrulama';
import { RepoError, talepRepo } from '../data/repo';
import type { CevapGirdisi, CevapTuru } from '../domain/talep';
import { parseMoney } from '../lib/format';
import { Button } from '../ui/Button';
import { useAction } from '../ui/feedback';
import { CheckRow, Field, MoneyInput, Row, Segmented, TextArea } from '../ui/Fields';
import { GunAralikSecici, type GunAralik } from './GunAralikSecici';
import s from './talep.module.css';

const TURLER: { value: CevapTuru; label: string }[] = [
  { value: 'net', label: 'Net fiyat' },
  { value: 'yaklasik', label: 'Yaklaşık fiyat' },
  { value: 'randevu', label: 'Yalnız randevu' },
];

const kurus = (metin: string) => parseMoney(metin) ?? undefined;

export function TalepCevapFormu({ talepId, onGonderildi }: { talepId: string; onGonderildi: () => void }) {
  const run = useAction();
  const [tur, setTur] = useState<CevapTuru>('net');
  const [tutar, setTutar] = useState('');
  const [alt, setAlt] = useState('');
  const [ust, setUst] = useState('');
  const [not, setNot] = useState('');
  const [randevuOner, setRandevuOner] = useState(false);
  const [gun, setGun] = useState<GunAralik | null>(null);
  const [gonderiyor, setGonderiyor] = useState(false);

  const gonder = async () => {
    setGonderiyor(true);
    const ok = await run(async () => {
      if (randevuOner && !gun) throw new RepoError('Önerilecek günü ve saati seçin.');
      const g: CevapGirdisi = {
        tur,
        tutar: tur === 'net' ? kurus(tutar) : undefined,
        altTutar: tur === 'yaklasik' ? kurus(alt) : undefined,
        ustTutar: tur === 'yaklasik' ? kurus(ust) : undefined,
        not,
        onerilenGun: randevuOner ? gun?.gun : undefined,
        onerilenAralik: randevuOner ? gun?.aralik : undefined,
      };
      // Sunucuya gitmeden aynı kurallar: hatalı girdide repo hiç çağrılmaz
      await talepRepo!.talepCevapla(talepId, cevapGirdisiniDogrula(g));
    }, 'Cevap gönderildi');
    setGonderiyor(false);
    if (ok) {
      setTutar('');
      setAlt('');
      setUst('');
      setNot('');
      setRandevuOner(false);
      setGun(null);
      onGonderildi();
    }
  };

  return (
    <div className={s.liste}>
      <Segmented label="Cevap türü" value={tur} onChange={setTur} options={TURLER} />
      {tur === 'net' && (
        <Field label="Fiyat (KDV dahil)">
          <MoneyInput value={tutar} onChange={setTutar} />
        </Field>
      )}
      {tur === 'yaklasik' && (
        <>
          <Row>
            <Field label="En az (KDV dahil)">
              <MoneyInput value={alt} onChange={setAlt} />
            </Field>
            <Field label="En çok (KDV dahil)">
              <MoneyInput value={ust} onChange={setUst} />
            </Field>
          </Row>
          <p className={s.soluk}>Müşteri "yaklaşık, araç görülünce netleşir" diye görür.</p>
        </>
      )}
      {tur === 'randevu' && <p className={s.soluk}>Müşteriye fiyatın araç görüldükten sonra verileceği yazılır.</p>}
      <Field label="Not (isteğe bağlı)">
        <TextArea value={not} onChange={(e) => setNot(e.target.value)} rows={2} maxLength={2000} />
      </Field>
      <CheckRow checked={randevuOner} onChange={setRandevuOner}>
        Randevu günü öner
      </CheckRow>
      {randevuOner && <GunAralikSecici deger={gun} onChange={setGun} />}
      <Button variant="primary" onClick={gonder} disabled={gonderiyor}>
        Cevabı gönder
      </Button>
    </div>
  );
}
