/**
 * SmartComplaintHandler - Application Shell
 * Role: Token-driven workspace shell. Compact left rail with role-tailored nav on desktop, bottom tab bar on
 *       phones, a command palette (Cmd/Ctrl+K), theme control in the account menu, and a crash boundary around pages.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronsUpDown, ClipboardList, KeyRound, LayoutDashboard, LogOut, Map as MapIcon,
  Moon, PlusCircle, Search, Settings as SettingsIcon, ShieldCheck, Sun, Users, UsersRound, Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import SetPasswordModal from './SetPasswordModal';
import { CommandPalette, ErrorBoundary, Kbd, Segmented, ToastProvider, cx } from './ui';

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

const THEME_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Auto' },
];

export default function AppShell() {
  const { currentUser, logout } = useAuth();
  const { preference, setTheme, isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const role = currentUser?.role || 'STUDENT';
  const groups = useNavGroups(role);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  useEffect(() => {
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const doLogout = useCallback(() => {
    logout();
    navigate('/login');
  }, [logout, navigate]);

  const commands = useMemo(
    () => [
      ...flat.map((i) => ({ id: `go-${i.to}`, group: 'Go to', label: i.label, icon: i.icon, run: () => navigate(i.to) })),
      { id: 'theme', group: 'Preferences', label: isDark ? 'Switch to light theme' : 'Switch to dark theme', icon: isDark ? Sun : Moon, run: toggleTheme },
      { id: 'settings', group: 'Account', label: 'Settings', icon: SettingsIcon, run: () => navigate('/settings') },
      { id: 'password', group: 'Account', label: 'Set or change password', icon: KeyRound, run: () => setPasswordOpen(true) },
      { id: 'logout', group: 'Account', label: 'Sign out', icon: LogOut, run: doLogout },
    ],
    [flat, isDark, toggleTheme, navigate, doLogout]
  );

  const rawName = currentUser?.full_name || currentUser?.name;
  const name = rawName && isNaN(Number(rawName)) ? rawName : currentUser?.email?.split('@')[0] || 'Account';
  const initial = name.trim().charAt(0).toUpperCase();
  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);

  const linkClass = ({ isActive }) =>
    cx(
      'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
      isActive ? 'bg-raised text-fg' : 'text-muted hover:bg-raised/70 hover:text-fg'
    );

  return (
    <ToastProvider>
      <div className="cd-root min-h-screen antialiased lg:flex">
        <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-surface lg:flex lg:w-[232px] lg:shrink-0">
          <Link to={HOME[role] || '/'} className="flex h-14 items-center gap-2.5 border-b border-line px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
            <img src="/iiitnr_logo.png" alt="" className="h-6 w-6 object-contain" />
            <span className="text-[13px] font-semibold tracking-tight">Campus Desk</span>
          </Link>

          <div className="px-3 pt-3">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-8 w-full items-center gap-2 rounded-md border border-line bg-canvas px-2.5 text-xs text-muted transition-colors hover:border-line-strong cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Search size={13} aria-hidden="true" />
              <span className="flex-1 text-left">Search</span>
              <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
              <Kbd>K</Kbd>
            </button>
          </div>

          <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Primary">
            {groups.map((g) => (
              <div key={g.label}>
                <div className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted/70">{g.label}</div>
                <div className="space-y-0.5">
                  {g.items.map(({ to, label, icon: Icon, end }) => (
                    <NavLink key={to} to={to} end={end} className={linkClass}>
                      <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
                      {label}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          <div className="relative border-t border-line p-3" ref={menuRef}>
            {menuOpen && (
              <div
                role="menu"
                data-cd-anim
                style={{ animation: 'cd-pop .12s ease', boxShadow: 'var(--shadow-pop)' }}
                className="absolute bottom-full left-3 right-3 mb-2 overflow-hidden rounded-[10px] border border-line bg-surface"
              >
                <div className="border-b border-line px-3 py-2.5">
                  <div className="truncate text-xs font-medium">{name}</div>
                  <div className="truncate text-[11px] text-muted">{currentUser?.email}</div>
                </div>
                <div className="border-b border-line px-3 py-2.5">
                  <div className="mb-1.5 text-[11px] text-muted">Theme</div>
                  <Segmented size="sm" aria-label="Theme" options={THEME_OPTIONS} value={preference} onChange={setTheme} />
                </div>
                <Link
                  to="/settings"
                  role="menuitem"
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs text-fg hover:bg-raised cursor-pointer"
                >
                  <SettingsIcon size={13} aria-hidden="true" /> Settings
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); setPasswordOpen(true); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs text-fg hover:bg-raised cursor-pointer"
                >
                  <KeyRound size={13} aria-hidden="true" /> Set or change password
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={doLogout}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs text-crit hover:bg-crit/10 cursor-pointer"
                >
                  <LogOut size={13} aria-hidden="true" /> Sign out
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-raised cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-fg">
                {initial}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium">{name}</span>
                <span className="block truncate text-[11px] text-muted">{ROLE_LABEL[role]}</span>
              </span>
              <ChevronsUpDown size={13} className="text-muted" aria-hidden="true" />
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 pb-16 lg:pb-0">
          <ErrorBoundary resetKey={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-line bg-surface px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
          aria-label="Primary mobile"
        >
          {flat.slice(0, 5).map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cx('flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium', isActive ? 'text-fg' : 'text-muted')
              }
            >
              <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          commands={commands}
          onTrackCode={(code) => navigate(`/track?code=${encodeURIComponent(code)}`)}
        />
        <SetPasswordModal isOpen={passwordOpen} onClose={() => setPasswordOpen(false)} />
      </div>
    </ToastProvider>
  );
}
