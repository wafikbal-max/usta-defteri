import { Button } from '../ui/Button';
import { useOturum, type MusteriKaydi } from './oturum';
import s from './giris.module.css';

/** Müşteri ana ekranının yer tutucusu (gerçeği Plan 5'te). */
export function MusteriBekleme({ kayitlar }: { kayitlar: MusteriKaydi[] }) {
  const { cikis } = useOturum();
  return (
    <div className={s.sayfa}>
      <h1 className={s.baslik}>Hoş geldiniz</h1>
      <div className={s.liste}>
        {kayitlar.map((k) => (
          <div key={k.musteriId} className={s.dukkan}>
            <span>{k.dukkanAdi}</span>
            {k.kayitDurumu === 'onay_bekliyor' && <span className={s.rol}>Onay bekliyor</span>}
          </div>
        ))}
      </div>
      <p className={s.alt}>Müşteri ekranları yakında burada.</p>
      <Button variant="ghost" block onClick={() => void cikis()}>
        Çıkış yap
      </Button>
    </div>
  );
}
