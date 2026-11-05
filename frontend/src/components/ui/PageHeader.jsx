import React from 'react';
import { cx } from './cx';

/** Slim 56px page header: title and optional meta on the left, actions on the right. */
export default function PageHeader({ title, meta, actions, className }) {
  return (
    <header className={cx('flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2 sm:px-6', className)}>
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="truncate text-[15px] font-semibold tracking-tight text-fg">{title}</h1>
        {meta && <span className="hidden truncate text-xs text-muted sm:inline">{meta}</span>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}
