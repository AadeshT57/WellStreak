import { Inbox, UserCog, UserPlus } from 'lucide-react';
import { Card } from '@/components/ui/primitives';
import { EmptyState, LoadingList, PageHeader, Pagination, QueryState } from '@/components/ui/states';
import { useApi } from '@/lib/hooks';
import { relativeTime } from '@/lib/utils';
import { useState } from 'react';
import { MembershipActions } from './GymMembersPage';
import { ProfessionalRow, professionalsKey, useRemoveProfessional } from './GymTrainersPage';
import { GymSelector, NoGym, useSelectedGym } from './useSelectedGym';

export default function GymRequestsPage() {
  const { gyms, gymId, setGymId } = useSelectedGym();
  const [page, setPage] = useState(1);
  const memberships = useApi(['gym-members', gymId], gymId ? `/gyms/${gymId}/members` : null, { params: { status: 'pending', page, limit: 20 }, paged: true });
  const pros = useApi(professionalsKey(gymId), gymId ? `/gyms/${gymId}/trainers` : null);
  const { setTarget, dialog } = useRemoveProfessional(gymId);
  if (!gymId) return <NoGym />;
  const incoming = (pros.data || []).filter((c) => c.status === 'pending' && !c.initiatedByGym);

  return (
    <>
      <PageHeader title="Requests" description="Membership requests and professionals asking to join your gym." actions={<GymSelector gyms={gyms} gymId={gymId} setGymId={setGymId} />} />
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <UserPlus className="size-4" aria-hidden /> Membership requests
        </h2>
        <QueryState query={memberships} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={Inbox} title="No pending membership requests" description="New requests from members appear here." />}>
          {({ items, meta }) => (
            <>
              <div className="space-y-2">
                {items.map((m) => (
                  <Card key={m._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{m.member?.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.member?.email} · requested {relativeTime(m.createdAt)}
                        {m.planSnapshot?.name && ` · wants ${m.planSnapshot.name}`}
                      </p>
                      {m.requestMessage && <p className="mt-1 text-sm text-muted-foreground">“{m.requestMessage}”</p>}
                    </div>
                    <MembershipActions membership={m} gymId={gymId} />
                  </Card>
                ))}
              </div>
              <Pagination meta={meta} onPage={setPage} />
            </>
          )}
        </QueryState>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <UserCog className="size-4" aria-hidden /> Professional association requests
        </h2>
        {pros.isPending ? (
          <LoadingList rows={2} />
        ) : incoming.length ? (
          <div className="space-y-2">
            {incoming.map((c) => (
              <ProfessionalRow key={c._id} connection={c} gymId={gymId} onRemove={setTarget} />
            ))}
          </div>
        ) : (
          <EmptyState icon={UserCog} title="No pending association requests" description="Trainers and nutritionists can request to join your gym from their profile." />
        )}
      </section>
      {dialog}
    </>
  );
}
