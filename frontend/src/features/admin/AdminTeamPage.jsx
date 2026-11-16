import { KeyRound, Mail, Save, ShieldOff, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/form';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Badge, Card, Checkbox, Input } from '@/components/ui/primitives';
import { EmptyState, LoadingList, PageHeader, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { relativeTime } from '@/lib/utils';

const TEAM_KEY = ['admin', 'team'];

function PermissionChecklist({ catalogue, value, onChange }) {
  const toggle = (key) => onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 flex items-center gap-1.5 text-sm font-medium">
        <KeyRound className="size-4 text-muted-foreground" aria-hidden /> Privileges
      </legend>
      {catalogue.map((p) => (
        <Checkbox
          key={p.key}
          id={`perm-${p.key}`}
          label={p.label}
          description={p.key === 'admins.manage' ? 'Can add and remove administrators and change their privileges.' : undefined}
          checked={value.includes(p.key)}
          onChange={() => toggle(p.key)}
        />
      ))}
    </fieldset>
  );
}

function AdminDialog({ catalogue, admin, onClose }) {
  const editing = Boolean(admin);
  const [email, setEmail] = useState('');
  const [permissions, setPermissions] = useState(admin?.permissions || ['users.read']);
  const save = useAction(() => (editing ? api.patch(`/admin/team/${admin._id}`, { permissions }) : api.post('/admin/team', { email: email.trim(), permissions })), {
    invalidate: [TEAM_KEY],
    onSuccess: onClose,
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={editing ? `Privileges for ${admin.name}` : 'Add an administrator'}
        description={editing ? 'Changes apply on their next request.' : 'The person must already have a verified WellStreak account with a password.'}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              <X /> Cancel
            </Button>
            <Button type="submit" form="admin-team-form" loading={save.isPending} disabled={!permissions.length || (!editing && !email.trim())}>
              {!save.isPending && (editing ? <Save /> : <UserPlus />)}
              {editing ? 'Save privileges' : 'Add administrator'}
            </Button>
          </>
        }
      >
        <form
          id="admin-team-form"
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {!editing && (
            <Field label="Account email" required>
              {(p) => <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@example.com" autoComplete="off" required {...p} />}
            </Field>
          )}
          <PermissionChecklist catalogue={catalogue} value={permissions} onChange={setPermissions} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminTeamPage() {
  const { user: me } = useAuth();
  const query = useApi(TEAM_KEY, '/admin/team');
  const [dialog, setDialog] = useState(null); // 'new' | admin object
  const [removing, setRemoving] = useState(null);
  const remove = useAction((id) => api.delete(`/admin/team/${id}`), { invalidate: [TEAM_KEY] });

  return (
    <>
      <PageHeader
        eyebrow="Platform administration"
        title="Admin team"
        description="Grant each administrator only the privileges they need. Every change is recorded in the audit log."
        actions={
          query.data && (
            <Button onClick={() => setDialog('new')}>
              <UserPlus /> Add administrator
            </Button>
          )
        }
      />
      <QueryState query={query} loading={<LoadingList rows={3} />} isEmpty={(d) => !d.admins.length} empty={<EmptyState icon={KeyRound} title="No administrators" />}>
        {({ admins, catalogue }) => {
          const labelOf = Object.fromEntries(catalogue.map((p) => [p.key, p.label]));
          return (
            <>
              <Card className="divide-y divide-border">
                {admins.map((a) => {
                  const isMe = a._id === me?._id;
                  return (
                    <div key={a._id} className="flex flex-col gap-3 p-4 md:flex-row md:items-start">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          {a.name}
                          {isMe && <Badge>You</Badge>}
                          {a.superAdmin && <Badge tone="primary">Super admin</Badge>}
                          {a.status !== 'active' && <StatusBadge status={a.status} />}
                        </p>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Mail className="size-3.5 shrink-0" aria-hidden />
                          <span className="truncate">
                            {a.email} · {a.lastLoginAt ? `last sign-in ${relativeTime(a.lastLoginAt)}` : 'never signed in'}
                          </span>
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {a.superAdmin ? (
                            <span className="text-xs text-muted-foreground">All privileges</span>
                          ) : (
                            a.permissions.map((p) => (
                              <Badge key={p} tone="neutral" className="max-w-full whitespace-normal rounded-lg">
                                {labelOf[p] || p}
                              </Badge>
                            ))
                          )}
                        </div>
                      </div>
                      {!isMe && (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="secondary" onClick={() => setDialog(a)}>
                            <KeyRound /> Edit privileges
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setRemoving(a)}>
                            <ShieldOff /> Remove
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </Card>
              <p className="mt-3 text-xs text-subtle">You cannot change your own privileges; ask another super admin. Administrators always sign in with a password, never Google.</p>
              {dialog && <AdminDialog catalogue={catalogue} admin={dialog === 'new' ? null : dialog} onClose={() => setDialog(null)} />}
            </>
          );
        }}
      </QueryState>
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name} as administrator?`}
        description="They keep their WellStreak account but lose access to the admin portal immediately."
        confirmLabel="Remove access"
        confirmIcon={ShieldOff}
        destructive
        onConfirm={() => remove.mutateAsync(removing._id)}
      />
    </>
  );
}
