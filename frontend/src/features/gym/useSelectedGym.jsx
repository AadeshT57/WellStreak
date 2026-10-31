import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';

const KEY = 'fs_selected_gym';

/** Owners can run several gyms; the selection is a UI preference only (the API checks ownership). */
export function useSelectedGym() {
  const { gyms } = useAuth();
  const [stored, setStored] = useState(() => localStorage.getItem(KEY));
  const gym = gyms.find((g) => g._id === stored) || gyms[0] || null;
  const setGymId = (id) => {
    localStorage.setItem(KEY, id);
    setStored(id);
  };
  return { gyms, gym, gymId: gym?._id, setGymId };
}

export function GymSelector({ gyms, gymId, setGymId }) {
  if (gyms.length <= 1) return null;
  return <Select className="h-9 w-56" value={gymId} onChange={(e) => setGymId(e.target.value)} options={gyms.map((g) => ({ value: g._id, label: g.name }))} aria-label="Select gym" />;
}

export function NoGym() {
  return (
    <EmptyState
      icon={Building2}
      title="You haven't registered a gym yet"
      description="Register your gym to publish plans, manage members and run QR check-ins."
      action={
        <Button asChild>
          <Link to="/app/gym/register">
            <Plus /> Register a gym
          </Link>
        </Button>
      }
    />
  );
}
