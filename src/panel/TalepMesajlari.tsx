/** Talebin altındaki yazışma: müşteri solda, dükkân sağda. Enter gönderir, Shift+Enter yeni satır. */
import { useEffect, useRef, useState } from 'react';
import { talepRepo } from '../data/repo';
import type { TalepMesaji } from '../data/talep';
import { formatDateTime } from '../lib/format';
import { Button } from '../ui/Button';
import { useAction } from '../ui/feedback';
import s from './talep.module.css';

export function TalepMesajlari({
  talepId,
  mesajlar,
  onGonderildi,
  kapali,
}: {
  talepId: string;
  mesajlar: TalepMesaji[];
  onGonderildi: () => void;
  /** İptal edilmiş talepte yazma kutusu gizlenir */
  kapali?: boolean;
}) {
  const run = useAction();
  const [metin, setMetin] = useState('');
  const [gonderiyor, setGonderiyor] = useState(false);
  const alt = useRef<HTMLDivElement>(null);

  // Yeni mesaj gelince en alta kaydır
  useEffect(() => {
    alt.current?.scrollIntoView?.({ block: 'nearest' });
  }, [mesajlar.length]);

  const gonder = async () => {
    if (!metin.trim() || gonderiyor) return;
    setGonderiyor(true);
    const ok = await run(() => talepRepo!.talepMesajYaz(talepId, metin));
    setGonderiyor(false);
    if (ok) {
      setMetin('');
      onGonderildi();
    }
  };

  return (
    <div className={s.liste}>
      <div className={s.mesajlar} aria-live="polite">
        {mesajlar.length === 0 && <p className={s.soluk}>Henüz mesaj yok.</p>}
        {mesajlar.map((m) => (
          <div key={m.id} className={`${s.balon} ${m.gonderenTur === 'dukkan' ? s.balonDukkan : s.balonMusteri}`}>
            {m.metin}
            <span className={s.balonSaat}>
              {m.gonderenTur === 'dukkan' ? 'Dükkân' : 'Müşteri'} · {formatDateTime(m.olusturma)}
            </span>
          </div>
        ))}
        <div ref={alt} />
      </div>
      {!kapali && (
        <div className={s.yazmaAlani}>
          <textarea
            aria-label="Mesaj"
            placeholder="Müşteriye yazın…"
            value={metin}
            maxLength={2000}
            rows={2}
            onChange={(e) => setMetin(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void gonder();
              }
            }}
          />
          <Button variant="primary" onClick={gonder} disabled={!metin.trim() || gonderiyor}>
            Gönder
          </Button>
        </div>
      )}
    </div>
  );
}
