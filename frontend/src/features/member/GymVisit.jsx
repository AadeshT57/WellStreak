import { LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { formatStay, formatTime } from '@/lib/utils';

const LIMITS = [6, 12, 24];

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function OpenVisitBanner({ visits }) {
  const { timezone } = useAuth();
  const now = useNow();
  const checkout = useAction((membershipId) => api.post('/attendance/check-out/me', { membershipId }), {
    invalidate: [['attendance'], ['memberships'], ['fitness']],
    success: 'Checked out',
  });
  if (!visits?.length) return null;
  return (
    <div className="mb-6 space-y-3">
      {visits.map((visit) => (
        <Card key={visit._id} className="flex flex-wrap items-center justify-between gap-3 border-primary/30 bg-primary/5 p-4">
          <div>
            <p className="text-sm font-semibold">You're checked in{visit.gym?.name ? ` at ${visit.gym.name}` : ''}</p>
            <p className="text-sm text-muted-foreground">
              Since {formatTime(visit.checkedInAt, timezone)} · {formatStay(visit.checkedInAt, now)}
            </p>
          </div>
          <Button onClick={() => checkout.mutate(visit.membership)} loading={checkout.isPending}>
            {!checkout.isPending && <LogOut />} Check out
          </Button>
        </Card>
      ))}
    </div>
  );
}

export function AutoCheckoutPicker({ hours = 6 }) {
  const save = useAction((next) => api.patch('/attendance/auto-checkout', { hours: next }), {
    invalidate: [['attendance'], ['memberships']],
    success: (data) => `Visits now close automatically after ${data.hours} hours`,
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">If you forget to check out, close the visit after</span>
      {LIMITS.map((limit) => (
        <Button key={limit} size="sm" variant={hours === limit ? 'default' : 'secondary'} disabled={save.isPending} onClick={() => hours !== limit && save.mutate(limit)}>
          {limit}h
        </Button>
      ))}
    </div>
  );
}
