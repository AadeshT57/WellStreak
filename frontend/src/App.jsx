import { lazy, Suspense, useEffect, useRef } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { AppShell } from './components/layout/AppShell';
import { FullPageLoader, GuestOnly, HomeGate, RequireAuth, RequirePermission, RequireRole } from './components/layout/guards';
import { PublicLayout } from './components/layout/PublicLayout';
import { LoadingCards } from './components/ui/states';
import LandingPage from './features/landing/LandingPage';

const page = (loader) => lazy(loader);

// Public & auth. The landing page is part of the first bundle: loading it later left the
// header and footer on screen with an empty middle until that second download finished.
const AuthPage = page(() => import('./features/auth/AuthPage'));
const ContactPage = page(() => import('./features/legal/ContactPage'));
const ForgotPasswordPage = page(() => import('./features/auth/ForgotPasswordPage'));
const ResetPasswordPage = page(() => import('./features/auth/ResetPasswordPage'));
const VerifyEmailPage = page(() => import('./features/auth/VerifyEmailPage'));
const NotFoundPage = page(() => import('./features/landing/NotFoundPage'));
const PrivacyPage = page(() => import('./features/legal/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = page(() => import('./features/legal/LegalPages').then((m) => ({ default: m.TermsPage })));
const GoogleCompletePage = page(() => import('./features/auth/GoogleSignIn').then((m) => ({ default: m.GoogleCompletePage })));

// Member
const MemberOverview = page(() => import('./features/member/OverviewPage'));
const OnboardingPage = page(() => import('./features/member/OnboardingPage'));
const LogPage = page(() => import('./features/member/LogPage'));
const MyFitnessPage = page(() => import('./features/member/MyFitnessPage'));
const WorkoutsPage = page(() => import('./features/member/WorkoutsPage'));
const NutritionPage = page(() => import('./features/member/NutritionPage'));
const ProgressPage = page(() => import('./features/member/ProgressPage'));
const MembershipsPage = page(() => import('./features/member/MembershipsPage'));
const PlanDetailPage = page(() => import('./features/member/PlanDetailPage'));
const ConnectionsPage = page(() => import('./features/member/ConnectionsPage'));
const DiscoverPage = page(() => import('./features/discover/DiscoverPage'));
const GymDetailPage = page(() => import('./features/discover/GymDetailPage'));
const ProfessionalDetailPage = page(() => import('./features/discover/ProfessionalDetailPage'));

// Shared
const AppointmentsPage = page(() => import('./features/shared/AppointmentsPage'));
const NotificationsPage = page(() => import('./features/shared/NotificationsPage'));
const ProfilePage = page(() => import('./features/shared/ProfilePage'));

// Gym owner
const GymOverviewPage = page(() => import('./features/gym/GymOverviewPage'));
const GymRegisterPage = page(() => import('./features/gym/GymRegisterPage'));
const GymProfilePage = page(() => import('./features/gym/GymProfilePage'));
const GymPlansPage = page(() => import('./features/gym/GymPlansPage'));
const GymMembersPage = page(() => import('./features/gym/GymMembersPage'));
const GymTrainersPage = page(() => import('./features/gym/GymTrainersPage'));
const GymAttendancePage = page(() => import('./features/gym/GymAttendancePage'));
const GymRequestsPage = page(() => import('./features/gym/GymRequestsPage'));

// Professionals (trainer & nutritionist share components)
const ProOverviewPage = page(() => import('./features/professional/ProOverviewPage'));
const ProClientsPage = page(() => import('./features/professional/ProClientsPage'));
const ProClientDetailPage = page(() => import('./features/professional/ProClientDetailPage'));
const ProPlansPage = page(() => import('./features/professional/ProPlansPage'));
const ProSchedulePage = page(() => import('./features/professional/ProSchedulePage'));
const ProProfilePage = page(() => import('./features/professional/ProProfilePage'));

// Admin
const AdminOverviewPage = page(() => import('./features/admin/AdminOverviewPage'));
const AdminUsersPage = page(() => import('./features/admin/AdminUsersPage'));
const AdminGymsPage = page(() => import('./features/admin/AdminGymsPage'));
const AdminProfessionalsPage = page(() => import('./features/admin/AdminProfessionalsPage'));
const AdminVerificationsPage = page(() => import('./features/admin/AdminVerificationsPage'));
const AdminReportsPage = page(() => import('./features/admin/AdminReportsPage'));
const AdminAuditLogsPage = page(() => import('./features/admin/AdminAuditLogsPage'));
const AdminSettingsPage = page(() => import('./features/admin/AdminSettingsPage'));
const AdminAnalyticsPage = page(() => import('./features/admin/AdminAnalyticsPage'));
const AdminTeamPage = page(() => import('./features/admin/AdminTeamPage'));

function professionalRoutes(type) {
  return (
    <Route path={type} element={<RequireRole role={type} />}>
      <Route index element={<ProOverviewPage type={type} />} />
      <Route path="clients" element={<ProClientsPage type={type} />} />
      <Route path="clients/:memberId" element={<ProClientDetailPage type={type} />} />
      <Route path="plans" element={<ProPlansPage type={type} />} />
      <Route path="schedule" element={<ProSchedulePage type={type} />} />
      <Route path="profile" element={<ProProfilePage type={type} />} />
    </Route>
  );
}

export default function App() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <ScrollManager />
      <Routes>
        <Route path="/" element={<HomeGate />}>
          <Route element={<PublicLayout />}>
            <Route index element={<LandingPage />} />
          </Route>
        </Route>
        <Route element={<PublicLayout />}>
          <Route element={<SuspenseOutlet fallback={<div className="min-h-[60vh]" />} />}>
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
        <Route path="/auth/google/complete" element={<GoogleCompletePage />} />
        <Route element={<GuestOnly />}>
          <Route element={<AuthPage />}>
            <Route path="/login" element={null} />
            <Route path="/register" element={null} />
          </Route>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/app/onboarding" element={<OnboardingPage />} />
          <Route
            path="/app"
            element={<AppShell />}
          >
            <Route element={<SuspenseOutlet />}>
              <Route element={<RequireRole role="member" />}>
                <Route index element={<MemberOverview />} />
                <Route path="log" element={<LogPage />} />
                <Route path="fitness" element={<MyFitnessPage />} />
                <Route path="workouts" element={<WorkoutsPage />} />
                <Route path="nutrition" element={<NutritionPage />} />
                <Route path="progress" element={<ProgressPage />} />
                <Route path="memberships" element={<MembershipsPage />} />
                <Route path="discover" element={<DiscoverPage />} />
                <Route path="discover/gyms/:id" element={<GymDetailPage />} />
                <Route path="discover/:type/:id" element={<ProfessionalDetailPage />} />
                <Route path="plans/:kind/:id" element={<PlanDetailPage />} />
              </Route>

              <Route path="connections" element={<ConnectionsPage />} />
              <Route path="appointments" element={<AppointmentsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="gym/register" element={<GymRegisterPage />} />

              <Route path="gym" element={<RequireRole role="gym_owner" />}>
                <Route index element={<GymOverviewPage />} />
                <Route path="profile" element={<GymProfilePage />} />
                <Route path="plans" element={<GymPlansPage />} />
                <Route path="members" element={<GymMembersPage />} />
                <Route path="trainers" element={<GymTrainersPage />} />
                <Route path="attendance" element={<GymAttendancePage />} />
                <Route path="requests" element={<GymRequestsPage />} />
                <Route path="settings" element={<ProfilePage />} />
              </Route>

              {professionalRoutes('trainer')}
              {professionalRoutes('nutritionist')}

              <Route path="admin" element={<RequireRole role="admin" />}>
                <Route index element={<AdminOverviewPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
                <Route element={<RequirePermission permission="analytics.read" />}>
                  <Route path="analytics" element={<AdminAnalyticsPage />} />
                </Route>
                <Route element={<RequirePermission permission="users.read" />}>
                  <Route path="users" element={<AdminUsersPage />} />
                </Route>
                <Route element={<RequirePermission permission="gyms.review" />}>
                  <Route path="gyms" element={<AdminGymsPage />} />
                </Route>
                <Route element={<RequirePermission permission="professionals.review" />}>
                  <Route path="trainers" element={<AdminProfessionalsPage type="trainer" />} />
                  <Route path="nutritionists" element={<AdminProfessionalsPage type="nutritionist" />} />
                  <Route path="verifications" element={<AdminVerificationsPage />} />
                </Route>
                <Route element={<RequirePermission permission="reports.manage" />}>
                  <Route path="reports" element={<AdminReportsPage />} />
                </Route>
                <Route element={<RequirePermission permission="audit.read" />}>
                  <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                </Route>
                <Route element={<RequirePermission permission="admins.manage" />}>
                  <Route path="team" element={<AdminTeamPage />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/app" replace />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}

if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';

/**
 * Scrolls to the top on load, on every page change and when the current page's link is clicked again, or to the
 * `#section` in the URL (sections may render after a lazy chunk loads). Search-only changes (tabs, filters) keep the position.
 */
function ScrollManager() {
  const { pathname, search, hash, key } = useLocation();
  const prev = useRef(null);
  useEffect(() => {
    const last = prev.current;
    prev.current = { pathname, search };
    if (last && last.pathname === pathname && last.search !== search) return undefined;
    if (!hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return undefined;
    }
    let tries = 0;
    const timer = setInterval(() => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el || ++tries > 20) {
        clearInterval(timer);
        el?.scrollIntoView({ behavior: 'smooth' });
      }
    }, 50);
    return () => clearInterval(timer);
  }, [pathname, search, hash, key]);
  return null;
}

/** Keeps the shell visible while a lazily-loaded page chunk downloads. */
function SuspenseOutlet({ fallback = <LoadingCards count={3} /> }) {
  return (
    <Suspense fallback={fallback}>
      <Outlet />
    </Suspense>
  );
}
