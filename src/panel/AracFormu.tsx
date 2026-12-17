import { useEffect, useState } from 'react';
import { repo, type VehiclePatch } from '../data/repo';
import { FUEL_LABELS, TRANSMISSION_LABELS, type Fuel, type Transmission, type Vehicle } from '../domain/types';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { useAction } from '../ui/feedback';
import { Field, Select, TextArea, TextInput } from '../ui/Fields';
import s from './panel.module.css';
import { RuhsatKontrol } from '../screens/vehicles/RuhsatKontrol';

type Form = Record<
  'brand' | 'model' | 'year' | 'km' | 'vin' | 'fuel' | 'transmission' | 'engineSize' | 'engineNo' | 'color' | 'inspectionUntil' | 'insuranceUntil' | 'cascoUntil' | 'note',
  string
>;

function doldur(v: Vehicle): Form {
  return {
    brand: v.brand,
    model: v.model,
    year: v.year?.toString() ?? '',
    km: v.km?.toString() ?? '',
    vin: v.vin ?? '',
    fuel: v.fuel ?? '',
    transmission: v.transmission ?? '',
    engineSize: v.engineSize ?? '',
    engineNo: v.engineNo ?? '',
    color: v.color ?? '',
    inspectionUntil: v.inspectionUntil ?? '',
    insuranceUntil: v.insuranceUntil ?? '',
    cascoUntil: v.cascoUntil ?? '',
    note: v.note ?? '',
  };
}

const sayi = (t: string) => (t.trim() ? Number(t.replace(/\D/g, '')) : null);

/** Araç bilgilerini düzenleme (plaka burada değişmez) */
export function AracFormu({ open, onClose, arac, ruhsatAc }: {
  open: boolean; onClose: () => void; arac: Vehicle; ruhsatAc?: boolean;
}) {
  const [f, setF] = useState<Form>(() => doldur(arac));
  const run = useAction();
  const set = (k: keyof Form, v: string) => setF((o) => ({ ...o, [k]: v }));
  useEffect(() => {
    if (open) setF(doldur(arac));
  }, [open, arac]);

  const kaydet = async () => {
    const patch: VehiclePatch = {
      brand: f.brand.trim(),
      model: f.model.trim(),
      year: sayi(f.year),
      km: sayi(f.km),
      vin: f.vin.trim() ? f.vin.trim().toLocaleUpperCase('tr-TR') : null,
      fuel: (f.fuel || null) as Fuel | null,
      transmission: (f.transmission || null) as Transmission | null,
      engineSize: f.engineSize,
      engineNo: f.engineNo,
      color: f.color,
      inspectionUntil: f.inspectionUntil,
      insuranceUntil: f.insuranceUntil,
      cascoUntil: f.cascoUntil,
      note: f.note,
    };
    if (await run(() => repo.updateVehicle(arac.id, patch), 'Araç bilgileri kaydedildi')) onClose();
  };

  const metin = (k: keyof Form, etiket: string, ek?: Partial<React.ComponentProps<'input'>>) => (
    <Field label={etiket}>
      <TextInput value={f[k]} onChange={(e) => set(k, e.target.value)} {...ek} />
    </Field>
  );

  return (
    <BottomSheet
      open={open}
      title="Araç bilgileri"
      onClose={onClose}
      onSubmit={kaydet}
      footer={
        <Button type="submit" variant="primary" block>
          Kaydet
        </Button>
      }
    >
      <RuhsatKontrol guncelle ilkAc={ruhsatAc} mevcut={{ ...f, plate: arac.plate }}
        onSec={v => setF(o => ({ ...o, ...v }))} />
      <div className={s.ikili}>
        {metin('brand', 'Marka')}
        {metin('model', 'Model')}
      </div>
      <div className={s.ikili}>
        {metin('year', 'Model yılı', { inputMode: 'numeric' })}
        {metin('km', 'Kilometre', { inputMode: 'numeric' })}
      </div>
      <div className={s.ikili}>
        <Field label="Yakıt">
          <Select value={f.fuel} onChange={(e) => set('fuel', e.target.value)}>
            <option value="">Seçilmedi</option>
            {(Object.keys(FUEL_LABELS) as Fuel[]).map((k) => (
              <option key={k} value={k}>
                {FUEL_LABELS[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Vites">
          <Select value={f.transmission} onChange={(e) => set('transmission', e.target.value)}>
            <option value="">Seçilmedi</option>
            {(Object.keys(TRANSMISSION_LABELS) as Transmission[]).map((k) => (
              <option key={k} value={k}>
                {TRANSMISSION_LABELS[k]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className={s.ikili}>
        {metin('engineSize', 'Motor hacmi')}
        {metin('color', 'Renk')}
      </div>
      {metin('vin', 'Şasi no')}
      {metin('engineNo', 'Motor no')}

      <h3 className={s.formBaslik}>Bitiş tarihleri</h3>
      {metin('inspectionUntil', 'Muayene', { type: 'date' })}
      {metin('insuranceUntil', 'Trafik sigortası', { type: 'date' })}
      {metin('cascoUntil', 'Kasko', { type: 'date' })}

      <Field label="Not">
        <TextArea value={f.note} onChange={(e) => set('note', e.target.value)} rows={3} />
      </Field>
    </BottomSheet>
  );
}
