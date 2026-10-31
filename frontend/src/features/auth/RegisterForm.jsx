import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/primitives';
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
    defaultValues: { name: '', email: '', password: '', confirmPassword: '', acceptTerms: false },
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
    <form onSubmit={handleSubmit(onSubmit)} className="auth-enter flex flex-col gap-3.5 [&_label]:font-semibold" noValidate>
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
      <div className="pt-0.5">
        <Checkbox
          id="acceptTerms"
          label={
            <>
              I agree to the{' '}
              <Link to="/terms" target="_blank" className="text-primary hover:underline">
                Terms of Use
              </Link>{' '}
              and{' '}
              <Link to="/privacy" target="_blank" className="text-primary hover:underline">
                Privacy Policy
              </Link>
            </>
          }
          description="FitSphere is for general wellness and is not a medical service."
          {...register('acceptTerms')}
        />
        {errors.acceptTerms && <p className="mt-1 text-xs text-danger">{errors.acceptTerms.message}</p>}
      </div>
      <Button type="submit" className="auth-shine h-9 w-full" loading={isSubmitting}>
        {!isSubmitting && <UserPlus />}
        Create account
      </Button>
    </form>
  );
}
