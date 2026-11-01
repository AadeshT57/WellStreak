import { AlertCircle } from 'lucide-react';
import { Navigate, useSearchParams } from 'react-router';
import { FullPageLoader } from '@/components/layout/guards';
import { buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { API_BASE_URL } from '@/lib/api';
import { usePlatformConfig } from '@/lib/hooks';
import { cn } from '@/lib/utils';

export const GOOGLE_ERRORS = {
  google_cancelled: 'Google sign-in was cancelled.',
  google_state: 'Your Google sign-in session expired. Please try again.',
  google_failed: 'We could not sign you in with Google. Please try again.',
  google_unverified: 'Your Google email address is not verified.',
  google_not_allowed: 'Administrator accounts must sign in with their email and password.',
  google_mismatch: 'This email is already linked to a different Google account.',
  google_disabled: 'Google sign-in is not available right now.',
  account_inactive: 'This account is suspended. Contact support if you think this is a mistake.',
  registration_closed: 'New registrations are currently closed.',
};

const safeNext = (next) => (typeof next === 'string' && next.startsWith('/app') && !next.includes('//') && !next.includes('\\') ? next : '/app');

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Full-page navigation to the backend, which redirects to Google. Hidden when Google sign-in is not configured. */
export function GoogleButton({ label = 'Continue with Google', next, rememberMe = false }) {
  const { data } = usePlatformConfig();
  if (!data?.googleEnabled) return null;
  const params = new URLSearchParams();
  if (next) params.set('next', safeNext(next));
  if (rememberMe) params.set('remember', '1');
  const query = params.toString();
  const href = `${API_BASE_URL}/auth/google/start${query ? `?${query}` : ''}`;
  return (
    <div className="flex flex-col gap-2">
      <a href={href} className={cn(buttonVariants({ variant: 'secondary' }), 'h-9 w-full')}>
        <GoogleMark /> {label}
      </a>
      <div className="flex items-center gap-3 text-xs text-subtle">
        <span className="h-px flex-1 bg-border" />
        or use your email
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}

export function AuthErrorAlert({ code }) {
  const message = code && GOOGLE_ERRORS[code];
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger">
      <AlertCircle className="mt-0.5 size-4 shrink-0" /> {message}
    </div>
  );
}

/** Landing page after the backend callback set the session cookie; the normal session restore signs the user in. */
export function GoogleCompletePage() {
  const { status } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <Navigate to={next} replace />;
  return <Navigate to="/login?error=google_failed" replace />;
}
