import { BadgeCheck, Ban, Eye, Mail, RotateCcw, Search, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Avatar, Badge, Card, Input, SearchClear, Select } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatCurrency } from '@/lib/utils';

const STATUS_FILTER = [
  { value: '', label: 'All statuses' },
  { value: 'unverified', label: 'Unverified' },
  { value: 'pending', label: 'Pending' },
  { value: 'more_info_requested', label: 'More info requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'suspended', label: 'Suspended' },
];

export default function AdminProfessionalsPage({ type }) {
  const label = type === 'trainer' ? 'Trainers' : 'Nutritionists';
  const [filters, setFilters] = useState({ q: '', status: '', page: 1 });
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState(null);
  const query = useApi(['admin', 'professionals', type], `/admin/professionals/${type}`, { params: { ...filters, limit: 20 }, paged: true, placeholderData: (prev) => prev });
  const setStatus = useAction(({ userId, status, note }) => api.patch(`/admin/professionals/${type}/${userId}/status`, { status, ...(note ? { note } : {}) }), { invalidate: [['admin', 'professionals', type]] });
  const set = (patch) => setFilters((f) => ({ ...f, ...patch, page: 1 }));
  const suspending = target?.verificationStatus === 'approved';

  return (
    <>
      <PageHeader
        title={label}
        description={`All ${label.toLowerCase()} profiles. Verification decisions happen in the review queue.`}
        actions={
          <Button asChild variant="secondary">
            <Link to="/app/admin/verifications">
              <BadgeCheck /> Verification queue
            </Link>
          </Button>
        }
      />
      <Card className="mb-4 flex flex-col gap-3 p-3 md:flex-row">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: search.trim() });
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input className={search ? 'pl-9 pr-9' : 'pl-9'} placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label={`Search ${label.toLowerCase()}`} />
          <SearchClear show={Boolean(search)} onClear={() => { setSearch(''); set({ q: '' }); }} />
        </form>
        <Select className="md:w-52" value={filters.status} onChange={(e) => set({ status: e.target.value })} options={STATUS_FILTER} aria-label="Filter by status" />
      </Card>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={UserCheck} title={`No ${label.toLowerCase()} match`} />}>
        {({ items, meta }) => (
          <>
            <Card className="divide-y divide-border">
              {items.map((p) => (
                <div key={p._id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                  <Avatar src={p.avatar?.url} name={p.user?.name} className="size-10" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {p.user?.name}
                      {p.user?.status !== 'active' && <StatusBadge status={p.user?.status} />}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Mail className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">
                        {p.user?.email}
                        {p.headline && ` · ${p.headline}`}
                      </span>
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {p.specializations?.slice(0, 4).map((s) => (
                        <Badge key={s}>{s}</Badge>
                      ))}
                      {p.experienceYears != null && <Badge tone="neutral">{p.experienceYears} yrs</Badge>}
                      {p.fee != null && <Badge tone="neutral">{formatCurrency(p.fee, p.currency)}</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={p.verificationStatus} />
                    {p.user?._id && (
                      <Button asChild size="sm" variant="ghost">
                        <Link to={`/app/discover/${type}s/${p.user._id}`}>
                          <Eye /> Public profile
                        </Link>
                      </Button>
                    )}
                    {['approved', 'suspended'].includes(p.verificationStatus) && (
                      <Button size="sm" variant={p.verificationStatus === 'approved' ? 'ghost' : 'secondary'} onClick={() => setTarget(p)}>
                        {p.verificationStatus === 'approved' ? (
                          <>
                            <Ban /> Suspend
                          </>
                        ) : (
                          <>
                            <RotateCcw /> Reinstate
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </Card>
            <Pagination meta={meta} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </QueryState>
      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(o) => !o && setTarget(null)}
        title={suspending ? `Suspend ${target?.user?.name}'s profile?` : `Reinstate ${target?.user?.name}'s profile?`}
        description={suspending ? 'The profile is hidden from discovery. Their member account is not affected.' : 'The profile becomes visible in discovery again.'}
        confirmLabel={suspending ? 'Suspend' : 'Reinstate'}
        confirmIcon={suspending ? Ban : RotateCcw}
        destructive={suspending}
        withReason
        reasonRequired={suspending}
        reasonLabel="Note to the professional"
        onConfirm={(note) => setStatus.mutateAsync({ userId: target.user._id, status: suspending ? 'suspended' : 'approved', note })}
      />
    </>
  );
}
