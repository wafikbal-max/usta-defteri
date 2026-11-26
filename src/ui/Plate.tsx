import type { InputHTMLAttributes } from 'react';
import { formatPlate } from '../lib/plate';
import s from './Plate.module.css';

type Size = 'sm' | 'md' | 'lg';

/** Türk plakası görünümü: beyaz zemin, siyah kenar, solda mavi TR şeridi */
export function Plate({ plate, size = 'md' }: { plate: string; size?: Size }) {
  const text = formatPlate(plate);
  return (
    <span className={`${s.plate} ${s[size]}`} aria-label={`Plaka ${text}`}>
      <span className={s.strip} aria-hidden="true">
        <span className={s.stars}>★</span>
        <span className={s.tr}>TR</span>
      </span>
      <span className={s.text}>{text}</span>
    </span>
  );
}

type PlateInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'onChange' | 'value'> & {
  value: string;
  onChange: (value: string) => void;
  size?: Size;
};

/**
 * Plaka kutusu görünümünde metin alanı.
 * Yazılanı Türkçe kurala göre büyük harfe çevirir; normalize etmez
 * (aramada müşteri adı da yazılabiliyor).
 */
export function PlateInput({ value, onChange, size = 'lg', className, ...rest }: PlateInputProps) {
  return (
    <label className={`${s.plate} ${s[size]} ${s.inputWrap} ${className ?? ''}`}>
      <span className={s.strip} aria-hidden="true">
        <span className={s.stars}>★</span>
        <span className={s.tr}>TR</span>
      </span>
      <input
        className={s.input}
        value={value}
        onChange={(e) => onChange(e.target.value.toLocaleUpperCase('tr-TR'))}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        {...rest}
      />
      {value && (
        <button type="button" className={s.clear} onClick={() => onChange('')} aria-label="Temizle">
          ×
        </button>
      )}
    </label>
  );
}
