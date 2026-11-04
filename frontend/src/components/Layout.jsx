import React, { useState } from 'react';
import { Outlet, Navigate, useLocation, Link } from 'react-router-dom';
import { Menu } from 'lucide-react';
import AppShell from './AppShell';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Layout() {
  const { currentUser, authInitializing, isSuperAdmin, isAdmin, isTechnician } = useAuth();
  const { isDark } = useTheme();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (authInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0b0b0d] text-zinc-100">
        <div className="flex flex-col items-center gap-3 animate-fade-in">
          <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin" />
          <p className="text-xs font-mono text-zinc-400 tracking-wider uppercase">Loading Command Desk...</p>
        </div>
      </div>
    );
  }

  const activeUser =
    currentUser ||
    (() => {
      try {
        const raw =
          localStorage.getItem('smart_complaint_auth_user') ||
          sessionStorage.getItem('smart_complaint_auth_user');
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    })();

  const hasToken = Boolean(
    localStorage.getItem('smart_complaint_auth_token') ||
    sessionStorage.getItem('smart_complaint_auth_token')
  );

  if (!activeUser && !hasToken) {
    return <Navigate to="/login" replace />;
  }

  return <AppShell />;
}
