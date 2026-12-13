import { Plate } from '../ui/Plate';
import s from './tanitim.module.css';

export function TakipMaketi() {
  return (
    <figure className={s.telefon} aria-label="Örnek takip ekranı">
      <Plate plate="42 ABC 123" />
      <strong>Fiat Egea</strong>
      <div className={s.durum}>
        Tamir ediliyor
        <progress aria-label="Tamir aşaması" value={3} max={4} />
      </div>
      <span>✓ Teklif onaylandı</span>
    </figure>
  );
}
