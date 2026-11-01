import { MailWarning, Send } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Card } from '@/components/ui/primitives';
import { PageHeader } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api, unwrap } from '@/lib/api';
import { GymForm } from './GymForm';

export default function GymRegisterPage() {
  const { user, refreshMe, setActiveRole } = useAuth();
  const navigate = useNavigate();

  const create = async (payload) => {
    const gym = unwrap(await api.post('/gyms', payload));
    await refreshMe();
    localStorage.setItem('fs_selected_gym', gym._id);
    setActiveRole('gym_owner');
    toast.success('Gym submitted for verification. Add your logo and photos while you wait.');
    navigate('/app/gym/profile');
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Register your gym" description="Your gym appears in discovery after a WellStreak administrator verifies it. You'll be notified by email." />
      {!user?.emailVerified ? (
        <Card className="flex items-start gap-3 border-warning/30 bg-warning/5 p-5 text-sm">
          <MailWarning className="size-5 shrink-0 text-warning" aria-hidden />
          <p>Please verify your email address before registering a gym. Use the banner at the top of the page to resend the verification email.</p>
        </Card>
      ) : (
        <GymForm onSubmit={create} submitLabel="Submit for verification" submitIcon={Send} />
      )}
    </div>
  );
}
