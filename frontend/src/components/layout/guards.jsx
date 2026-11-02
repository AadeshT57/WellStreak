import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/context/AuthContext';
import { Logo } from './Logo';

export function FullPageLoader() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4" aria-busy="true">
      <Logo className="text-2xl" />
      <div className="h-1 w-32 overflow-hidden rounded-full bg-elevated">
        <div className="h-full w-1/3 animate-[slide-up_1s_ease-in-out_infinite_alternate] rounded-full bg-primary" />
      </div>
    </div>
  );
}

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

export function GuestOnly() {
  const { status } = useAuth();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <Navigate to="/app" replace />;
  return <Outlet />;
}

/** Home is the marketing page for visitors and the dashboard for an existing session. */
export function HomeGate() {
  const { status } = useAuth();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <Navigate to="/app" replace />;
  return <Outlet />;
}

/** Client-side role gate for UX only; the API enforces authorisation on every request. */
export function RequireRole({ role }) {
  const { hasRole, setActiveRole, activeRole } = useAuth();
  const allowed = hasRole(role);
  useEffect(() => {
    if (allowed && activeRole !== role) setActiveRole(role);
  }, [allowed, role, activeRole, setActiveRole]);
  if (!allowed) return <Navigate to="/app" replace />;
  return <Outlet />;
}

/** Hides admin areas the administrator has no privilege for (UX only; the API returns 403 regardless). */
export function RequirePermission({ permission }) {
  const { adminCan } = useAuth();
  if (!adminCan(permission)) return <Navigate to="/app/admin" replace />;
  return <Outlet />;
}
