import { useState } from 'react';
import { MESLEKLER } from '../../supabase/functions/demo-talebi/mantik';
import { DEMO_DURUMLARI, type DemoDurumu, type DemoTalepSatiri } from '../data/demoTalep';
import { demoTalepRepo } from '../data/repo';
import { usePlatformYoneticisi } from '../giris/platform';
import { formatDateTime } from '../lib/format';
import { formatPhone } from '../lib/phone';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { useAction } from '../ui/feedback';
import { Field, Select, TextArea } from '../ui/Fields';
import { Card, EmptyState, Loading, Screen } from '../ui/Layout';
import { useSayfali } from './useSayfali';
import s from './panel.module.css';

const DURUMLAR = Object.entries(DEMO_DURUMLARI) as [DemoDurumu, string][];

/** Tanıtım sayfasındaki formdan gelen talepler. Yalnız platform yöneticisi; sunucu da denetler. */
export function DemoTalepleriSayfasi() {
  const yonetici = usePlatformYoneticisi();
  if (yonetici) return <Liste />;
  return (
    <Screen title="Demo talepleri" back>
      {yonetici === undefined ? <Loading /> : <EmptyState title="Bu sayfayı yalnız wafmobil yöneticisi görür." />}
    </Screen>
  );
}

function Liste() {
  const [durum, setDurum] = useState<DemoDurumu | null>(null);
  const [surum, setSurum] = useState(0);
  const [secili, setSecili] = useState<DemoTalepSatiri | null>(null);
  const { satirlar, yukleniyor, dahaVar, dahaFazla, hata } = useSayfali((p) => demoTalepRepo!.listele(durum, p), [durum, surum]);

  return (
    <Screen title="Demo talepleri" back>
      <div className={s.suzgec} role="group" aria-label="Duruma göre süz">
        {([[null, 'Hepsi'], ...DURUMLAR] as [DemoDurumu | null, string][]).map(([d, ad]) => (
          <button key={ad} type="button" className={durum === d ? s.cipAktif : s.cip} aria-pressed={durum === d} onClick={() => setDurum(d)}>
            {ad}
          </button>
        ))}
      </div>
      {hata ? (
        <EmptyState title="Talepler yüklenemedi." text={hata instanceof Error ? hata.message : undefined}>
          <Button onClick={() => setSurum((n) => n + 1)}>Tekrar dene</Button>
        </EmptyState>
      ) : yukleniyor && !satirlar.length ? (
        <Loading />
      ) : !satirlar.length ? (
        <EmptyState title={durum ? 'Bu durumda talep yok.' : 'Henüz demo talebi yok.'} />
      ) : (
        satirlar.map((d) => (
          <Card key={d.id}>
            <h2 className={s.demoBaslik}>
              {d.dukkanAdi} <span className={d.durum === 'yeni' ? s.demoYeni : s.demoDurum}>{DEMO_DURUMLARI[d.durum]}</span>
            </h2>
            <div>
              {d.adSoyad}, {d.sehir}. {MESLEKLER[d.meslek as keyof typeof MESLEKLER] ?? d.meslek}
              {d.calisanSayisi && `, ${d.calisanSayisi} kişi`}
            </div>
            <div className={s.demoTarih}>{formatDateTime(d.olusturma)}</div>
            {d.not && <p className={s.not}>{d.not}</p>}
            {d.yoneticiNotu && <p className={s.not}><strong>Notunuz:</strong> {d.yoneticiNotu}</p>}
            <div className={s.dugmeler}>
              <a className={s.demoAra} href={`tel:+${d.telefon}`}>Ara: {formatPhone(d.telefon)}</a>
              <Button onClick={() => setSecili(d)}>Durum ve not</Button>
            </div>
          </Card>
        ))
      )}
      {dahaVar && !hata && (
        <Button block disabled={yukleniyor} onClick={dahaFazla}>
          Daha fazla göster
        </Button>
      )}
      {secili && (
        <Duzenle
          talep={secili}
          kapat={() => setSecili(null)}
          kaydedildi={() => {
            setSecili(null);
            setSurum((n) => n + 1);
          }}
        />
      )}
    </Screen>
  );
}

function Duzenle({ talep, kapat, kaydedildi }: { talep: DemoTalepSatiri; kapat: () => void; kaydedildi: () => void }) {
  const run = useAction();
  const [durum, setDurum] = useState(talep.durum);
  const [not, setNot] = useState(talep.yoneticiNotu);
  const [bekle, setBekle] = useState(false);

  const kaydet = async () => {
    if (bekle) return;
    setBekle(true);
    if (await run(() => demoTalepRepo!.guncelle(talep.id, durum, not), 'Kaydedildi')) kaydedildi();
    else setBekle(false);
  };

  return (
    <BottomSheet
      open
      title={talep.dukkanAdi}
      onClose={kapat}
      onSubmit={() => void kaydet()}
      footer={
        <Button type="submit" variant="primary" disabled={bekle}>
          Kaydet
        </Button>
      }
    >
      <Field label="Durum">
        <Select value={durum} onChange={(e) => setDurum(e.target.value as DemoDurumu)}>
          {DURUMLAR.map(([d, ad]) => (
            <option key={d} value={d}>
              {ad}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Notunuz" hint="Yalnız siz görürsünüz.">
        <TextArea rows={4} maxLength={1000} value={not} onChange={(e) => setNot(e.target.value)} />
      </Field>
    </BottomSheet>
  );
}
