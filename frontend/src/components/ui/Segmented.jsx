import React from 'react';
import { cx } from './cx';

/** Compact single-choice switch. options: [{ value, label, count? }] */
export default function Segmented({ options, value, onChange, size = 'md', 'aria-label': ariaLabel }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="inline-flex rounded-[7px] border border-line bg-raised p-0.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-[5px] font-medium transition-colors cursor-pointer',
              'focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
              size === 'sm' ? 'h-6 px-2 text-[11px]' : 'h-7 px-3 text-xs',
              active ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg'
            )}
          >
            {o.label}
            {o.count != null && <span className="tabular-nums text-muted">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
