import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Lock, LogIn, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { AuthInput } from './AuthInput';
import { AuthErrorAlert, GoogleButton } from './GoogleSignIn';
import { loginSchema } from './schemas';

export function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '', rememberMe: false } });
  const rememberMe = watch('rememberMe');

  const onSubmit = async (values) => {
    try {
      const me = await login(values);
      toast.success(`Welcome back, ${me.user.name.split(' ')[0]}!`);
      const from = location.state?.from;
      navigate(from && from.startsWith('/app') ? from : me.profile?.onboardingCompleted || !me.user.roles.includes('member') ? '/app' : '/app/onboarding', { replace: true });
    } catch (err) {
      handleFormError(err, setError);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="auth-enter flex flex-col gap-2.5 [&_label]:font-semibold" noValidate>
      <AuthErrorAlert code={params.get('error')} />
      <GoogleButton next={location.state?.from} rememberMe={rememberMe} />
      <Field label="Email" error={errors.email}>
        {(p) => <AuthInput icon={Mail} type="email" autoComplete="email" placeholder="you@example.com" {...p} {...register('email')} />}
      </Field>
      <Field label="Password" error={errors.password}>
        {(p) => <AuthInput icon={Lock} type="password" autoComplete="current-password" {...p} {...register('password')} />}
      </Field>
      <div className="flex items-center justify-between gap-3">
        <Checkbox id="remember-me" className="items-center !font-normal [&_input]:mt-0" label="Keep me signed in" {...register('rememberMe')} />
        <Link to="/forgot-password" className="inline-flex shrink-0 items-center gap-1.5 text-sm font-normal text-muted-foreground hover:text-primary">
          <KeyRound className="size-3.5" aria-hidden />
          Forgot password?
        </Link>
      </div>
      <Button type="submit" className="auth-shine h-9 w-full" loading={isSubmitting}>
        {!isSubmitting && <LogIn />}
        Sign in
      </Button>
    </form>
  );
}
