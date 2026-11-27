import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import s from './BottomSheet.module.css';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Altta sabit duran butonlar */
  footer?: ReactNode;
  /** Verilirse içerik <form> olur; Enter tuşu da gönderir */
  onSubmit?: () => void;
}

/**
 * Alttan açılan sayfa. Bütün formlar bunun içinde açılır.
 * - Arka plana dokununca ya da Esc ile kapanır
 * - Açıkken arkadaki sayfa kaymaz
 */
export function BottomSheet({ open, title, onClose, children, footer, onSubmit }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  // onClose her çizimde yeni olabilir: efekt yalnız açılışta çalışsın (yoksa yazarken odak ilk alana zıplar)
  const kapatRef = useRef(onClose);
  kapatRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && kapatRef.current();
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // İlk alana odaklan (yoksa panele)
    const t = setTimeout(() => {
      const first = panelRef.current?.querySelector<HTMLElement>('[data-autofocus], input, textarea, select');
      (first ?? panelRef.current)?.focus();
    }, 50);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      clearTimeout(t);
    };
  }, [open]);

  if (!open) return null;

  const body = (
    <>
      <div className={s.content}>{children}</div>
      {footer && <div className={s.footer}>{footer}</div>}
    </>
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit?.();
  };

  return createPortal(
    <div className={s.root}>
      <div className={s.overlay} onClick={onClose} />
      <div ref={panelRef} className={s.panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className={s.handle} aria-hidden="true" />
        <header className={s.header}>
          <h2 className={s.title}>{title}</h2>
          <button type="button" className={s.close} onClick={onClose} aria-label="Kapat">
            ×
          </button>
        </header>
        {onSubmit ? (
          <form className={s.form} onSubmit={handleSubmit} noValidate>
            {body}
          </form>
        ) : (
          body
        )}
      </div>
    </div>,
    document.body,
  );
}
