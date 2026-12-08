import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { repo, type CustomerInput } from '../data/repo';
import { CUSTOMER_SOURCE_LABELS, type Customer, type CustomerSource } from '../domain/types';
import { formatPhone } from '../lib/phone';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { useAction } from '../ui/feedback';
import { CheckRow, Field, Segmented, Select, TextArea, TextInput } from '../ui/Fields';
import s from './panel.module.css';

type Form = {
  name: string;
  phone: string;
  whatsappConsent: boolean;
  phone2: string;
  birthday: string;
  address: string;
  city: string;
  district: string;
  kind: 'bireysel' | 'firma';
  companyTitle: string;
  taxOffice: string;
  taxNo: string;
  source: CustomerSource | '';
  sourceNote: string;
  note: string;
  kvkk: boolean;
  kampanya: boolean;
};

function formuDoldur(c?: Customer): Form {
  return {
    name: c?.name ?? '',
    phone: c ? formatPhone(c.phone) : '',
    whatsappConsent: c?.whatsappConsent ?? true,
    phone2: c?.phone2 ? formatPhone(c.phone2) : '',
    birthday: c?.birthday ?? '',
    address: c?.address ?? '',
    city: c?.city ?? '',
    district: c?.district ?? '',
    kind: c?.kind ?? 'bireysel',
    companyTitle: c?.companyTitle ?? '',
    taxOffice: c?.taxOffice ?? '',
    taxNo: c?.taxNo ?? '',
    source: c?.source ?? '',
    sourceNote: c?.sourceNote ?? '',
    note: c?.note ?? '',
    kvkk: !!c?.kvkkConsentAt,
    kampanya: !!c?.campaignConsentAt,
  };
}

/** Ad, telefon ve WhatsApp dışında dolu bir alan var mı? (Varsa "Diğer bilgiler" açık gelir.) */
export function ekBilgiVarMi(c?: Customer): boolean {
  if (!c) return false;
  return Boolean(
    c.phone2 || c.birthday || c.address || c.city || c.district || c.kind === 'firma' || c.companyTitle ||
      c.taxOffice || c.taxNo || c.source || c.sourceNote || c.note || c.kvkkConsentAt || c.campaignConsentAt,
  );
}

/**
 * Müşteri formu (yeni ya da düzenleme). Önce yalnız ad, telefon ve WhatsApp görünür; geri kalanı
 * "Diğer bilgiler" altında katlıdır. İzin kutuları: işaretlenince o anın tarihi,
 * kaldırılınca null gönderilir; önceden işaretli kutu dokunulmadıysa eski tarih korunur.
 */
export function MusteriFormu({
  open,
  onClose,
  musteri,
  onKaydedildi,
}: {
  open: boolean;
  onClose: () => void;
  musteri?: Customer;
  onKaydedildi?: (c: Customer) => void;
}) {
  const [f, setF] = useState<Form>(() => formuDoldur(musteri));
  const [mukerrer, setMukerrer] = useState<Customer | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [detayAcik, setDetayAcik] = useState(() => ekBilgiVarMi(musteri));
  const run = useAction();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((o) => ({ ...o, [k]: v }));

  useEffect(() => {
    if (open) {
      setF(formuDoldur(musteri));
      setDetayAcik(ekBilgiVarMi(musteri));
    }
  }, [open, musteri]);

  // Mükerrer telefon uyarısı (yazmayı bitirince bir kez sorulur)
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      repo
        .findCustomerByPhone(f.phone)
        .then((c) => setMukerrer(c && c.id !== musteri?.id ? c : null))
        .catch(() => setMukerrer(null));
    }, 400);
    return () => clearTimeout(t);
  }, [f.phone, open, musteri?.id]);

  const izin = (isaretli: boolean, eski?: string) => (isaretli ? (eski ?? new Date().toISOString()) : null);

  const kaydet = async () => {
    const girdi: CustomerInput = {
      name: f.name,
      phone: f.phone,
      whatsappConsent: f.whatsappConsent,
      phone2: f.phone2,
      birthday: f.birthday,
      address: f.address,
      city: f.city,
      district: f.district,
      kind: f.kind,
      companyTitle: f.companyTitle,
      taxOffice: f.taxOffice,
      taxNo: f.taxNo,
      source: f.source || null,
      sourceNote: f.sourceNote,
      note: f.note,
      kvkkConsentAt: izin(f.kvkk, musteri?.kvkkConsentAt),
      campaignConsentAt: izin(f.kampanya, musteri?.campaignConsentAt),
    };
    setKaydediliyor(true);
    let kayit: Customer | undefined;
    const ok = await run(async () => {
      if (musteri) await repo.updateCustomer(musteri.id, girdi);
      else kayit = await repo.createCustomer(girdi);
    }, musteri ? 'Müşteri kaydedildi' : 'Müşteri eklendi');
    setKaydediliyor(false);
    if (ok) {
      if (kayit) onKaydedildi?.(kayit);
      onClose();
    }
  };

  return (
    <BottomSheet
      open={open}
      title={musteri ? 'Müşteriyi düzenle' : 'Yeni müşteri'}
      onClose={onClose}
      onSubmit={kaydet}
      footer={
        <Button type="submit" variant="primary" block disabled={kaydediliyor}>
          Kaydet
        </Button>
      }
    >
      <Field label="Ad soyad">
        <TextInput value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="off" />
      </Field>
      <Field label="Telefon">
        <TextInput value={f.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" placeholder="0532 000 00 00" />
      </Field>
      {mukerrer && (
        <p className={s.uyari} role="status">
          Bu numara {mukerrer.name} adına kayıtlı. <Link to={`/musteri/${mukerrer.id}`} onClick={onClose}>O kaydı aç</Link>
        </p>
      )}
      <CheckRow checked={f.whatsappConsent} onChange={(v) => set('whatsappConsent', v)}>
        WhatsApp bu numarada
      </CheckRow>

      {!detayAcik ? (
        <Button variant="ghost" block onClick={() => setDetayAcik(true)}>
          + Diğer bilgiler (adres, firma, not…)
        </Button>
      ) : (
        <>
          <h3 className={s.formBaslik}>Diğer bilgiler</h3>
          <Field label="İkinci telefon (isteğe bağlı)">
            <TextInput value={f.phone2} onChange={(e) => set('phone2', e.target.value)} inputMode="tel" />
          </Field>
          <Field label="Doğum günü (isteğe bağlı)">
            <TextInput type="date" value={f.birthday} onChange={(e) => set('birthday', e.target.value)} />
          </Field>

          <h3 className={s.formBaslik}>Adres</h3>
          <Field label="Adres">
            <TextInput value={f.address} onChange={(e) => set('address', e.target.value)} />
          </Field>
          <div className={s.ikili}>
            <Field label="İl">
              <TextInput value={f.city} onChange={(e) => set('city', e.target.value)} />
            </Field>
            <Field label="İlçe">
              <TextInput value={f.district} onChange={(e) => set('district', e.target.value)} />
            </Field>
          </div>

          <h3 className={s.formBaslik}>Bireysel / firma</h3>
          <Segmented
            label="Müşteri türü"
            value={f.kind}
            onChange={(v) => set('kind', v)}
            options={[
              { value: 'bireysel', label: 'Bireysel' },
              { value: 'firma', label: 'Firma' },
            ]}
          />
          {f.kind === 'firma' && (
            <>
              <Field label="Unvan">
                <TextInput value={f.companyTitle} onChange={(e) => set('companyTitle', e.target.value)} />
              </Field>
              <div className={s.ikili}>
                <Field label="Vergi dairesi">
                  <TextInput value={f.taxOffice} onChange={(e) => set('taxOffice', e.target.value)} />
                </Field>
                <Field label="Vergi no">
                  <TextInput value={f.taxNo} onChange={(e) => set('taxNo', e.target.value)} inputMode="numeric" />
                </Field>
              </div>
            </>
          )}

          <h3 className={s.formBaslik}>Bizi nereden buldu?</h3>
          <Field label="Kaynak">
            <Select value={f.source} onChange={(e) => set('source', e.target.value as CustomerSource | '')}>
              <option value="">Seçilmedi</option>
              {(Object.keys(CUSTOMER_SOURCE_LABELS) as CustomerSource[]).map((k) => (
                <option key={k} value={k}>
                  {CUSTOMER_SOURCE_LABELS[k]}
                </option>
              ))}
            </Select>
          </Field>
          {f.source && (
            <Field label={f.source === 'tavsiye' ? 'Kim önerdi?' : 'Not'}>
              <TextInput value={f.sourceNote} onChange={(e) => set('sourceNote', e.target.value)} />
            </Field>
          )}

          <h3 className={s.formBaslik}>İzinler</h3>
          <CheckRow checked={f.kvkk} onChange={(v) => set('kvkk', v)}>
            KVKK açık rızası alındı
          </CheckRow>
          <CheckRow checked={f.kampanya} onChange={(v) => set('kampanya', v)}>
            Kampanya bildirimi izni var
          </CheckRow>

          <h3 className={s.formBaslik}>Not</h3>
          <Field label="Not">
            <TextArea value={f.note} onChange={(e) => set('note', e.target.value)} rows={3} />
          </Field>
        </>
      )}
    </BottomSheet>
  );
}
