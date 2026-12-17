import { useEffect, useState } from 'react';
import { repo } from '../../data/repo';
import { kmGecmisi } from '../../domain/arac';
import {
  BAKIM_ADI_EN_FAZLA,
  BAKIM_TUR_LISTESI,
  BAKIM_TURLERI,
  bakimAdi,
  bakimDurumu,
  sonBakimlar,
  sonrakiBakim,
  tahminiKm,
  type Bakim,
  type BakimTuru,
  type TakipDurumu,
} from '../../domain/bakim';
import type { Vehicle } from '../../domain/types';
import type { WorkOrderSummary } from '../../data/types';
import { useYetki } from '../../giris/yetki';
import { useQuery } from '../../hooks/useQuery';
import { dayKey, gunAyYil } from '../../lib/date';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { useAction, useConfirm } from '../../ui/feedback';
import { CheckRow, Field, Row, TextInput } from '../../ui/Fields';
import { Card, Section } from '../../ui/Layout';
import s from '../screens.module.css';
import b from './bakim.module.css';

export const DURUM_ADI: Record<TakipDurumu, string> = { gecti: 'Geçti', yaklasti: 'Yaklaştı', tamam: 'Zamanı var', yok: '' };

export function DurumEtiketi({ durum }: { durum: TakipDurumu }) {
  if (durum === 'yok') return null;
  return <span className={`${b.etiket} ${b[durum]}`}>{DURUM_ADI[durum]}</span>;
}

const kmYaz = (km: number) => `${km.toLocaleString('tr-TR')} km`;

/** "95.000 km ya da 12.03.2027" */
function sonrakiMetni(x: Pick<Bakim, 'sonrakiKm' | 'sonrakiTarih'>): string {
  return [x.sonrakiKm !== undefined ? kmYaz(x.sonrakiKm) : null, x.sonrakiTarih ? gunAyYil(x.sonrakiTarih) : null]
    .filter(Boolean)
    .join(' ya da ');
}

/** Araç detayı: her bakım türünün son kaydı, sonraki bakım ve durumu; "Bakım işle" */
export function BakimBolumu({ vehicle, workOrders }: { vehicle: Vehicle; workOrders: WorkOrderSummary[] }) {
  const { data: bakimlar = [] } = useQuery(() => repo.listBakimlar(vehicle.id), [vehicle.id]);
  const [isleAcik, setIsleAcik] = useState(false);
  const [gecmisAcik, setGecmisAcik] = useState(false);
  const run = useAction();
  const confirm = useConfirm();
  const { rol } = useYetki();
  const bugun = dayKey();

  const okumalar = [
    ...kmGecmisi(workOrders).map((k) => ({ tarih: dayKey(k.date), km: k.km })),
    ...bakimlar.filter((x) => x.yapilanKm !== undefined).map((x) => ({ tarih: x.yapilanTarih, km: x.yapilanKm! })),
  ];
  // Araç kaydındaki km'nin ölçüldüğü gün bilinmez: tahminde yalnız alt sınır
  const km = tahminiKm(okumalar, bugun, vehicle.km);
  // Formu tahminle değil, bilinen en yüksek gerçek okumayla doldur (tahmin kayda geçmesin)
  const bilinen = [...okumalar.map((o) => o.km), ...(vehicle.km !== undefined ? [vehicle.km] : [])];
  const gercekKm = bilinen.length ? Math.max(...bilinen) : null;
  const son = sonBakimlar(bakimlar);

  const sil = async (x: Bakim) => {
    const ok = await confirm({
      title: 'Bakım kaydı silinsin mi?',
      message: `${bakimAdi(x)} · ${gunAyYil(x.yapilanTarih)}`,
      confirmText: 'Sil',
    });
    if (ok) await run(() => repo.bakimSil(x.id), 'Bakım kaydı silindi');
  };

  return (
    <Section title="Bakım" action={<Button variant="ghost" small onClick={() => setIsleAcik(true)}>+ Bakım işle</Button>}>
      <Card>
        {son.length === 0 ? (
          <div className={s.small}>Bakım kaydı yok. Yağ, filtre ya da triger değişince "Bakım işle"ye basın; sonraki bakım zamanı kendiliğinden hesaplanır.</div>
        ) : (
          son.map((x) => {
            const d = bakimDurumu(x, km, bugun);
            const sonraki = sonrakiMetni(x);
            return (
              <div key={x.id} className={b.kalem}>
                <div className={b.kalemUst}>
                  <span className={b.kalemAd}>{bakimAdi(x)}</span>
                  <DurumEtiketi durum={d.durum} />
                </div>
                <div className={s.small}>
                  Son: {gunAyYil(x.yapilanTarih)}
                  {x.yapilanKm !== undefined ? ` · ${kmYaz(x.yapilanKm)}` : ''}
                </div>
                {sonraki && <div className={s.small}>Sonraki: {sonraki}</div>}
              </div>
            );
          })
        )}
        {km !== null && son.some((x) => x.sonrakiKm !== undefined) && (
          <div className={s.small} style={{ marginTop: 8 }}>Tahmini güncel km: {kmYaz(km)}</div>
        )}
      </Card>
      {bakimlar.length > son.length || (bakimlar.length > 0 && gecmisAcik) ? (
        <Button variant="ghost" block onClick={() => setGecmisAcik((v) => !v)}>
          {gecmisAcik ? 'Bakım geçmişini gizle' : `Bakım geçmişi (${bakimlar.length})`}
        </Button>
      ) : null}
      {gecmisAcik && (
        <Card>
          {bakimlar.map((x) => (
            <div key={x.id} className={b.kalem}>
              <div className={b.kalemUst}>
                <span className={b.kalemAd}>{bakimAdi(x)}</span>
                {rol === 'sahip' && <Button variant="ghost" small onClick={() => sil(x)}>Sil</Button>}
              </div>
              <div className={s.small}>
                {gunAyYil(x.yapilanTarih)}
                {x.yapilanKm !== undefined ? ` · ${kmYaz(x.yapilanKm)}` : ''}
                {x.not ? ` · ${x.not}` : ''}
              </div>
            </div>
          ))}
        </Card>
      )}
      <BakimIsleSheet open={isleAcik} onClose={() => setIsleAcik(false)} vehicle={vehicle} km={gercekKm} tahmin={km} />
    </Section>
  );
}

interface KalemFormu {
  secili: boolean;
  ad: string;
  sonrakiKm: string;
  sonrakiTarih: string;
}

const bosKalemler = () =>
  Object.fromEntries(BAKIM_TUR_LISTESI.map((t) => [t, { secili: false, ad: '', sonrakiKm: '', sonrakiTarih: '' }])) as Record<BakimTuru, KalemFormu>;

function varsayilan(tur: BakimTuru, tarih: string, km: string): Pick<KalemFormu, 'sonrakiKm' | 'sonrakiTarih'> {
  const n = sonrakiBakim(tur, tarih || dayKey(), km ? Number(km) : undefined);
  return { sonrakiKm: n.sonrakiKm !== undefined ? String(n.sonrakiKm) : '', sonrakiTarih: n.sonrakiTarih ?? '' };
}

/** Bakım işle: kalemleri seç, km ve tarih; sonraki bakım varsayılan aralıkla dolar, değiştirilebilir */
function BakimIsleSheet({ open, onClose, vehicle, km, tahmin }: {
  open: boolean; onClose: () => void; vehicle: Vehicle;
  /** Bilinen en yüksek gerçek okuma (forma dolar) */
  km: number | null;
  /** Yalnız bilgi: tahmini güncel km */
  tahmin: number | null;
}) {
  const run = useAction();
  const [tarih, setTarih] = useState(dayKey());
  const [yapilanKm, setYapilanKm] = useState('');
  const [not, setNot] = useState('');
  const [kalemler, setKalemler] = useState(bosKalemler);

  useEffect(() => {
    if (!open) return;
    setTarih(dayKey());
    setYapilanKm(km !== null ? String(km) : '');
    setNot('');
    setKalemler(bosKalemler());
    // km yalnız açılışta alınır; açıkken değişmesi formu sıfırlamasın
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Tarih ya da km değişince seçili kalemlerin sonraki değerleri yeniden hesaplanır
  const yenidenHesapla = (t: string, k: string) =>
    setKalemler((o) => {
      const yeni = { ...o };
      for (const tur of BAKIM_TUR_LISTESI) if (yeni[tur].secili) yeni[tur] = { ...yeni[tur], ...varsayilan(tur, t, k) };
      return yeni;
    });

  const sec = (tur: BakimTuru, secili: boolean) =>
    setKalemler((o) => ({ ...o, [tur]: { ...o[tur], secili, ...(secili ? varsayilan(tur, tarih, yapilanKm) : {}) } }));
  const degistir = (tur: BakimTuru, alan: keyof KalemFormu, deger: string) => setKalemler((o) => ({ ...o, [tur]: { ...o[tur], [alan]: deger } }));

  const submit = async () => {
    const ok = await run(
      () =>
        repo.bakimIsle({
          aracId: vehicle.id,
          yapilanTarih: tarih,
          yapilanKm: yapilanKm ? Number(yapilanKm) : undefined,
          not: not.trim() || undefined,
          kalemler: BAKIM_TUR_LISTESI.filter((t) => kalemler[t].secili).map((t) => ({
            tur: t,
            ad: t === 'diger' ? kalemler[t].ad : undefined,
            sonrakiKm: kalemler[t].sonrakiKm ? Number(kalemler[t].sonrakiKm) : undefined,
            sonrakiTarih: kalemler[t].sonrakiTarih || undefined,
          })),
        }),
      'Bakım kaydedildi',
    );
    if (ok) onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Bakım işle"
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" variant="primary">Kaydet</Button>
        </>
      }
    >
      <Row>
        <Field label="Tarih">
          <TextInput type="date" value={tarih} max={dayKey()} onChange={(e) => { setTarih(e.target.value); yenidenHesapla(e.target.value, yapilanKm); }} />
        </Field>
        <Field label="Araç km" hint={tahmin !== null && km !== null && tahmin > km ? `Göstergeye bakın. Tahmin ≈ ${kmYaz(tahmin)}` : 'Göstergedeki km'}>
          <TextInput
            value={yapilanKm}
            inputMode="numeric"
            onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setYapilanKm(v); yenidenHesapla(tarih, v); }}
          />
        </Field>
      </Row>
      <Field label="Yapılanlar" group>
        <div>
          {BAKIM_TUR_LISTESI.map((tur) => {
            const k = kalemler[tur];
            const a = BAKIM_TURLERI[tur];
            return (
              <div key={tur}>
                <CheckRow checked={k.secili} onChange={(v) => sec(tur, v)}>{a.ad}</CheckRow>
                {k.secili && (
                  <div className={b.ayrinti}>
                    {tur === 'diger' && (
                      <Field label="Ne yapıldı?">
                        <TextInput value={k.ad} maxLength={BAKIM_ADI_EN_FAZLA} onChange={(e) => degistir(tur, 'ad', e.target.value)} placeholder="Örn. Debriyaj seti" />
                      </Field>
                    )}
                    <Row>
                      <Field label="Sonraki km">
                        <TextInput value={k.sonrakiKm} inputMode="numeric" onChange={(e) => degistir(tur, 'sonrakiKm', e.target.value.replace(/\D/g, ''))} />
                      </Field>
                      <Field label="Sonraki tarih">
                        <TextInput type="date" value={k.sonrakiTarih} onChange={(e) => degistir(tur, 'sonrakiTarih', e.target.value)} />
                      </Field>
                    </Row>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Field>
      <Field label="Not (isteğe bağlı)">
        <TextInput value={not} maxLength={500} onChange={(e) => setNot(e.target.value)} placeholder="Örn. 5W-30, 4 litre" />
      </Field>
    </BottomSheet>
  );
}
