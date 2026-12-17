import { useEffect, useState } from 'react';
import { repo } from '../../data/repo';
import { useQuery } from '../../hooks/useQuery';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction, useToast } from '../../ui/feedback';
import { Field, Row, Select, TextInput } from '../../ui/Fields';
import { FUEL_LABELS, type Fuel } from '../../domain/types';
import { RuhsatKontrol } from './RuhsatKontrol';
import { PlateInput } from '../../ui/Plate';
import { CustomerFields, emptyCustomerForm, toCustomerRef, type CustomerFormState } from '../shared/CustomerFields';

/** Yeni araç (ve gerekirse yeni müşteri) ekleme formu */
export function AddVehicleSheet({
  open,
  initialPlate,
  onClose,
  onCreated,
}: {
  open: boolean;
  initialPlate: string;
  onClose: () => void;
  onCreated: (vehicleId: string) => void;
}) {
  const run = useAction();
  const toast = useToast();
  const { data: customers = [] } = useQuery(() => repo.listCustomers(), []);
  const [plate, setPlate] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [km, setKm] = useState('');
  const [vin, setVin] = useState('');
  const [engineNo, setEngineNo] = useState('');
  const [engineSize, setEngineSize] = useState('');
  const [color, setColor] = useState('');
  const [fuel, setFuel] = useState('');
  const [customer, setCustomer] = useState<CustomerFormState>(emptyCustomerForm());

  useEffect(() => {
    if (open) {
      setPlate(initialPlate);
      setBrand('');
      setModel('');
      setYear('');
      setKm('');
      setVin('');
      setEngineNo('');
      setEngineSize('');
      setColor('');
      setFuel('');
      setCustomer(emptyCustomerForm());
    }
  }, [open, initialPlate]);

  const submit = async () => {
    const owner = toCustomerRef(customer);
    if (!owner) {
      toast('Listeden bir müşteri seçin.', 'error');
      return;
    }
    let createdId = '';
    const ok = await run(async () => {
      const v = await repo.createVehicle({
        plate,
        brand,
        model,
        year: year ? Number(year) : undefined,
        km: km ? Number(km.replace(/\D/g, '')) : undefined,
        vin: vin || undefined,
        engineNo: engineNo || undefined,
        engineSize: engineSize || undefined,
        color: color || undefined,
        fuel: (fuel || undefined) as Fuel | undefined,
        owner,
      });
      createdId = v.id;
    }, 'Araç kaydedildi');
    if (ok) onCreated(createdId);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Araç ekle"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">
            Kaydet
          </Button>
        </>
      }
    >
      <RuhsatKontrol
        mevcut={{ plate, brand, model, year, vin, engineNo, engineSize, color, fuel }}
        onSec={v => {
          if (v.plate) setPlate(v.plate);
          if (v.brand) setBrand(v.brand);
          if (v.model) setModel(v.model);
          if (v.year) setYear(v.year);
          if (v.vin) setVin(v.vin);
          if (v.engineNo) setEngineNo(v.engineNo);
          if (v.engineSize) setEngineSize(v.engineSize);
          if (v.color) setColor(v.color);
          if (v.fuel) setFuel(v.fuel);
        }}
      />
      <Field label="Plaka" group>
        <PlateInput value={plate} onChange={setPlate} size="md" placeholder="34 ABC 123" enterKeyHint="next" />
      </Field>
      <Row>
        <Field label="Marka">
          <TextInput value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Fiat" />
        </Field>
        <Field label="Model">
          <TextInput value={model} onChange={(e) => setModel(e.target.value)} placeholder="Egea" />
        </Field>
      </Row>
      <Row>
        <Field label="Yıl">
          <TextInput value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" />
        </Field>
        <Field label="Km">
          <TextInput value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
        </Field>
      </Row>
      <Field label="Şasi no (isteğe bağlı)">
        <TextInput value={vin} onChange={(e) => setVin(e.target.value.toLocaleUpperCase('tr-TR'))} autoCapitalize="characters" />
      </Field>
      <Row>
        <Field label="Motor no">
          <TextInput value={engineNo} onChange={e => setEngineNo(e.target.value)} />
        </Field>
        <Field label="Motor hacmi">
          <TextInput value={engineSize} onChange={e => setEngineSize(e.target.value)} />
        </Field>
      </Row>
      <Row>
        <Field label="Renk">
          <TextInput value={color} onChange={e => setColor(e.target.value)} />
        </Field>
        <Field label="Yakıt">
          <Select value={fuel} onChange={e => setFuel(e.target.value)}>
            <option value="">Seçilmedi</option>
            {Object.entries(FUEL_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
      </Row>
      <CustomerFields value={customer} onChange={setCustomer} customers={customers} />
    </BottomSheet>
  );
}
