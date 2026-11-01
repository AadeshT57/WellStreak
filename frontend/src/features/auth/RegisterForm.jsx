import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { useAuth } from '@/context/AuthContext';
import { browserTimeZone } from '@/lib/utils';
import { AuthInput } from './AuthInput';
import { GoogleButton } from './GoogleSignIn';
import { registerSchema } from './schemas';

export function RegisterForm() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async ({ name, email, password }) => {
    try {
      await registerAccount({ name, email, password, timezone: browserTimeZone(), acceptTerms: true });
      toast.success('Account created! We sent a verification link to your email.');
      navigate('/app/onboarding', { replace: true });
    } catch (err) {
      handleFormError(err, setError);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="auth-enter flex flex-col gap-2.5 [&_label]:font-semibold" noValidate>
      <GoogleButton label="Sign up with Google" />
      <Field label="Full name" error={errors.name}>
        {(p) => <AuthInput icon={User} autoComplete="name" placeholder="Aarav Sharma" {...p} {...register('name')} />}
      </Field>
      <Field label="Email" error={errors.email}>
        {(p) => <AuthInput icon={Mail} type="email" autoComplete="email" placeholder="you@example.com" {...p} {...register('email')} />}
      </Field>
      <Field label="Password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
        {(p) => <AuthInput icon={Lock} type="password" autoComplete="new-password" {...p} {...register('password')} />}
      </Field>
      <Field label="Confirm password" error={errors.confirmPassword}>
        {(p) => <AuthInput icon={ShieldCheck} type="password" autoComplete="new-password" {...p} {...register('confirmPassword')} />}
      </Field>
      <Button type="submit" className="auth-shine mt-1 h-9 w-full" loading={isSubmitting}>
        {!isSubmitting && <UserPlus />}
        Create account
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        By creating an account, you agree to the{' '}
        <Link to="/terms" target="_blank" className="font-medium text-primary hover:underline">
          Terms of Use
        </Link>{' '}
        and{' '}
        <Link to="/privacy" target="_blank" className="font-medium text-primary hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
