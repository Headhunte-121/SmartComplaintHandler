import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeft, Search } from 'lucide-react';
import { cx } from './cx';
import { Kbd } from './Badge';

/**
 * Command palette. commands: [{ id, label, group?, hint?, icon?, keywords?, run }]
 * Typing a ticket code (e.g. TICK-1ZE2) adds a "Track" command automatically.
 */
export default function CommandPalette({ open, onClose, commands, onTrackCode }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? commands.filter((c) => `${c.label} ${c.group || ''} ${c.keywords || ''}`.toLowerCase().includes(q))
      : commands;
    const code = query.trim().toUpperCase();
    if (onTrackCode && /^[A-Z]{2,6}-[A-Z0-9-]{3,}$/.test(code)) {
      return [{ id: `track-${code}`, label: `Track ${code}`, group: 'Ticket', run: () => onTrackCode(code) }, ...list];
    }
    return list;
  }, [query, commands, onTrackCode]);

  useEffect(() => setIndex(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index, results]);

  if (!open) return null;

  const run = (cmd) => {
    onClose();
    cmd.run();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[index]) {
      e.preventDefault();
      run(results[index]);
    }
  };

  let lastGroup = null;

  return createPortal(
    <div className="cd-root fixed inset-0 z-[70] flex items-start justify-center bg-transparent px-4 pt-[14vh]" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-black/50" style={{ animation: 'cd-fade .12s ease' }} data-cd-anim onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        data-cd-anim
        style={{ animation: 'cd-pop .12s ease', boxShadow: 'var(--shadow-pop)' }}
        className="relative w-full max-w-lg overflow-hidden rounded-xl border border-line bg-surface text-fg"
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          <Search size={15} className="shrink-0 text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Go to a page, or paste a ticket code"
            aria-label="Search commands"
            className="h-12 flex-1 bg-transparent text-sm text-fg placeholder:text-muted/70 outline-none"
          />
          <Kbd>esc</Kbd>
        </div>
        <ul ref={listRef} role="listbox" className="max-h-[320px] overflow-y-auto p-1.5">
          {results.length === 0 && <li className="px-3 py-8 text-center text-[13px] text-muted">No matches</li>}
          {results.map((cmd, i) => {
            const showGroup = cmd.group && cmd.group !== lastGroup;
            lastGroup = cmd.group || lastGroup;
            const Icon = cmd.icon;
            const active = i === index;
            return (
              <React.Fragment key={cmd.id}>
                {showGroup && (
                  <li role="presentation" className="px-3 pb-1 pt-2.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                    {cmd.group}
                  </li>
                )}
                <li role="option" aria-selected={active} data-active={active}>
                  <button
                    type="button"
                    onMouseMove={() => setIndex(i)}
                    onClick={() => run(cmd)}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[13px] cursor-pointer',
                      active ? 'bg-raised text-fg' : 'text-muted'
                    )}
                  >
                    {Icon ? <Icon size={15} strokeWidth={1.75} className="shrink-0" aria-hidden="true" /> : <span className="w-[15px]" />}
                    <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
                    {cmd.hint && <span className="font-mono text-[11px] text-muted">{cmd.hint}</span>}
                    {active && <CornerDownLeft size={12} className="shrink-0 text-muted" aria-hidden="true" />}
                  </button>
                </li>
              </React.Fragment>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body
  );
}
