import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Input } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { AuthLayout } from './AuthLayout';
import { AuthErrorAlert, GoogleButton } from './GoogleSignIn';
import { loginSchema } from './schemas';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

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
    <AuthLayout
      title="Welcome back"
      description="Sign in to continue your fitness journey."
      footer={
        <>
          New to FitSphere?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <AuthErrorAlert code={params.get('error')} />
      <GoogleButton next={location.state?.from} />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email}>
          {(p) => <Input type="email" autoComplete="email" placeholder="you@example.com" {...p} {...register('email')} />}
        </Field>
        <Field label="Password" error={errors.password}>
          {(p) => <Input type="password" autoComplete="current-password" {...p} {...register('password')} />}
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm text-muted-foreground hover:text-primary">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
