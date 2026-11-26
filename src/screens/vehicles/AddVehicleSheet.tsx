import { useEffect, useState } from 'react';
import { repo } from '../../data/repo';
import { useQuery } from '../../hooks/useQuery';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction, useToast } from '../../ui/feedback';
import { Field, Row, TextInput } from '../../ui/Fields';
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
  const [customer, setCustomer] = useState<CustomerFormState>(emptyCustomerForm());

  useEffect(() => {
    if (open) {
      setPlate(initialPlate);
      setBrand('');
      setModel('');
      setYear('');
      setKm('');
      setVin('');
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
      <CustomerFields value={customer} onChange={setCustomer} customers={customers} />
    </BottomSheet>
  );
}
