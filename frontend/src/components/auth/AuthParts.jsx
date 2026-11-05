import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Input } from '../ui';

export function GoogleButton({ onClick, loading, label = 'Continue with Google' }) {
  return (
    <Button onClick={onClick} loading={loading} className="w-full" size="lg">
      {!loading && (
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z" />
          <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
        </svg>
      )}
      {label}
    </Button>
  );
}

export function Divider({ children = 'or' }) {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-muted" role="separator">
      <span className="h-px flex-1 bg-line" />
      {children}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** Password field with a show/hide toggle. Pass the id from <Field>. */
export const PasswordInput = React.forwardRef(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} type={visible ? 'text' : 'password'} className="pr-10" {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted hover:text-fg cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        {visible ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
});

/** Weak / fair / strong meter for new passwords. */
export function PasswordMeter({ value }) {
  const score = [/.{8,}/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(value || '')).length;
  const label = !value ? '' : score <= 1 ? 'Weak' : score <= 3 ? 'Fair' : 'Strong';
  const tone = score <= 1 ? 'bg-crit' : score <= 3 ? 'bg-warn' : 'bg-ok';
  return (
    <div className="mt-1 flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${value && i < score ? tone : 'bg-line'}`} />
        ))}
      </div>
      <span className="w-10 text-right text-[11px] text-muted">{label}</span>
    </div>
  );
}
