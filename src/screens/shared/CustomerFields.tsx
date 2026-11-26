import { useMemo, useState } from 'react';
import type { CustomerRef } from '../../data/repo';
import type { Customer } from '../../domain/types';
import { formatPhone } from '../../lib/phone';
import { CheckRow, Field, Segmented, TextInput } from '../../ui/Fields';
import s from '../screens.module.css';

/** Formun müşteri kısmının durumu */
export interface CustomerFormState {
  mode: 'new' | 'existing';
  name: string;
  phone: string;
  whatsappConsent: boolean;
  existingId: string | null;
}

export const emptyCustomerForm = (): CustomerFormState => ({
  mode: 'new',
  name: '',
  phone: '',
  whatsappConsent: true,
  existingId: null,
});

/** Form durumunu repo'nun beklediği CustomerRef'e çevirir */
export function toCustomerRef(f: CustomerFormState): CustomerRef | null {
  if (f.mode === 'existing') return f.existingId ? { existingId: f.existingId } : null;
  return { create: { name: f.name, phone: f.phone, whatsappConsent: f.whatsappConsent } };
}

/** Yeni müşteri yaz ya da kayıtlı müşteriyi seç */
export function CustomerFields({
  value,
  onChange,
  customers,
  excludeId,
}: {
  value: CustomerFormState;
  onChange: (v: CustomerFormState) => void;
  customers: Customer[];
  excludeId?: string;
}) {
  const [q, setQ] = useState('');
  const set = (patch: Partial<CustomerFormState>) => onChange({ ...value, ...patch });

  const filtered = useMemo(() => {
    const needle = q.toLocaleLowerCase('tr-TR');
    return customers
      .filter((c) => c.id !== excludeId)
      .filter((c) => !needle || c.name.toLocaleLowerCase('tr-TR').includes(needle) || c.phone.includes(q.replace(/\D/g, '') || '~'))
      .slice(0, 30);
  }, [customers, q, excludeId]);

  return (
    <>
      <Segmented
        label="Müşteri"
        value={value.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: 'new', label: 'Yeni müşteri' },
          { value: 'existing', label: 'Kayıtlı müşteri' },
        ]}
      />
      {value.mode === 'new' ? (
        <>
          <Field label="Ad soyad">
            <TextInput value={value.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
          </Field>
          <Field label="Telefon" hint="Örnek: 0532 000 00 01">
            <TextInput
              value={value.phone}
              onChange={(e) => set({ phone: e.target.value })}
              inputMode="tel"
              type="tel"
              autoComplete="off"
            />
          </Field>
          <CheckRow checked={value.whatsappConsent} onChange={(v) => set({ whatsappConsent: v })}>
            WhatsApp'tan mesaj gönderilmesine izin verdi
          </CheckRow>
        </>
      ) : (
        <>
          <Field label="Müşteri ara">
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad ya da telefon" />
          </Field>
          <div className={s.stack}>
            {filtered.map((c) => (
              <label key={c.id} className={`${s.selectRow} ${value.existingId === c.id ? s.selectRowOn : ''}`}>
                <input
                  type="radio"
                  name="customer"
                  checked={value.existingId === c.id}
                  onChange={() => set({ existingId: c.id })}
                />
                <span className={s.grow}>
                  <span className={s.name}>{c.name}</span>
                  <br />
                  <span className={s.small}>{formatPhone(c.phone)}</span>
                </span>
              </label>
            ))}
            {filtered.length === 0 && <div className={s.muted}>Müşteri bulunamadı.</div>}
          </div>
        </>
      )}
    </>
  );
}
