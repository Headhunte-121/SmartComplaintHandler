import React from 'react';
import { cx } from './cx';

const TONES = {
  neutral: 'bg-raised text-muted border-line',
  accent: 'bg-accent-soft text-accent border-transparent',
  ok: 'bg-ok/10 text-ok border-ok/20',
  warn: 'bg-warn/10 text-warn border-warn/25',
  crit: 'bg-crit/10 text-crit border-crit/25',
};

export function Badge({ tone = 'neutral', className, children }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap', TONES[tone], className)}>
      {children}
    </span>
  );
}

const STATUS = {
  SUBMITTED: ['Submitted', 'neutral'],
  ASSIGNED: ['Assigned', 'accent'],
  IN_PROGRESS: ['In progress', 'warn'],
  ON_HOLD: ['On hold', 'warn'],
  ESCALATED: ['Escalated', 'crit'],
  RESOLVED: ['Resolved', 'ok'],
  CLOSED: ['Closed', 'neutral'],
  CANCELLED: ['Cancelled', 'neutral'],
};

export function StatusPill({ status, className }) {
  const [label, tone] = STATUS[status] || [String(status || 'Unknown'), 'neutral'];
  return <Badge tone={tone} className={className}>{label}</Badge>;
}

const PRIORITY = {
  CRITICAL: ['Critical', 'bg-crit'],
  HIGH: ['High', 'bg-warn'],
  MEDIUM: ['Medium', 'bg-accent'],
  LOW: ['Low', 'bg-ok'],
};

/** Coloured dot, optionally with its label. The label is always available to screen readers. */
export function PriorityDot({ priority, showLabel = false, className }) {
  const [label, bg] = PRIORITY[priority] || ['Unrated', 'bg-line-strong'];
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-xs text-muted', className)}>
      <span className={cx('h-2 w-2 shrink-0 rounded-full', bg)} aria-hidden="true" />
      <span className={showLabel ? '' : 'sr-only'}>{label}</span>
    </span>
  );
}

export function Kbd({ children, className }) {
  return (
    <kbd className={cx('inline-flex h-5 min-w-5 items-center justify-center rounded border border-line-strong bg-raised px-1 font-mono text-[10px] text-muted', className)}>
      {children}
    </kbd>
  );
}
