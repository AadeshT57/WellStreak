import { ArrowRight, Ban, Building2, CalendarPlus, Check, Hourglass, Link2, MessageSquareText, Save, Search, ShieldCheck, ShieldOff, Unlink, Users, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, Tabs, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Avatar, Badge, Card, Checkbox } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { SCOPES, scopeLabel } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { formatDate, relativeTime } from '@/lib/utils';

const TYPE_LABEL = { member_trainer: 'Trainer', member_nutritionist: 'Nutritionist', trainer_gym: 'Gym trainer', nutritionist_gym: 'Gym nutritionist' };
const isClient = (c) => c.type === 'member_trainer' || c.type === 'member_nutritionist';
const proType = (c) => (c.type.startsWith('member_') ? c.type.replace('member_', '') : c.type.replace('_gym', ''));

function counterpart(c) {
  if (c.viewer === 'member') return { name: c.professional?.name, sub: TYPE_LABEL[c.type] };
  if (c.viewer === 'professional') return c.gym ? { name: c.gym.name, sub: 'Gym association', logo: c.gym.logo?.url, isGym: true } : { name: c.member?.name, sub: 'Client' };
  return { name: c.professional?.name, sub: `${proType(c) === 'trainer' ? 'Trainer' : 'Nutritionist'} at ${c.gym?.name}` };
}

function SharingDialog({ connection, grant, onOpenChange }) {
  const [scopes, setScopes] = useState([]);
  useEffect(() => {
    if (connection) setScopes(grant?.scopes || connection.grantedPermissions || []);
  }, [connection, grant]);
  const save = useAction((body) => api.post('/permissions/grants', body), { invalidate: [['connections'], ['grants']], success: 'Sharing preferences updated', onSuccess: () => onOpenChange(false) });
  const revoke = useAction((id) => api.delete(`/permissions/grants/${id}`), { invalidate: [['connections'], ['grants']], success: 'Access revoked', onSuccess: () => onOpenChange(false) });
  const toggle = (s) => setScopes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  return (
    <Dialog open={Boolean(connection)} onOpenChange={(o) => !o && onOpenChange(false)}>
      <DialogContent
        title="Data sharing"
        description={connection ? `Choose what ${connection.professional?.name} can see. Changes apply immediately.` : ''}
        footerClassName="justify-between"
        footer={
          <>
            {grant ? (
              <Button variant="destructive" onClick={() => revoke.mutate(grant._id)} loading={revoke.isPending}>
                {!revoke.isPending && <ShieldOff />} Stop sharing everything
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={() => save.mutate({ connectionId: connection._id, scopes })} loading={save.isPending}>
              {!save.isPending && <Save />} Save
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {SCOPES.map(({ scope, label }) => (
            <Checkbox key={scope} id={`scope-${scope}`} label={label} description={scope === 'notes:write' ? 'Allow them to add coaching notes to your profile' : scope === 'plans:read' ? 'See every plan assigned to you, including from other coaches' : undefined} checked={scopes.includes(scope)} onChange={() => toggle(scope)} />
          ))}
        </div>
        <p className="mt-4 rounded-md bg-background p-3 text-xs text-muted-foreground">Professionals always see plans they assigned to you. Anything else requires your permission here, and you can revoke it at any time.</p>
      </DialogContent>
    </Dialog>
  );
}

function NotesDialog({ connection, onOpenChange }) {
  const { timezone } = useAuth();
  const query = useApi(['connection-notes', connection?._id], connection ? `/connections/${connection._id}/notes` : null);
  return (
    <Dialog open={Boolean(connection)} onOpenChange={(o) => !o && onOpenChange(false)}>
      <DialogContent title="Coaching notes" description={connection ? `Notes from ${connection.professional?.name}` : ''}>
        <QueryState query={query} empty={<p className="text-sm text-muted-foreground">No notes yet.</p>}>
          {(notes) => (
            <ul className="space-y-3">
              {notes.map((n) => (
                <li key={n._id} className="rounded-md bg-background p-3">
                  <p className="whitespace-pre-line text-sm">{n.body}</p>
                  <p className="mt-1 text-xs text-subtle">
                    {n.author?.name} · {formatDate(n.createdAt, timezone, { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </DialogContent>
    </Dialog>
  );
}

export default function ConnectionsPage() {
  const { timezone, activeRole } = useAuth();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [sharing, setSharing] = useState(null);
  const [notesFor, setNotesFor] = useState(null);
  const query = useApi(['connections'], '/connections', { params: { status, page, limit: 20 }, paged: true, placeholderData: (p) => p });
  const grants = useApi(['grants'], '/permissions/grants');
  const respond = useAction(({ id, action }) => api.patch(`/connections/${id}`, { action }), { invalidate: [['connections'], ['grants']] });
  const end = useAction((id) => api.delete(`/connections/${id}`), { invalidate: [['connections'], ['grants']] });

  const grantFor = (c) => grants.data?.given?.find((g) => g.connection === c._id);

  return (
    <>
      <PageHeader title="My Connections" description="Your trainers, nutritionists, gym associations and what each of them can access." />
      <Tabs
        value={status}
        onValueChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        className="mb-4"
      >
        <TabsList>
          <TabsTrigger value="">
            <Users /> All
          </TabsTrigger>
          <TabsTrigger value="pending">
            <Hourglass /> Pending
          </TabsTrigger>
          <TabsTrigger value="accepted">
            <Link2 /> Active
          </TabsTrigger>
          <TabsTrigger value="revoked">
            <Unlink /> Ended
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <QueryState
        query={query}
        empty={
          <EmptyState
            icon={Link2}
            title="No connections here"
            description="Connect with verified trainers and nutritionists from Discover. You'll choose exactly what they can see."
            action={
              activeRole === 'member' && (
                <Button asChild>
                  <Link to="/app/discover?tab=trainers">
                    <Search /> Find a professional
                  </Link>
                </Button>
              )
            }
          />
        }
      >
        {({ items, meta }) => (
          <>
            <div className="space-y-3">
              {items.map((c) => {
                const other = counterpart(c);
                const grant = c.viewer === 'member' ? grantFor(c) : null;
                const shared = grant?.scopes || c.grantedPermissions || [];
                const initiatedByMe = c.viewer === 'member' || (c.viewer === 'professional' && c.initiatedBy === c.professional?._id) || (c.viewer === 'gym_owner' && c.initiatedBy !== c.professional?._id);
                return (
                  <Card key={c._id} className="p-4 sm:p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        {other.isGym ? (
                          <Avatar src={other.logo} name={other.name} className="rounded-lg" />
                        ) : (
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">{c.gym ? <Building2 className="size-4" aria-hidden /> : <Users className="size-4" aria-hidden />}</div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold">{other.name || 'Unknown'}</p>
                            <StatusBadge status={c.status} />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {other.sub} · {c.status === 'accepted' ? `connected ${formatDate(c.acceptedAt, timezone)}` : `updated ${relativeTime(c.updatedAt)}`}
                          </p>
                          {c.message && c.status === 'pending' && <p className="mt-2 rounded-md bg-background px-3 py-2 text-sm text-muted-foreground">“{c.message}”</p>}
                          {isClient(c) && (c.status === 'accepted' || c.status === 'pending') && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              <ShieldCheck className="size-4 text-primary" aria-hidden />
                              {(c.status === 'pending' ? c.requestedPermissions : shared)?.length ? (
                                (c.status === 'pending' ? c.requestedPermissions : shared).map((s) => (
                                  <Badge key={s} tone={c.status === 'pending' ? 'neutral' : 'primary'}>
                                    {scopeLabel(s)}
                                  </Badge>
                                ))
                              ) : (
                                <span className="text-xs text-muted-foreground">No personal data shared</span>
                              )}
                              {c.status === 'pending' && <span className="text-xs text-subtle">(shared once accepted)</span>}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 sm:justify-end">
                        {c.canRespond && (
                          <>
                            <Button size="sm" onClick={() => respond.mutate({ id: c._id, action: 'accept' })} loading={respond.isPending && respond.variables?.id === c._id && respond.variables?.action === 'accept'}>
                              {!(respond.isPending && respond.variables?.id === c._id && respond.variables?.action === 'accept') && <Check />} Accept
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => respond.mutate({ id: c._id, action: 'reject' })}>
                              <XCircle /> Decline
                            </Button>
                          </>
                        )}
                        {c.viewer === 'member' && c.status === 'accepted' && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => setSharing({ connection: c, grant })}>
                              <ShieldCheck /> Data sharing
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setNotesFor(c)}>
                              <MessageSquareText /> Notes
                            </Button>
                            <Button asChild size="sm" variant="ghost">
                              <Link to={`/app/discover/${proType(c)}s/${c.professional?._id}`}>
                                <CalendarPlus /> Book
                              </Link>
                            </Button>
                          </>
                        )}
                        {c.viewer === 'professional' && isClient(c) && c.status === 'accepted' && (
                          <Button asChild size="sm" variant="secondary">
                            <Link to={`/app/${proType(c)}/clients/${c.member?._id}`}>
                              Open client <ArrowRight />
                            </Link>
                          </Button>
                        )}
                        {c.status === 'pending' && initiatedByMe && !c.canRespond && (
                          <ConfirmButton size="sm" variant="ghost" title="Cancel this request?" confirmLabel="Cancel request" confirmIcon={Ban} destructive onConfirm={() => end.mutateAsync(c._id)}>
                            <X /> Cancel request
                          </ConfirmButton>
                        )}
                        {c.status === 'accepted' && (
                          <ConfirmButton
                            size="sm"
                            variant="ghost"
                            title="End this connection?"
                            description={isClient(c) ? 'All data-sharing permissions are revoked immediately. Existing assigned plans remain visible to you.' : 'The association will end immediately.'}
                            confirmLabel="End connection"
                            confirmIcon={Unlink}
                            destructive
                            onConfirm={() => end.mutateAsync(c._id)}
                          >
                            <Unlink /> End
                          </ConfirmButton>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>

      <SharingDialog connection={sharing?.connection} grant={sharing?.grant} onOpenChange={() => setSharing(null)} />
      <NotesDialog connection={notesFor} onOpenChange={() => setNotesFor(null)} />
    </>
  );
}
