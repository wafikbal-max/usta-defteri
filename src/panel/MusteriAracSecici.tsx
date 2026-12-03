/** Müşteri ara/seç, ardından şu an sahibi olduğu araçlardan birini seç (telefonla gelen talep ve randevu formları) */
import { useState } from 'react';
import { repo } from '../data/repo';
import { useQuery } from '../hooks/useQuery';
import { formatPhone } from '../lib/phone';
import { formatPlate } from '../lib/plate';
import { Button } from '../ui/Button';
import { Field, Select, TextInput } from '../ui/Fields';
import s from './talep.module.css';

export interface MusteriSecimi {
  musteriId: string;
  musteriAd: string;
}

export function MusteriAracSecici({
  musteri,
  onMusteri,
  aracId,
  onArac,
  aracGoster = true,
}: {
  musteri: MusteriSecimi | null;
  onMusteri: (m: MusteriSecimi | null) => void;
  aracId: string;
  onArac: (id: string) => void;
  aracGoster?: boolean;
}) {
  const [ara, setAra] = useState('');
  const aranan = ara.trim();
  const { data: sonuclar } = useQuery(
    () => (aranan.length >= 2 && !musteri ? repo.listCustomerSummaries({ limit: 8, offset: 0, search: aranan }) : Promise.resolve([])),
    [aranan, musteri?.musteriId],
  );
  const { data: detay } = useQuery(
    () => (musteri ? repo.getCustomerDetail(musteri.musteriId) : Promise.resolve(null)),
    [musteri?.musteriId],
  );
  const araclar = detay?.vehicles.filter((v) => v.current).map((v) => v.vehicle) ?? [];

  if (!musteri) {
    return (
      <div className={s.liste}>
        <Field label="Müşteri">
          <TextInput value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Ad, telefon ya da plaka" type="search" />
        </Field>
        {(sonuclar ?? []).map((r) => (
          <Button
            key={r.customer.id}
            onClick={() => {
              onMusteri({ musteriId: r.customer.id, musteriAd: r.customer.name });
              onArac('');
            }}
          >
            {r.customer.name} · {formatPhone(r.customer.phone)}
            {r.plates.length > 0 && ` · ${r.plates.map(formatPlate).join(', ')}`}
          </Button>
        ))}
        {aranan.length >= 2 && sonuclar?.length === 0 && <p className={s.soluk}>Müşteri bulunamadı. Önce Müşteriler'den kaydedin.</p>}
      </div>
    );
  }

  return (
    <div className={s.liste}>
      <div className={s.satir}>
        <strong>{musteri.musteriAd}</strong>
        <span />
        <Button small onClick={() => onMusteri(null)}>
          Değiştir
        </Button>
      </div>
      {aracGoster && (
        <Field label="Araç">
          <Select value={aracId} onChange={(e) => onArac(e.target.value)}>
            <option value="">Araç seçin</option>
            {araclar.map((v) => (
              <option key={v.id} value={v.id}>
                {formatPlate(v.plate)} · {v.brand} {v.model}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {aracGoster && detay && araclar.length === 0 && <p className={s.soluk}>Bu müşterinin kayıtlı aracı yok.</p>}
    </div>
  );
}
