/** Randevu ayarları (yalnız dükkân sahibi): aralık kapasiteleri, kapalı günler ve tarihler */
import { useEffect, useState } from 'react';
import { RepoError, talepRepo } from '../data/repo';
import type { RandevuAyarlari } from '../data/talep';
import { useYetki } from '../giris/yetki';
import { useQuery } from '../hooks/useQuery';
import { dayKey, formatDayKey } from '../lib/date';
import { Button } from '../ui/Button';
import { useAction } from '../ui/feedback';
import { Field, TextInput } from '../ui/Fields';
import { Card, EmptyState, Loading, Screen, Section } from '../ui/Layout';
import p from './panel.module.css';
import s from './talep.module.css';
import { YalnizBulutta } from './talepOrtak';

/** Pazartesiden başlayarak; değer JS getDay() (0 = Pazar) */
const HAFTA_GUNLERI: [number, string][] = [
  [1, 'Pzt'],
  [2, 'Sal'],
  [3, 'Çar'],
  [4, 'Per'],
  [5, 'Cum'],
  [6, 'Cmt'],
  [0, 'Paz'],
];

export function RandevuAyarlariSayfasi() {
  const y = useYetki();
  if (!talepRepo) return <YalnizBulutta baslik="Randevu ayarları" />;
  if (y.rol !== 'sahip')
    return (
      <Screen title="Randevu ayarları" back>
        <EmptyState title="Bu ayarı dükkân sahibi değiştirir." />
      </Screen>
    );
  return <Form />;
}

function kapasiteSayisi(v: string): number {
  const n = Number(v);
  if (!v.trim() || !Number.isInteger(n) || n < 0 || n > 50) throw new RepoError('Kapasite 0 ile 50 arasında olmalı.');
  return n;
}

function Form() {
  const run = useAction();
  const { data } = useQuery(() => talepRepo!.randevuAyarlari(), []);
  const [sabah, setSabah] = useState('');
  const [ogle, setOgle] = useState('');
  const [kapaliGunler, setKapaliGunler] = useState<number[]>([]);
  const [kapaliTarihler, setKapaliTarihler] = useState<string[]>([]);
  const [yeniTarih, setYeniTarih] = useState('');
  const [kayit, setKayit] = useState(false);

  useEffect(() => {
    if (!data) return;
    setSabah(String(data.sabahKapasite));
    setOgle(String(data.ogleKapasite));
    setKapaliGunler(data.kapaliGunler);
    setKapaliTarihler(data.kapaliTarihler);
  }, [data]);

  if (!data) return <Screen title="Randevu ayarları" back><Loading /></Screen>;

  const gunDegistir = (g: number) => setKapaliGunler((l) => (l.includes(g) ? l.filter((x) => x !== g) : [...l, g].sort()));
  const tarihEkle = () => {
    if (!yeniTarih || kapaliTarihler.includes(yeniTarih)) return;
    setKapaliTarihler((l) => [...l, yeniTarih].sort());
    setYeniTarih('');
  };

  const kaydet = async () => {
    setKayit(true);
    await run(async () => {
      const a: RandevuAyarlari = { sabahKapasite: kapasiteSayisi(sabah), ogleKapasite: kapasiteSayisi(ogle), kapaliGunler, kapaliTarihler };
      await talepRepo!.randevuAyarlariniGuncelle(a);
    }, 'Randevu ayarları kaydedildi');
    setKayit(false);
  };

  return (
    <Screen title="Randevu ayarları" back>
      <div className={s.liste}>
        <Section title="Kaç araç alınır?">
          <Card>
            <div className={p.ikili}>
              <Field label="Sabah">
                <TextInput type="number" inputMode="numeric" min={0} max={50} value={sabah} onChange={(e) => setSabah(e.target.value)} />
              </Field>
              <Field label="Öğleden sonra">
                <TextInput type="number" inputMode="numeric" min={0} max={50} value={ogle} onChange={(e) => setOgle(e.target.value)} />
              </Field>
            </div>
            <p className={s.soluk}>Yalnız onaylanmış randevular yer kaplar. 0 = o aralıkta randevu alınmaz.</p>
          </Card>
        </Section>

        <Section title="Kapalı günler">
          <div className={s.haftaGunleri} role="group" aria-label="Kapalı günler">
            {HAFTA_GUNLERI.map(([g, ad]) => (
              <button
                key={g}
                type="button"
                className={kapaliGunler.includes(g) ? p.cipAktif : p.cip}
                aria-pressed={kapaliGunler.includes(g)}
                onClick={() => gunDegistir(g)}
              >
                {ad}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Kapalı tarihler (tatil, bayram)">
          <Card>
            <div className={s.liste}>
              <div className={s.gezinti}>
                <TextInput type="date" min={dayKey()} value={yeniTarih} onChange={(e) => setYeniTarih(e.target.value)} aria-label="Kapalı tarih" />
                <Button onClick={tarihEkle} disabled={!yeniTarih}>
                  Ekle
                </Button>
              </div>
              {kapaliTarihler.length === 0 && <span className={s.soluk}>Kapalı tarih yok.</span>}
              {kapaliTarihler.map((t) => (
                <div key={t} className={s.satir}>
                  <span>{formatDayKey(t)}</span>
                  <span />
                  <Button small variant="ghost" onClick={() => setKapaliTarihler((l) => l.filter((x) => x !== t))}>
                    Çıkar
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </Section>

        <Button variant="primary" block onClick={kaydet} disabled={kayit}>
          Kaydet
        </Button>
      </div>
    </Screen>
  );
}
