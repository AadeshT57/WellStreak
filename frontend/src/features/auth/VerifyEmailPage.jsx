import { ArrowRight, CheckCircle2, Loader2, LogIn, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { api, apiError } from '@/lib/api';
import { AuthLayout } from './AuthLayout';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { status: authStatus, refreshMe } = useAuth();
  const [state, setState] = useState({ status: 'verifying', message: '' });
  const started = useRef(false);

  useEffect(() => {
    // Tokens are single-use, so guard against StrictMode's double effect invocation.
    if (started.current) return;
    started.current = true;
    if (token.length < 20) {
      setState({ status: 'error', message: 'This verification link is incomplete.' });
      return;
    }
    api
      .post('/auth/verify-email', { token })
      .then(() => setState({ status: 'success', message: 'Your email address is verified.' }))
      .catch((err) => setState({ status: 'error', message: apiError(err).message }));
  }, [token]);

  useEffect(() => {
    if (state.status === 'success' && authStatus === 'authenticated') refreshMe().catch(() => {});
  }, [state.status, authStatus, refreshMe]);

  const next = authStatus === 'authenticated' ? '/app' : '/login';
  return (
    <AuthLayout title="Email verification">
      <div className="flex flex-col items-center rounded-lg border border-border bg-card p-6 text-center">
        {state.status === 'verifying' && <Loader2 className="mb-3 size-8 animate-spin text-primary" aria-hidden />}
        {state.status === 'success' && <CheckCircle2 className="mb-3 size-8 text-success" aria-hidden />}
        {state.status === 'error' && <XCircle className="mb-3 size-8 text-danger" aria-hidden />}
        <p className="text-sm text-muted-foreground">{state.status === 'verifying' ? 'Verifying your email…' : state.message}</p>
        {state.status === 'error' && authStatus === 'authenticated' && <p className="mt-2 text-xs text-subtle">You can request a new link from the banner inside the app.</p>}
      </div>
      {state.status !== 'verifying' && (
        <Button asChild className="mt-6 w-full">
          <Link to={next}>
            {authStatus === 'authenticated' ? (
              <>
                Go to dashboard <ArrowRight />
              </>
            ) : (
              <>
                <LogIn /> Sign in
              </>
            )}
          </Link>
        </Button>
      )}
    </AuthLayout>
  );
}
