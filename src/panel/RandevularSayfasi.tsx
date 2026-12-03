/** Randevular: bekleyen istekler, gün / hafta görünümü, onay, öneri, geldi → iş emri */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { talepRepo } from '../data/repo';
import type { RandevuSatiri } from '../data/talep';
import { ARALIK_ETIKETLERI, haftaAraligi, RANDEVU_DURUM_ETIKETLERI, randevuEylemleri, randevulariGrupla } from '../domain/talep';
import { useQuery } from '../hooks/useQuery';
import { addDays, dayKey, formatDayKey } from '../lib/date';
import { Button } from '../ui/Button';
import { useAction, useConfirm } from '../ui/feedback';
import { Segmented } from '../ui/Fields';
import { Card, EmptyState, Loading, Screen, Section } from '../ui/Layout';
import { Plate } from '../ui/Plate';
import { IsAltSekmeleri } from './IsAltSekmeleri';
import { KmSheet } from './KmSheet';
import p from './panel.module.css';
import { RandevuFormu } from './RandevuFormu';
import s from './talep.module.css';
import { DurumEtiketi, useTazele, YalnizBulutta } from './talepOrtak';

type Gorunum = 'gun' | 'hafta';

export function RandevularSayfasi() {
  if (!talepRepo) return <YalnizBulutta baslik="Randevular" />;
  return <Takvim />;
}

function Takvim() {
  const t = talepRepo!;
  const navigate = useNavigate();
  const run = useAction();
  const confirm = useConfirm();
  const bugun = dayKey();
  const [anahtar, tazele] = useTazele();
  const [gorunum, setGorunum] = useState<Gorunum>('gun');
  const [gun, setGun] = useState(bugun);
  const [yeniAcik, setYeniAcik] = useState(false);
  const [oneriId, setOneriId] = useState<string | null>(null);
  const [geldiId, setGeldiId] = useState<string | null>(null);

  const aralik = gorunum === 'gun' ? { baslangic: gun, bitis: gun } : haftaAraligi(gun);
  const { data: liste, loading } = useQuery(() => t.randevulariListele(aralik.baslangic, aralik.bitis), [aralik.baslangic, aralik.bitis, anahtar]);
  const { data: istekler } = useQuery(() => t.bekleyenRandevuIstekleri(), [anahtar]);

  const kaydir = (yon: 1 | -1) => setGun((g) => addDays(g, yon * (gorunum === 'gun' ? 1 : 7)));

  const onayla = async (id: string) => {
    if (await run(() => t.randevuOnayla(id), 'Randevu onaylandı')) tazele();
  };
  const gelmedi = async (id: string) => {
    if (await confirm({ title: 'Müşteri gelmedi mi?', confirmText: 'Gelmedi' })) if (await run(() => t.randevuGelmedi(id), 'Kaydedildi')) tazele();
  };
  const iptal = async (id: string) => {
    if (await confirm({ title: 'Randevu iptal edilsin mi?', confirmText: 'İptal et', danger: true }))
      if (await run(() => t.randevuIptal(id), 'Randevu iptal edildi')) tazele();
  };
  const geldi = async (km?: number) => {
    const id = geldiId;
    setGeldiId(null);
    if (!id) return;
    let ieId = '';
    const ok = await run(async () => {
      ieId = await t.randevudanIsEmriAc(id, km);
    }, 'İş emri açıldı');
    if (ok) navigate(`/is-emri/${ieId}`);
  };

  const kart = (r: RandevuSatiri) => {
    const e = randevuEylemleri(r.randevu.durum, r.randevu.gun <= bugun);
    return (
      <Card key={r.randevu.id}>
        <div className={s.liste}>
          <div className={s.satir}>
            <Plate plate={r.arac.plaka} size="sm" />
            <div className={s.satirGovde}>
              <strong className={s.tekSatir}>{r.musteri.ad}</strong>
              <span className={`${s.soluk} ${s.tekSatir}`}>{r.talep?.aciklama ?? r.randevu.not ?? `${r.arac.marka} ${r.arac.model}`}</span>
            </div>
            <DurumEtiketi durum={r.randevu.durum} etiket={RANDEVU_DURUM_ETIKETLERI[r.randevu.durum]} />
          </div>
          {(r.gunKapali || r.kapasiteAsildi) && (
            <div className={s.etiketler}>
              {r.gunKapali && <span className={s.kapaliEtiket}>Bu gün kapalı</span>}
              {r.kapasiteAsildi && <span className={s.uyariEtiket}>Kapasite aşıldı</span>}
            </div>
          )}
          {r.randevu.durum === 'baska_zaman_onerildi' && r.randevu.onerilenGun && (
            <span className={s.soluk}>
              Önerilen: {formatDayKey(r.randevu.onerilenGun)} {r.randevu.onerilenAralik ? ARALIK_ETIKETLERI[r.randevu.onerilenAralik].toLocaleLowerCase('tr-TR') : ''}
            </span>
          )}
          <div className={p.dugmeler}>
            {r.randevu.isEmriId && (
              <Button small variant="primary" onClick={() => navigate(`/is-emri/${r.randevu.isEmriId}`)}>
                İş emrini aç
              </Button>
            )}
            {e.onayla && (
              <Button small variant="primary" onClick={() => onayla(r.randevu.id)}>
                Onayla
              </Button>
            )}
            {e.geldi && (
              <Button small variant="primary" onClick={() => setGeldiId(r.randevu.id)}>
                Geldi
              </Button>
            )}
            {e.gelmedi && (
              <Button small onClick={() => gelmedi(r.randevu.id)}>
                Gelmedi
              </Button>
            )}
            {e.oner && (
              <Button small onClick={() => setOneriId(r.randevu.id)}>
                Başka zaman öner
              </Button>
            )}
            {r.talep && (
              <Button small variant="ghost" onClick={() => navigate(`/talep/${r.talep!.id}`)}>
                Talep
              </Button>
            )}
            {e.iptal && (
              <Button small variant="ghost" onClick={() => iptal(r.randevu.id)}>
                İptal et
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  };

  // Seçili aralıktaki her gün gösterilir (boş gün de)
  const gruplar = randevulariGrupla(liste ?? []);
  const gunler: string[] = [];
  for (let g = aralik.baslangic; g <= aralik.bitis; g = addDays(g, 1)) gunler.push(g);

  return (
    <Screen
      title="Randevular"
      action={
        <Button variant="primary" onClick={() => setYeniAcik(true)}>
          + Yeni randevu
        </Button>
      }
    >
      <div className={s.liste}>
        <IsAltSekmeleri />
        {istekler && istekler.length > 0 && (
          <Section title={`Bekleyen istekler (${istekler.length})`}>
            <div className={s.liste}>
              {istekler.map((r) => (
                <div key={r.randevu.id} className={s.liste}>
                  <span className={s.soluk}>
                    {formatDayKey(r.randevu.gun)} · {ARALIK_ETIKETLERI[r.randevu.aralik]}
                  </span>
                  {kart(r)}
                </div>
              ))}
            </div>
          </Section>
        )}

        <div className={s.gezinti}>
          <Segmented
            label="Görünüm"
            value={gorunum}
            onChange={setGorunum}
            options={[
              { value: 'gun', label: 'Gün' },
              { value: 'hafta', label: 'Hafta' },
            ]}
          />
          <Button onClick={() => kaydir(-1)} aria-label={gorunum === 'gun' ? 'Önceki gün' : 'Önceki hafta'}>
            ‹
          </Button>
          <Button onClick={() => setGun(bugun)} disabled={gun === bugun}>
            Bugün
          </Button>
          <Button onClick={() => kaydir(1)} aria-label={gorunum === 'gun' ? 'Sonraki gün' : 'Sonraki hafta'}>
            ›
          </Button>
        </div>

        {loading && !liste ? (
          <Loading />
        ) : gorunum === 'hafta' && gruplar.length === 0 ? (
          <EmptyState title="Bu hafta randevu yok" />
        ) : (
          gunler
            .filter((g) => gorunum === 'gun' || gruplar.some((x) => x.gun === g))
            .map((g) => {
              const grup = gruplar.find((x) => x.gun === g) ?? { gun: g, sabah: [], ogle: [] };
              return (
                <div key={g} className={s.gunBlok}>
                  <div className={s.gunBaslik}>
                    {formatDayKey(g)}
                    {g === bugun && <span className={s.genelSoru}>Bugün</span>}
                  </div>
                  <div className={s.araliklar}>
                    {(['sabah', 'ogle'] as const).map((a) => (
                      <div key={a} className={s.aralikKutu}>
                        <span className={s.aralikBaslik}>
                          {ARALIK_ETIKETLERI[a]} ({grup[a].length})
                        </span>
                        {grup[a].length === 0 ? <span className={s.soluk}>Randevu yok</span> : grup[a].map(kart)}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
        )}
      </div>

      <RandevuFormu
        open={yeniAcik}
        onClose={() => setYeniAcik(false)}
        onKaydedildi={() => {
          setYeniAcik(false);
          tazele();
        }}
      />
      <RandevuFormu
        open={!!oneriId}
        oneriRandevuId={oneriId ?? undefined}
        onClose={() => setOneriId(null)}
        onKaydedildi={() => {
          setOneriId(null);
          tazele();
        }}
      />
      <KmSheet open={!!geldiId} onClose={() => setGeldiId(null)} onOnay={geldi} />
    </Screen>
  );
}
