import { BadgeCheck, Check, Clock, Send, Trash2, Undo2, UserCheck, UserPlus, Users, XCircle } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Avatar, Badge, Card, Input, Select, Textarea } from '@/components/ui/primitives';
import { EmptyState, PageHeader, QueryState, StatusBadge } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { relativeTime } from '@/lib/utils';
import { GymSelector, NoGym, useSelectedGym } from './useSelectedGym';

export const professionalsKey = (gymId) => ['gym-professionals', gymId];

function InviteDialog({ open, onOpenChange, gymId }) {
  const [form, setForm] = useState({ email: '', professionalType: 'trainer', message: '' });
  const invite = useAction((body) => api.post(`/gyms/${gymId}/trainers/invite`, body), {
    invalidate: [professionalsKey(gymId)],
    success: 'Invitation sent',
    onSuccess: () => {
      setForm({ email: '', professionalType: 'trainer', message: '' });
      onOpenChange(false);
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Invite a professional"
        description="They must already have a WellStreak account with the trainer or nutritionist role. They keep their own account and can accept or decline."
        footer={
          <Button type="submit" form="invite-professional-form" loading={invite.isPending}>
            {!invite.isPending && <Send />} Send invitation
          </Button>
        }
      >
        <form
          id="invite-professional-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            invite.mutate({ email: form.email.trim(), professionalType: form.professionalType, ...(form.message.trim() ? { message: form.message.trim() } : {}) });
          }}
        >
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Email</span>
            <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="coach@example.com" />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Role at your gym</span>
            <Select
              value={form.professionalType}
              onChange={(e) => setForm({ ...form, professionalType: e.target.value })}
              options={[
                { value: 'trainer', label: 'Trainer' },
                { value: 'nutritionist', label: 'Nutritionist' },
              ]}
            />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Message (optional)</span>
            <Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} maxLength={500} />
          </label>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** One association row with accept/decline (incoming) or remove/withdraw actions. */
export function ProfessionalRow({ connection: c, gymId, onRemove }) {
  const respond = useAction(({ action }) => api.patch(`/connections/${c._id}`, { action }), { invalidate: [professionalsKey(gymId), ['gym-dashboard', gymId]] });
  const pendingIncoming = c.status === 'pending' && !c.initiatedByGym;
  const accepting = respond.isPending && respond.variables?.action === 'accept';
  const rejecting = respond.isPending && respond.variables?.action === 'reject';
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <Avatar src={c.profile?.avatar?.url} name={c.professional?.name} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {c.professional?.name || 'Former user'}
          <Badge tone="neutral">{c.type === 'trainer_gym' ? 'Trainer' : 'Nutritionist'}</Badge>
          {c.profile?.verificationStatus === 'approved' && <Badge tone="success">
              <BadgeCheck className="size-3" aria-hidden /> Verified
            </Badge>}
        </p>
        <p className="truncate text-sm text-muted-foreground">{c.profile?.headline || c.professional?.email}</p>
        {c.status === 'pending' && (
          <p className="mt-1 text-xs text-subtle">
            {c.initiatedByGym ? 'Invitation sent' : 'Requested to join'} {relativeTime(c.createdAt)}
            {c.message && ` · “${c.message}”`}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={c.status} />
        {pendingIncoming ? (
          <>
            <Button size="sm" onClick={() => respond.mutate({ action: 'accept' })} loading={accepting}>
              {!accepting && <Check />} Accept
            </Button>
            <Button size="sm" variant="ghost" onClick={() => respond.mutate({ action: 'reject' })} loading={rejecting}>
              {!rejecting && <XCircle />} Decline
            </Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => onRemove(c)}>
            {c.status === 'pending' ? <Undo2 /> : <Trash2 />} {c.status === 'pending' ? 'Withdraw' : 'Remove'}
          </Button>
        )}
      </div>
    </Card>
  );
}

export function useRemoveProfessional(gymId) {
  const [target, setTarget] = useState(null);
  const remove = useAction((id) => api.delete(`/gyms/${gymId}/trainers/${id}`), { invalidate: [professionalsKey(gymId), ['gym-dashboard', gymId]] });
  const dialog = (
    <ConfirmDialog
      open={Boolean(target)}
      onOpenChange={(o) => !o && setTarget(null)}
      title={target?.status === 'pending' ? 'Withdraw invitation?' : `Remove ${target?.professional?.name}?`}
      description="They will no longer appear on your public gym page. Their own account and clients are not affected."
      confirmLabel={target?.status === 'pending' ? 'Withdraw' : 'Remove'}
      destructive
      confirmIcon={target?.status === 'pending' ? Undo2 : Trash2}
      onConfirm={() => remove.mutateAsync(target._id)}
    />
  );
  return { setTarget, dialog };
}

export default function GymTrainersPage() {
  const { gyms, gymId, setGymId } = useSelectedGym();
  const [inviteOpen, setInviteOpen] = useState(false);
  const query = useApi(professionalsKey(gymId), gymId ? `/gyms/${gymId}/trainers` : null);
  const { setTarget, dialog } = useRemoveProfessional(gymId);
  if (!gymId) return <NoGym />;
  const inviteButton = (
    <Button onClick={() => setInviteOpen(true)}>
      <UserPlus /> Invite
    </Button>
  );

  return (
    <>
      <PageHeader title="Trainers & nutritionists" description="Professionals associated with your gym appear on your public profile." actions={<><GymSelector gyms={gyms} gymId={gymId} setGymId={setGymId} />{inviteButton}</>} />
      <QueryState query={query} empty={<EmptyState icon={Users} title="No professionals yet" description="Invite trainers and nutritionists by email, or accept requests from professionals who want to join your gym." action={inviteButton} />}>
        {(list) => {
          const accepted = list.filter((c) => c.status === 'accepted');
          const pending = list.filter((c) => c.status === 'pending');
          return (
            <div className="space-y-6">
              {pending.length > 0 && (
                <section>
                  <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <Clock className="size-4" aria-hidden /> Pending ({pending.length})
                  </h2>
                  <div className="space-y-2">
                    {pending.map((c) => (
                      <ProfessionalRow key={c._id} connection={c} gymId={gymId} onRemove={setTarget} />
                    ))}
                  </div>
                </section>
              )}
              <section>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <UserCheck className="size-4" aria-hidden /> Associated ({accepted.length})
                </h2>
                {accepted.length ? (
                  <div className="space-y-2">
                    {accepted.map((c) => (
                      <ProfessionalRow key={c._id} connection={c} gymId={gymId} onRemove={setTarget} />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No accepted associations yet.</p>
                )}
              </section>
            </div>
          );
        }}
      </QueryState>
      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} gymId={gymId} />
      {dialog}
    </>
  );
}
