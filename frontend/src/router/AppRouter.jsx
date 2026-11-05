/**
 * SmartComplaintHandler - Master Application Router
 * Blueprint Reference: V1/M1/frontend/04_app_router.md
 * Role: Declarative client-side routing hierarchy enforcing strict role-based access control (RBAC).
 * Enforces role-specific default home redirects, strict technician isolation, and clean path nomenclature.
 */
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import Layout from '../components/Layout';
import CampusTwinMap from '../components/campusTwin/CampusTwinMap';
import DesignKit from '../pages/DesignKit';
import ForgotPassword from '../pages/ForgotPassword';
import Settings from '../pages/Settings';
import { Button } from '../components/ui';
import SubmitComplaint from '../pages/SubmitComplaint';
import TrackTicket from '../pages/TrackTicket';
import AdminDashboard from '../pages/AdminDashboard';
import StudentDashboard from '../pages/StudentDashboard';
import TechnicianWorkstation from '../pages/TechnicianWorkstation';
import SquadsPage from '../pages/SquadsPage';
import SuperAdminDashboard from '../pages/SuperAdminDashboard';
import StaffDirectoryPage from '../pages/StaffDirectoryPage';
import Login from '../pages/Login';
import Register from '../pages/Register';
import ResidenceInfo from '../pages/ResidenceInfo';
import { useAuth } from '../context/AuthContext';

/**
 * Smart role-based home redirector.
 * Automatically lands authenticated users on their primary operational workplace.
 */
function RoleHomeRedirect() {
  const { currentUser, authInitializing } = useAuth();

  if (authInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const activeUser =
    currentUser ||
    (() => {
      try {
        const raw = localStorage.getItem('smart_complaint_auth_user') || sessionStorage.getItem('smart_complaint_auth_user');
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    })();

  if (!activeUser) {
    return <Navigate to="/login" replace />;
  }

  switch (activeUser.role) {
    case 'STUDENT':
      return <Navigate to="/student" replace />;
    case 'TECHNICIAN':
      return <Navigate to="/technician" replace />;
    case 'ADMIN':
      return <Navigate to="/operations" replace />;
    case 'SUPER_ADMIN':
      return <Navigate to="/superadmin" replace />;
    default:
      return <Navigate to="/map" replace />;
  }
}

/**
 * Route protection guard checking authenticated role permissions.
 */
function ProtectedRoute({ children, allowedRoles, fallbackRoute = '/student' }) {
  const { currentUser, authInitializing } = useAuth();

  if (authInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const activeUser =
    currentUser ||
    (() => {
      try {
        const raw = localStorage.getItem('smart_complaint_auth_user') || sessionStorage.getItem('smart_complaint_auth_user');
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    })();

  const hasToken = Boolean(
    localStorage.getItem('smart_complaint_auth_token') || sessionStorage.getItem('smart_complaint_auth_token')
  );

  if (!activeUser && !hasToken) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && activeUser && !allowedRoles.includes(activeUser.role)) {
    // Redirect unauthorized attempts to their default workplace
    const redirect =
      currentUser.role === 'STUDENT'
        ? '/student'
        : currentUser.role === 'TECHNICIAN'
        ? '/technician'
        : currentUser.role === 'SUPER_ADMIN'
        ? '/superadmin'
        : '/operations';
    return <Navigate to={redirect} replace />;
  }

  return children;
}

function NotFound() {
  return (
    <div className="cd-root mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-xs text-muted">404</p>
      <h1 className="mt-2 text-lg font-semibold tracking-tight">Page not found</h1>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
        That address does not exist, or it moved. Head back and try again.
      </p>
      <Button to="/" variant="primary" className="mt-5">Go home</Button>
    </div>
  );
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <div className="modern-app min-h-screen">
      <Routes>
        {/* Standalone Authentication & Onboarding Pages (NO Navbar / Footer) */}
        {import.meta.env.DEV && <Route path="/design" element={<DesignKit />} />}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/residence-info" element={<ResidenceInfo />} />
        <Route path="/residence" element={<ResidenceInfo />} />
        <Route path="/onboarding" element={<ResidenceInfo />} />

        {/* Main Application Shell (Strictly Protected - Requires Authentication) */}
        <Route path="/" element={<Layout />}>
          {/* Dynamic Role-Based Home Landing */}
          <Route index element={<RoleHomeRedirect />} />

          {/* Institutional Campus Map & Digital Twin Locator */}
          <Route path="map" element={<CampusTwinMap />} />
          <Route path="settings" element={<Settings />} />

          {/* Grievance Submission */}
          <Route
            path="submit"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN', 'SUPER_ADMIN']}>
                <SubmitComplaint />
              </ProtectedRoute>
            }
          />

          {/* Ticket Status Tracker */}
          <Route
            path="track"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN', 'SUPER_ADMIN', 'TECHNICIAN']}>
                <TrackTicket />
              </ProtectedRoute>
            }
          />

          {/* Student Self-Service Grievance Portal */}
          <Route
            path="student"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN', 'SUPER_ADMIN']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />

          {/* Field Squad Technician Workstation — STRICTLY TECHNICIAN ONLY */}
          <Route
            path="technician"
            element={
              <ProtectedRoute allowedRoles={['TECHNICIAN']} fallbackRoute="/student">
                <TechnicianWorkstation />
              </ProtectedRoute>
            }
          />

          {/* Facilities Operations Console — Strictly for Facility Admins (SuperAdmin has dedicated /superadmin) */}
          <Route
            path="operations"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']} fallbackRoute="/superadmin">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          {/* Backward-compatibility alias for /admin */}
          <Route path="admin" element={<Navigate to="/operations" replace />} />

          {/* Maintenance Squads & Dispatch Workload Balancer */}
          <Route
            path="squads"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']} fallbackRoute="/student">
                <SquadsPage />
              </ProtectedRoute>
            }
          />

          {/* Super Admin Directorate Overview */}
          <Route
            path="superadmin"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']} fallbackRoute="/operations">
                <SuperAdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Super Admin Staff Directory & RBAC Governance */}
          <Route
            path="superadmin/staff"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']} fallbackRoute="/operations">
                <StaffDirectoryPage />
              </ProtectedRoute>
            }
          />
          <Route path="staff" element={<Navigate to="/superadmin/staff" replace />} />

          {/* Data Editor deactivated for now (redirects to /superadmin) */}
          <Route path="superadmin/editor" element={<Navigate to="/superadmin" replace />} />
          <Route path="superadmin/data" element={<Navigate to="/superadmin" replace />} />
          <Route path="data-editor" element={<Navigate to="/superadmin" replace />} />

          {/* Catch-all 404 */}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      </div>
    </BrowserRouter>
  );
}
