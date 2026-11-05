import React, { useId } from 'react';
import { cx } from './cx';

const CONTROL =
  'w-full rounded-[6px] border bg-surface text-[13px] text-fg placeholder:text-muted/70 outline-none transition-colors ' +
  'focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:opacity-50';

/** Label, control, hint and error wired together with stable ids. */
export function Field({ label, hint, error, children, className }) {
  const id = useId();
  const child = React.Children.only(children);
  const control = React.cloneElement(child, {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || hint ? `${id}-note` : undefined,
    invalid: Boolean(error),
  });
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {label && <label htmlFor={id} className="text-xs font-medium text-fg">{label}</label>}
      {control}
      {(error || hint) && (
        <p id={`${id}-note`} className={cx('text-xs', error ? 'text-crit' : 'text-muted')}>{error || hint}</p>
      )}
    </div>
  );
}

export const Input = React.forwardRef(function Input({ invalid, className, ...rest }, ref) {
  return <input ref={ref} className={cx(CONTROL, 'h-9 px-3', invalid ? 'border-crit' : 'border-line-strong', className)} {...rest} />;
});

export const Textarea = React.forwardRef(function Textarea({ invalid, className, rows = 4, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cx(CONTROL, 'px-3 py-2 leading-relaxed resize-y', invalid ? 'border-crit' : 'border-line-strong', className)} {...rest} />;
});

export const Select = React.forwardRef(function Select({ invalid, className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx(CONTROL, 'h-9 px-2.5 cursor-pointer', invalid ? 'border-crit' : 'border-line-strong', className)} {...rest}>
      {children}
    </select>
  );
});
