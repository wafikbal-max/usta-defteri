import { Button } from '../ui/Button';
import { useOturum, type Uyelik } from './oturum';
import s from './giris.module.css';

/** Birden çok dükkâna üye kullanıcı hangisiyle çalışacağını seçer. */
export function DukkanSec({ uyelikler }: { uyelikler: Uyelik[] }) {
  const { dukkanSec, cikis } = useOturum();
  return (
    <div className={s.sayfa}>
      <h1 className={s.baslik}>Hangi dükkân?</h1>
      <div className={s.liste}>
        {uyelikler.map((u) => (
          <button key={u.dukkanId} type="button" className={s.dukkan} onClick={() => dukkanSec(u.dukkanId)}>
            <span>{u.dukkanAdi}</span>
            <span className={s.rol}>{u.rol === 'sahip' ? 'Sahip' : 'Çalışan'}</span>
          </button>
        ))}
      </div>
      <Button variant="ghost" block onClick={() => void cikis()}>
        Çıkış yap
      </Button>
    </div>
  );
}
