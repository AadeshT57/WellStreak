import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Send } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Input } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { AuthLayout } from './AuthLayout';
import { resetSchema } from './schemas';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const { status, logout } = useAuth();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirmPassword: '' } });

  const onSubmit = async ({ password }) => {
    try {
      await api.post('/auth/reset-password', { token, password });
      if (status === 'authenticated') await logout().catch(() => {});
      toast.success('Password updated. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      handleFormError(err, setError);
    }
  };

  if (token.length < 20) {
    return (
      <AuthLayout title="Invalid reset link" description="This link is incomplete or has expired.">
        <Button asChild className="w-full">
          <Link to="/forgot-password">
            <Send /> Request a new link
          </Link>
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password" description="All other signed-in devices will be signed out.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="New password" error={errors.password} hint="At least 8 characters, with a letter and a number.">
          {(p) => <Input type="password" autoComplete="new-password" {...p} {...register('password')} />}
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword}>
          {(p) => <Input type="password" autoComplete="new-password" {...p} {...register('confirmPassword')} />}
        </Field>
        <Button type="submit" className="w-full" loading={isSubmitting}>
          {!isSubmitting && <KeyRound />} Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
