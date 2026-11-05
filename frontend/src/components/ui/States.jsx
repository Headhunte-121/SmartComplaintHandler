import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { cx } from './cx';

export function Skeleton({ className }) {
  return <div className={cx('cd-skeleton rounded-md', className)} aria-hidden="true" />;
}

/** Placeholder rows shown while a list loads. */
export function RowSkeleton({ rows = 5 }) {
  return (
    <div role="status" aria-label="Loading" className="divide-y divide-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5 sm:px-6">
          <Skeleton className="h-2 w-2 rounded-full" />
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3.5 max-w-sm flex-1" />
          <Skeleton className="ml-auto h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, body, action, className }) {
  return (
    <div className={cx('mx-auto flex max-w-sm flex-col items-center px-6 py-20 text-center', className)}>
      {Icon && <Icon size={22} strokeWidth={1.5} className="text-muted" aria-hidden="true" />}
      <h3 className="mt-3 text-sm font-semibold text-fg">{title}</h3>
      {body && <p className="mt-1 text-[13px] leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function InlineError({ title = 'Something went wrong', body, action, className }) {
  return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-[10px] border border-crit/25 bg-crit/5 p-4', className)}>
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-crit" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-fg">{title}</p>
        {body && <p className="mt-0.5 text-xs text-muted">{body}</p>}
      </div>
      {action}
    </div>
  );
}
