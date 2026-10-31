import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Checkbox, Input } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { browserTimeZone } from '@/lib/utils';
import { AuthLayout } from './AuthLayout';
import { GoogleButton } from './GoogleSignIn';
import { registerSchema } from './schemas';

export default function RegisterPage() {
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
    <AuthLayout
      title="Create your account"
      description="Start tracking on your own. Connect gyms and coaches whenever you're ready."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <GoogleButton label="Sign up with Google" />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Full name" error={errors.name}>
          {(p) => <Input autoComplete="name" {...p} {...register('name')} />}
        </Field>
        <Field label="Email" error={errors.email}>
          {(p) => <Input type="email" autoComplete="email" {...p} {...register('email')} />}
        </Field>
        <Field label="Password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
          {(p) => <Input type="password" autoComplete="new-password" {...p} {...register('password')} />}
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword}>
          {(p) => <Input type="password" autoComplete="new-password" {...p} {...register('confirmPassword')} />}
        </Field>
        <div>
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
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
