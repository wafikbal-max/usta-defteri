/** Önümüzdeki günlerden gün + sabah/öğleden sonra seçimi. Dolu ya da kapalı aralık seçilemez. */
import { talepRepo } from '../data/repo';
import { ARALIK_ETIKETLERI, gunSecenekleri, type Aralik } from '../domain/talep';
import { useQuery } from '../hooks/useQuery';
import { addDays, dayKey, formatDayKey } from '../lib/date';
import { Loading } from '../ui/Layout';
import s from './talep.module.css';

export interface GunAralik {
  gun: string;
  aralik: Aralik;
}

export function GunAralikSecici({
  deger,
  onChange,
  gunSayisi = 14,
  baslangic = addDays(dayKey(), 1),
}: {
  deger: GunAralik | null;
  onChange: (v: GunAralik) => void;
  gunSayisi?: number;
  baslangic?: string;
}) {
  const bitis = addDays(baslangic, gunSayisi - 1);
  const { data, loading } = useQuery(() => talepRepo?.randevuDoluluk(baslangic, bitis) ?? Promise.resolve([]), [baslangic, bitis]);
  if (loading && !data) return <Loading />;
  const gunler = gunSecenekleri(data ?? []);
  if (gunler.length === 0) return <p className={s.soluk}>Seçilebilir gün yok.</p>;
  return (
    <div className={s.gunler} role="group" aria-label="Gün ve saat aralığı">
      {gunler.map((g) => (
        <div key={g.gun} className={s.gun}>
          <span className={s.gunAd}>{formatDayKey(g.gun)}</span>
          {(['sabah', 'ogle'] as const).map((a) => {
            const secili = deger?.gun === g.gun && deger.aralik === a;
            return (
              <button
                key={a}
                type="button"
                className={`${s.aralikDugme} ${secili ? s.aralikSecili : ''}`}
                disabled={!g[a]}
                aria-pressed={secili}
                aria-label={`${formatDayKey(g.gun)} ${ARALIK_ETIKETLERI[a]}${g[a] ? '' : ' (dolu)'}`}
                onClick={() => onChange({ gun: g.gun, aralik: a })}
              >
                {ARALIK_ETIKETLERI[a]}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
