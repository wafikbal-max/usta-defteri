import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo } from '../../data/repo';
import { hatirlatmaMesaji, type YaklasanSatir } from '../../domain/bakim';
import { openExternal } from '../../hooks/useWhatsApp';
import { useQuery } from '../../hooks/useQuery';
import { dayKey, gunAyYil } from '../../lib/date';
import { formatShortDate } from '../../lib/format';
import { whatsappLink } from '../../lib/whatsapp';
import { Button, WhatsAppIcon } from '../../ui/Button';
import { useConfirm, useToast } from '../../ui/feedback';
import { Segmented } from '../../ui/Fields';
import { Card, EmptyState, Loading, Screen } from '../../ui/Layout';
import { Plate } from '../../ui/Plate';
import s from '../screens.module.css';
import b from '../vehicles/bakim.module.css';
import { DurumEtiketi } from '../vehicles/BakimBolumu';

type Suzgec = 'hepsi' | 'gecti' | 'yaklasti';

/** "19 gün kaldı" · "16 gün geçti" · "≈ 700 km kaldı" */
function kalanMetni(x: YaklasanSatir): string {
  const parca: string[] = [];
  if (x.hedefTarih) {
    const g = x.kalanGun ?? 0;
    parca.push(`${gunAyYil(x.hedefTarih)} · ${g === 0 ? 'bugün' : g > 0 ? `${g} gün kaldı` : `${-g} gün geçti`}`);
  }
  if (x.kalanKm !== undefined && x.hedefKm !== undefined) {
    const k = Math.abs(x.kalanKm).toLocaleString('tr-TR');
    parca.push(`${x.hedefKm.toLocaleString('tr-TR')} km · ≈ ${k} km ${x.kalanKm > 0 ? 'kaldı' : 'geçti'}`);
  }
  return parca.join(' · ');
}

/** Muayene, trafik sigortası, kasko ve bakımı geçen ya da yaklaşan araçlar; WhatsApp ile hatırlatma */
export function YaklasanlarSayfasi() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const bugun = dayKey();
  const { data, loading } = useQuery(() => repo.listYaklasanlar(bugun), [bugun]);
  const { data: dukkan } = useQuery(() => repo.getShop(), []);
  const [suzgec, setSuzgec] = useState<Suzgec>('hepsi');

  const liste = data ?? [];
  const gorunen = suzgec === 'hepsi' ? liste : liste.filter((x) => x.durum === suzgec);
  const sayi = (d: Suzgec) => (d === 'hepsi' ? liste.length : liste.filter((x) => x.durum === d).length);

  const hatirlat = async (x: YaklasanSatir) => {
    if (!x.sahip?.phone) {
      toast('Bu aracın sahibinin telefonu yok.', 'error');
      return;
    }
    if (!x.sahip.whatsappConsent) {
      const ok = await confirm({
        title: 'WhatsApp izni yok',
        message: `${x.sahip.name} WhatsApp'tan mesaj almaya izin vermemiş. Yine de gönderilsin mi?`,
        confirmText: 'Yine de gönder',
      });
      if (!ok) return;
    }
    openExternal(whatsappLink(x.sahip.phone, hatirlatmaMesaji(x, dukkan?.name ?? '')));
    try {
      await repo.hatirlatmaKaydet({ aracId: x.aracId, konu: x.konu, hedef: x.hedef });
    } catch {
      toast('Mesaj açıldı ama "hatırlatıldı" kaydı yazılamadı.', 'error');
    }
  };

  return (
    <Screen title="Yaklaşanlar" subtitle="Muayene, sigorta, kasko ve bakım" back>
      <Segmented
        label="Süzgeç"
        value={suzgec}
        onChange={setSuzgec}
        options={[
          { value: 'hepsi', label: `Hepsi (${sayi('hepsi')})` },
          { value: 'gecti', label: `Geçmiş (${sayi('gecti')})` },
          { value: 'yaklasti', label: `30 gün içinde (${sayi('yaklasti')})` },
        ]}
      />
      {loading && !data ? (
        <Loading />
      ) : gorunen.length === 0 ? (
        <EmptyState
          title={liste.length === 0 ? 'Yaklaşan bir şey yok' : 'Bu süzgeçte kayıt yok'}
          text="Muayene, sigorta ve kasko tarihleri araç bilgilerinden; bakım zamanları araçtaki “Bakım işle” kayıtlarından gelir."
        />
      ) : (
        <div className={s.list}>
          {gorunen.map((x) => (
            <Card key={`${x.aracId}-${x.konu}-${x.hedef}`}>
              <div className={s.rowTop}>
                <div className={s.grow}>
                  <Plate plate={x.plaka} size="sm" />
                  <div className={s.small} style={{ marginTop: 4 }}>
                    {[x.aracAdi, x.sahip?.name].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <DurumEtiketi durum={x.durum} />
              </div>
              <div className={s.name} style={{ marginTop: 8 }}>{x.konuAdi}</div>
              <div className={s.small}>{kalanMetni(x)}</div>
              {x.hatirlatildi && <div className={`${s.small} ${b.hatirlatildi}`}>Hatırlatıldı · {formatShortDate(x.hatirlatildi)}</div>}
              <div className={s.rowBottom} style={{ gap: 8 }}>
                <Button small onClick={() => navigate(`/arac/${x.aracId}`)}>Araca git</Button>
                <Button variant="whatsapp" small icon={<WhatsAppIcon />} disabled={!x.sahip?.phone} onClick={() => void hatirlat(x)}>
                  {x.hatirlatildi ? 'Tekrar hatırlat' : 'Hatırlat'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </Screen>
  );
}

/** Bugün sayfası ve araç listesi için: kaç araçta yaklaşan var, kaçında süresi geçmiş bir şey var */
export function useYaklasanSayisi() {
  const bugun = dayKey();
  const { data = [] } = useQuery(() => repo.listYaklasanlar(bugun), [bugun]);
  const araclar = (d?: 'gecti') => new Set(data.filter((x) => !d || x.durum === d).map((x) => x.aracId)).size;
  return { toplam: araclar(), gecti: araclar('gecti') };
}
