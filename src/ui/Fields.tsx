import type { ComponentProps, InputHTMLAttributes, ReactNode } from 'react';
import s from './Fields.module.css';

/**
 * Etiketli alan sarmalayıcı.
 * group: içinde düğme grubu (Segmented) ya da kendi etiketi olan bir bileşen
 * varsa <label> yerine <div> kullanılır; yoksa etikete dokunmak ilk düğmeye basar.
 */
export function Field({
  label,
  hint,
  error,
  group,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  group?: boolean;
  children: ReactNode;
}) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={s.field} role={group ? 'group' : undefined} aria-label={group ? label : undefined}>
      <span className={s.label}>{label}</span>
      {children}
      {error ? <span className={s.error}>{error}</span> : hint ? <span className={s.hint}>{hint}</span> : null}
    </Tag>
  );
}

export function TextInput(props: ComponentProps<'input'>) {
  return <input className={s.input} {...props} />;
}

export function TextArea(props: ComponentProps<'textarea'>) {
  return <textarea className={`${s.input} ${s.textarea}`} {...props} />;
}

/**
 * Para alanı. Değeri metin olarak tutar ("4.500,50"), kuruşa çevirme
 * parseMoney ile kaydederken yapılır. Sayısal klavye açar.
 */
export function MoneyInput({ value, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & { value: string; onChange: (v: string) => void }) {
  return (
    <div className={s.money}>
      <input
        className={s.input}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
        placeholder="0"
        {...rest}
      />
      <span className={s.suffix}>₺</span>
    </div>
  );
}

/** Yan yana seçenek düğmeleri (parça/işçilik, nakit/kart/havale) */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className={s.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? s.segOn : s.seg}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Büyük, kolay basılan onay kutusu */
export function CheckRow({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className={s.check}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

/** İki alanı yan yana dizer */
export function Row({ children }: { children: ReactNode }) {
  return <div className={s.row}>{children}</div>;
}

/** Açılır liste (telefonda sistemin kendi seçicisi açılır) */
export function Select(props: ComponentProps<'select'>) {
  return <select className={`${s.input} ${s.select}`} {...props} />;
}
