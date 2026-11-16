import { Ban, Calendar, Clock, Flag, Mail, RotateCcw, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Badge, Card, Input, RoleBadge, SearchClear, Select } from '@/components/ui/primitives';
import { EmptyState, LoadingList, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { formatDate, formatDateTime } from '@/lib/utils';

const ROLE_FILTER = [{ value: '', label: 'All roles' }, ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))];
const STATUS_FILTER = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'deactivated', label: 'Deactivated' },
  { value: 'deletion_requested', label: 'Deletion requested' },
];

function UserDetail({ id, onOpenChange }) {
  const { timezone } = useAuth();
  const query = useApi(['admin', 'user', id], `/admin/users/${id}`);
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent title="Account details" description="Administrators see account metadata only — never members' health records.">
        {query.isPending ? (
          <LoadingList rows={3} />
        ) : query.isError ? (
          <p className="text-sm text-danger">Could not load this account.</p>
        ) : (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Name</dt>
              <dd className="font-medium">{query.data.user.name}</dd>
            </div>
            <div className="col-span-2">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Mail className="size-3.5" aria-hidden /> Email
              </dt>
              <dd>
                {query.data.user.email} {query.data.user.emailVerified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Unverified</Badge>}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Status</dt>
              <dd>
                <StatusBadge status={query.data.user.status} />
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Calendar className="size-3.5" aria-hidden /> Joined
              </dt>
              <dd>{formatDate(query.data.user.createdAt, timezone)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Roles</dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {query.data.user.roles.map((r) => (
                  <RoleBadge key={r} role={r} />
                ))}
              </dd>
            </div>
            {query.data.trainer && (
              <div>
                <dt className="text-xs text-muted-foreground">Trainer profile</dt>
                <dd>
                  <StatusBadge status={query.data.trainer.verificationStatus} />
                </dd>
              </div>
            )}
            {query.data.nutritionist && (
              <div>
                <dt className="text-xs text-muted-foreground">Nutritionist profile</dt>
                <dd>
                  <StatusBadge status={query.data.nutritionist.verificationStatus} />
                </dd>
              </div>
            )}
            {query.data.gyms.length > 0 && (
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Gyms owned</dt>
                <dd className="mt-1 space-y-1">
                  {query.data.gyms.map((g) => (
                    <p key={g._id} className="flex items-center gap-2">
                      {g.name} <StatusBadge status={g.status} />
                    </p>
                  ))}
                </dd>
              </div>
            )}
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Flag className="size-3.5" aria-hidden /> Reports against
              </dt>
              <dd>{query.data.reports}</dd>
            </div>
            {query.data.user.lastLoginAt && (
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="size-3.5" aria-hidden /> Last sign-in
                </dt>
                <dd>{formatDateTime(query.data.user.lastLoginAt, timezone)}</dd>
              </div>
            )}
            {query.data.user.statusReason && (
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Status reason</dt>
                <dd>{query.data.user.statusReason}</dd>
              </div>
            )}
          </dl>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function AdminUsersPage() {
  const { user: me, timezone, adminCan } = useAuth();
  const canManage = adminCan('users.manage');
  const [filters, setFilters] = useState({ q: '', role: '', status: '', page: 1 });
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [target, setTarget] = useState(null);
  const query = useApi(['admin', 'users'], '/admin/users', { params: { ...filters, limit: 25 }, paged: true, placeholderData: (prev) => prev });
  const setStatus = useAction(({ id, status, reason }) => api.patch(`/admin/users/${id}/status`, { status, ...(reason ? { reason } : {}) }), { invalidate: [['admin', 'users'], ['admin', 'dashboard']] });
  const set = (patch) => setFilters((f) => ({ ...f, ...patch, page: 1 }));
  const suspending = target?.status === 'active';

  return (
    <>
      <PageHeader title="Users" description={canManage ? 'Search accounts, review roles and suspend or reactivate access.' : 'Search accounts and review roles. Opening an account is recorded in the audit log.'} />
      <Card className="mb-4 flex flex-col gap-3 p-3 md:flex-row">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: search.trim() });
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input className={search ? 'pl-9 pr-9' : 'pl-9'} placeholder="Name or email, press Enter" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search users" />
          <SearchClear show={Boolean(search)} onClear={() => { setSearch(''); set({ q: '' }); }} />
        </form>
        <Select className="md:w-44" value={filters.role} onChange={(e) => set({ role: e.target.value })} options={ROLE_FILTER} aria-label="Filter by role" />
        <Select className="md:w-48" value={filters.status} onChange={(e) => set({ status: e.target.value })} options={STATUS_FILTER} aria-label="Filter by status" />
      </Card>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={Users} title="No users match" />}>
        {({ items, meta }) => (
          <>
            <Card className="divide-y divide-border">
              {items.map((u) => {
                const isAdmin = u.roles.includes('admin');
                const isMe = u._id === me?._id;
                return (
                  <div key={u._id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center">
                    <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => setDetail(u._id)}>
                      <p className="truncate font-medium hover:text-primary">{u.name}</p>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="size-3.5 shrink-0" aria-hidden />
                        <span className="truncate">
                          {u.email} · joined {formatDate(u.createdAt, timezone)}
                        </span>
                      </p>
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {u.roles.map((r) => (
                        <RoleBadge key={r} role={r} />
                      ))}
                      <StatusBadge status={u.status} />
                      {canManage && !isAdmin && !isMe && ['active', 'suspended'].includes(u.status) && (
                        <Button size="sm" variant={u.status === 'active' ? 'ghost' : 'secondary'} onClick={() => setTarget(u)}>
                          {u.status === 'active' ? (
                            <>
                              <Ban /> Suspend
                            </>
                          ) : (
                            <>
                              <RotateCcw /> Reactivate
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
            <Pagination meta={meta} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </QueryState>
      {detail && <UserDetail id={detail} onOpenChange={() => setDetail(null)} />}
      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(o) => !o && setTarget(null)}
        title={suspending ? `Suspend ${target?.name}?` : `Reactivate ${target?.name}?`}
        description={suspending ? 'They will be signed out on every device and cannot sign in until reactivated. This action is audit-logged.' : 'They will be able to sign in again. This action is audit-logged.'}
        confirmLabel={suspending ? 'Suspend account' : 'Reactivate'}
        confirmIcon={suspending ? Ban : RotateCcw}
        destructive={suspending}
        withReason
        reasonRequired={suspending}
        onConfirm={(reason) => setStatus.mutateAsync({ id: target._id, status: suspending ? 'suspended' : 'active', reason })}
      />
    </>
  );
}
