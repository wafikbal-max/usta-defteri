/** Talepler: durum süzgeci, arama, sayfalı liste; telefonla gelen talebi kaydetme */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { talepRepo } from '../data/repo';
import type { TalepDurumu } from '../domain/talep';
import { TALEP_DURUM_ETIKETLERI } from '../domain/talep';
import { formatShortDate } from '../lib/format';
import { Button } from '../ui/Button';
import { Card, EmptyState, Loading, Screen } from '../ui/Layout';
import { Plate } from '../ui/Plate';
import p from './panel.module.css';
import s from './talep.module.css';
import { DurumEtiketi, YalnizBulutta } from './talepOrtak';
import { IsAltSekmeleri } from './IsAltSekmeleri';
import { TelefonTalebiSheet } from './TelefonTalebiSheet';
import { useSayfali } from './useSayfali';

type Suzgec = TalepDurumu | 'acik';
const SUZGECLER: [Suzgec, string][] = [
  ['acik', 'Açık'],
  ['yeni', 'Yeni'],
  ['cevaplandi', 'Cevaplandı'],
  ['randevu_alindi', 'Randevu alındı'],
  ['kapandi', 'Kapandı'],
  ['is_emrine_dondu', 'İş emrine döndü'],
  ['iptal', 'İptal'],
];

export function TaleplerSayfasi() {
  if (!talepRepo) return <YalnizBulutta baslik="Talepler" />;
  return <Liste />;
}

function Liste() {
  const navigate = useNavigate();
  const [suzgec, setSuzgec] = useState<Suzgec>('acik');
  const [ara, setAra] = useState('');
  const [telefonAcik, setTelefonAcik] = useState(false);
  const { satirlar, yukleniyor, dahaVar, dahaFazla } = useSayfali(
    (sayfa) => talepRepo!.talepleriListele({ ...sayfa, durum: suzgec, arama: ara.trim() || undefined }),
    [suzgec, ara],
  );

  return (
    <Screen
      title="Talepler"
      action={
        <Button variant="primary" onClick={() => setTelefonAcik(true)}>
          + Telefonla gelen talep
        </Button>
      }
    >
      <IsAltSekmeleri />
      <div className={p.araclar}>
        <input className={p.ara} type="search" value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Müşteri, plaka ya da sorun" aria-label="Talep ara" />
        <div className={p.suzgec} role="group" aria-label="Durum">
          {SUZGECLER.map(([d, etiket]) => (
            <button key={d} type="button" className={suzgec === d ? p.cipAktif : p.cip} aria-pressed={suzgec === d} onClick={() => setSuzgec(d)}>
              {etiket}
            </button>
          ))}
        </div>
      </div>

      {yukleniyor && satirlar.length === 0 ? (
        <Loading />
      ) : satirlar.length === 0 ? (
        <EmptyState title="Talep yok" text={ara ? 'Aramanıza uyan talep bulunamadı.' : 'Müşteriler uygulamadan talep açtığında burada görünür.'} />
      ) : (
        <div className={s.liste}>
          {satirlar.map((r) => (
            <Card key={r.talep.id} onClick={() => navigate(`/talep/${r.talep.id}`)}>
              <div className={s.satir}>
                {r.arac ? <Plate plate={r.arac.plaka} size="sm" /> : <span className={s.genelSoru}>Genel soru</span>}
                <div className={s.satirGovde}>
                  <strong className={s.tekSatir}>
                    {r.okunmamis && <span className={s.okunmamis} aria-label="Okunmamış" />}
                    {r.musteri.ad}
                  </strong>
                  <span className={s.tekSatir}>{r.talep.aciklama}</span>
                  {r.sonMesaj && (
                    <span className={`${s.soluk} ${s.tekSatir}`}>
                      {r.sonMesaj.gonderenTur === 'musteri' ? 'Müşteri: ' : 'Siz: '}
                      {r.sonMesaj.metin}
                    </span>
                  )}
                </div>
                <div className={s.satirSag}>
                  <DurumEtiketi durum={r.talep.durum} etiket={TALEP_DURUM_ETIKETLERI[r.talep.durum]} />
                  <span className={s.soluk}>
                    {formatShortDate(r.talep.guncelleme)}
                    {r.medyaSayisi > 0 && ` · ${r.medyaSayisi} dosya`}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {dahaVar && (
        <Button className={p.dahaFazla} onClick={dahaFazla} disabled={yukleniyor}>
          Daha fazla göster
        </Button>
      )}
      <TelefonTalebiSheet
        open={telefonAcik}
        onClose={() => setTelefonAcik(false)}
        onKaydedildi={(id) => {
          setTelefonAcik(false);
          navigate(`/talep/${id}`);
        }}
      />
    </Screen>
  );
}
