import React from 'react';
import { Link } from 'react-router-dom';
import { Activity, MapPinned, Timer } from 'lucide-react';

const POINTS = [
  [Activity, 'Smart triage', 'Priority and trade are worked out the moment you write the request.'],
  [Timer, 'Clear deadlines', 'Every request has a timer, so nothing sits unseen.'],
  [MapPinned, 'Pinned to campus', 'Location is tied to a real building, floor and room.'],
];

/** Shared frame for sign in, register and password reset: brand panel on desktop, one quiet column on phones. */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="cd-root min-h-screen lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface p-12 lg:flex">
        <Link to="/login" className="flex items-center gap-2.5">
          <img src="/iiitnr_logo.png" alt="" className="h-8 w-8 object-contain" />
          <span className="text-sm font-semibold tracking-tight">Campus Desk</span>
        </Link>
        <div className="max-w-md">
          <h2 className="text-[34px] font-semibold leading-[1.12] tracking-tight text-balance">
            Report it once.
            <br />
            <span className="text-muted">See it through.</span>
          </h2>
          <ul className="mt-10 space-y-5">
            {POINTS.map(([Icon, head, body]) => (
              <li key={head} className="flex gap-3.5">
                <Icon size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                <div>
                  <div className="text-[13px] font-medium">{head}</div>
                  <div className="text-[13px] leading-relaxed text-muted">{body}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-muted">IIIT Naya Raipur · Estate and Facilities</p>
      </aside>

      <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10">
        <div className="w-full max-w-[360px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img src="/iiitnr_logo.png" alt="" className="h-7 w-7 object-contain" />
            <span className="text-sm font-semibold tracking-tight">Campus Desk</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{subtitle}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-7 text-[13px] text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
