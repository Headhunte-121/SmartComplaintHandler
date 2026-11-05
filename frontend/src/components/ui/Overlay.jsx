import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cx } from './cx';

const FOCUSABLE = 'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])';

/** Shared behaviour: Escape closes, scroll locks, focus moves in, is trapped, and returns on close. */
function useOverlay(open, onClose, panelRef) {
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const panel = panelRef.current;
    const first = panel?.querySelector(FOCUSABLE);
    (first || panel)?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const nodes = [...panel.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
      if (!nodes.length) return;
      const firstNode = nodes[0];
      const lastNode = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === firstNode) {
        e.preventDefault();
        lastNode.focus();
      } else if (!e.shiftKey && document.activeElement === lastNode) {
        e.preventDefault();
        firstNode.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (previous && previous.focus) previous.focus();
    };
  }, [open, onClose, panelRef]);
}

function Header({ title, onClose }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
      <h2 className="truncate text-sm font-semibold text-fg">{title}</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="rounded-md p-1.5 text-muted transition-colors hover:bg-raised hover:text-fg cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        <X size={16} />
      </button>
    </div>
  );
}

/** Right-hand panel on desktop, bottom sheet on phones. */
export function Drawer({ open, onClose, title, children, footer, width = 'sm:w-[460px]' }) {
  const ref = useRef(null);
  useOverlay(open, onClose, ref);
  if (!open) return null;
  return createPortal(
    <div className="cd-root fixed inset-0 z-50 bg-transparent">
      <div className="absolute inset-0 bg-black/50" style={{ animation: 'cd-fade .15s ease' }} data-cd-anim onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-cd-anim
        style={{ animation: 'cd-slide-in .2s ease' }}
        className={cx(
          'absolute inset-x-0 bottom-0 flex max-h-[88%] flex-col rounded-t-xl border border-line bg-surface text-fg outline-none',
          'sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:rounded-none sm:border-y-0 sm:border-r-0',
          width
        )}
      >
        <Header title={title} onClose={onClose} />
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/** Centered dialog for short decisions. */
export function Dialog({ open, onClose, title, children, footer, className }) {
  const ref = useRef(null);
  useOverlay(open, onClose, ref);
  if (!open) return null;
  return createPortal(
    <div className="cd-root fixed inset-0 z-50 flex items-end justify-center bg-transparent p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/50" style={{ animation: 'cd-fade .15s ease' }} data-cd-anim onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-cd-anim
        style={{ animation: 'cd-pop .15s ease' }}
        className={cx('relative w-full max-w-md rounded-t-xl border border-line bg-surface text-fg outline-none sm:rounded-[10px]', className)}
      >
        <Header title={title} onClose={onClose} />
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
