/**
 * SmartComplaintHandler - Application Shell
 * Role: Flat, Linear/Vercel-style workspace shell. Compact left sidebar with role-tailored nav,
 *       ticket lookup and account footer on desktop; bottom tab bar on mobile.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList, KeyRound, LayoutDashboard, LogOut, Map as MapIcon,
  PlusCircle, Search, ShieldCheck, Users, UsersRound, Wrench, ChevronsUpDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SetPasswordModal from './SetPasswordModal';

function useNavGroups(role) {
  return useMemo(() => {
    if (role === 'SUPER_ADMIN') {
      return [
        { label: 'Workspace', items: [
          { to: '/superadmin', label: 'Directorate', icon: ShieldCheck, end: true },
          { to: '/superadmin/staff', label: 'Staff and roles', icon: UsersRound },
          { to: '/squads', label: 'Squads', icon: Users },
        ] },
        { label: 'Tickets', items: [
          { to: '/submit', label: 'New ticket', icon: PlusCircle },
          { to: '/track', label: 'Audit log', icon: Search },
          { to: '/map', label: 'Campus map', icon: MapIcon },
        ] },
      ];
    }
    if (role === 'ADMIN') {
      return [
        { label: 'Workspace', items: [
          { to: '/operations', label: 'Operations', icon: LayoutDashboard },
          { to: '/squads', label: 'Squads', icon: Users },
        ] },
        { label: 'Tickets', items: [
          { to: '/submit', label: 'New ticket', icon: PlusCircle },
          { to: '/track', label: 'Audit log', icon: Search },
          { to: '/map', label: 'Campus map', icon: MapIcon },
        ] },
      ];
    }
    if (role === 'TECHNICIAN') {
      return [
        { label: 'Workspace', items: [
          { to: '/technician', label: 'Workstation', icon: Wrench },
          { to: '/track', label: 'Lookup', icon: Search },
          { to: '/map', label: 'Campus map', icon: MapIcon },
        ] },
      ];
    }
    return [
      { label: 'Workspace', items: [
        { to: '/student', label: 'My requests', icon: ClipboardList },
        { to: '/submit', label: 'New request', icon: PlusCircle },
        { to: '/track', label: 'Track', icon: Search },
        { to: '/map', label: 'Campus map', icon: MapIcon },
      ] },
    ];
  }, [role]);
}

const ROLE_LABEL = {
  SUPER_ADMIN: 'Directorate',
  ADMIN: 'Operations',
  TECHNICIAN: 'Technician',
  STUDENT: 'Resident',
};

const HOME = {
  SUPER_ADMIN: '/superadmin',
  ADMIN: '/operations',
  TECHNICIAN: '/technician',
  STUDENT: '/student',
};

export default function AppShell() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const role = currentUser?.role || 'STUDENT';
  const groups = useNavGroups(role);
  const flat = groups.flatMap((g) => g.items);

  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const rawName = currentUser?.full_name || currentUser?.name;
  const name = rawName && isNaN(Number(rawName)) ? rawName : currentUser?.email?.split('@')[0] || 'Account';
  const initial = name.trim().charAt(0).toUpperCase();

  const onSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    navigate(`/track?code=${encodeURIComponent(q.toUpperCase())}`);
    setQuery('');
  };

  const linkClass = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
      isActive ? 'bg-white/[0.08] text-white' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
    }`;

  return (
    <div className="min-h-screen bg-[#0b0b0d] text-zinc-100 font-sans antialiased lg:flex">
      <aside className="hidden lg:flex lg:w-[236px] lg:shrink-0 flex-col border-r border-white/[0.07] bg-[#0e0e10] sticky top-0 h-screen">
        <Link to={HOME[role] || '/'} className="flex items-center gap-2.5 px-4 h-14 border-b border-white/[0.07]">
          <img src="/iiitnr_logo.png" alt="IIIT-NR" className="h-6 w-6 object-contain" />
          <span className="text-[13px] font-semibold tracking-tight">IIIT-NR Campus Desk</span>
        </Link>

        <form onSubmit={onSearch} className="px-3 pt-3">
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find ticket"
              className="h-8 w-full rounded-md border border-white/[0.07] bg-white/[0.03] pl-8 pr-2 text-[12px] text-white placeholder-zinc-500 outline-none focus:border-[#5e6ad2]"
            />
          </div>
        </form>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary">
          {groups.map((g) => (
            <div key={g.label}>
              <div className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-600">{g.label}</div>
              <div className="space-y-0.5">
                {g.items.map(({ to, label, icon: Icon, end }) => (
                  <NavLink key={to} to={to} end={end} className={linkClass}>
                    <Icon size={15} strokeWidth={1.75} />
                    {label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="relative border-t border-white/[0.07] p-3" ref={menuRef}>
          {menuOpen && (
            <div role="menu" className="absolute bottom-full left-3 right-3 mb-2 overflow-hidden rounded-lg border border-white/[0.09] bg-[#141416] shadow-xl">
              <button
                type="button"
                onClick={() => { setMenuOpen(false); setPasswordOpen(true); }}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[12px] text-zinc-300 hover:bg-white/[0.05] cursor-pointer"
              >
                <KeyRound size={13} /> Set or change password
              </button>
              <button
                type="button"
                onClick={() => { logout(); navigate('/login'); }}
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[12px] text-rose-300 hover:bg-rose-500/10 cursor-pointer"
              >
                <LogOut size={13} /> Sign out
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-white/[0.05] cursor-pointer"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5e6ad2] text-[11px] font-semibold text-white">
              {initial}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-medium text-zinc-100">{name}</span>
              <span className="block truncate text-[11px] text-zinc-500">{ROLE_LABEL[role]}</span>
            </span>
            <ChevronsUpDown size={13} className="text-zinc-600" />
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 pb-16 lg:pb-0">
        <Outlet />
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-white/[0.08] bg-[#0e0e10] px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Primary mobile"
      >
        {flat.slice(0, 5).map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${
                isActive ? 'text-white' : 'text-zinc-500'
              }`
            }
          >
            <Icon size={17} strokeWidth={1.75} />
            {label}
          </NavLink>
        ))}
      </nav>

      <SetPasswordModal isOpen={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
