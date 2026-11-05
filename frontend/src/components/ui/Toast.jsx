import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cx } from './cx';

const ToastContext = createContext(null);

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info };
const TONE = { success: 'text-ok', error: 'text-crit', info: 'text-accent' };

/** Mount once near the root. useToast() gives toast.success / toast.error / toast.info. */
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setItems((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (kind, message, ms = 4000) => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-3), { id, kind, message }]);
      if (ms) setTimeout(() => dismiss(id), ms);
      return id;
    },
    [dismiss]
  );

  const api = useMemo(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m, 7000),
      info: (m) => push('info', m),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="cd-root pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 bg-transparent max-lg:bottom-20" aria-live="polite">
          {items.map((t) => {
            const Icon = ICONS[t.kind];
            return (
              <div
                key={t.id}
                role="status"
                data-cd-anim
                style={{ animation: 'cd-sheet-in .18s ease' }}
                className="pointer-events-auto flex items-start gap-2.5 rounded-[10px] border border-line bg-surface p-3 text-[13px] text-fg"
              >
                <Icon size={16} className={cx('mt-0.5 shrink-0', TONE[t.kind])} aria-hidden="true" />
                <span className="min-w-0 flex-1">{t.message}</span>
                <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-muted hover:text-fg cursor-pointer">
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}
