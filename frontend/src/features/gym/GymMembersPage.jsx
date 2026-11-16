import { Ban, CalendarDays, Check, History, MoreHorizontal, RefreshCw, RotateCcw, Search, Users, Wallet, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/overlays';
import { Card, Input, SearchClear, Select } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ActivateDialog, HistoryDialog, MEMBERSHIP_INVALIDATE, NoteDialog, PaymentsDialog, RenewDialog } from './membershipDialogs';
import { GymSelector, NoGym, useSelectedGym } from './useSelectedGym';

const STATUS_FILTERS = [
  { value: '', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'cancelled', label: 'Cancelled' },
];

const NOTE_ACTIONS = {
  reject: { title: 'Reject membership request', confirmLabel: 'Reject', confirmIcon: XCircle, destructive: true },
  suspend: { title: 'Suspend membership', confirmLabel: 'Suspend', confirmIcon: Ban, destructive: true },
  cancel: { title: 'Cancel membership', confirmLabel: 'Cancel membership', confirmIcon: Ban, destructive: true },
};

/** Renders the row actions and the dialog for the selected one. Shared with the Requests page. */
export function MembershipActions({ membership: m, gymId }) {
  const [open, setOpen] = useState(null);
  const status = useAction(({ action, note }) => api.patch(`/memberships/${m._id}/status`, { action, ...(note ? { note } : {}) }), { invalidate: MEMBERSHIP_INVALIDATE(gymId) });
  const close = () => setOpen(null);
  const can = {
    approve: m.status === 'pending',
    reject: m.status === 'pending',
    renew: ['active', 'expired'].includes(m.status),
    suspend: m.status === 'active',
    reactivate: ['suspended', 'expired', 'cancelled'].includes(m.status),
    cancel: ['active', 'suspended'].includes(m.status),
  };

  return (
    <>
      {m.status === 'pending' ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setOpen('approve')}>
            <Check /> Approve
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen('reject')}>
            <XCircle /> Reject
          </Button>
        </div>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${m.member?.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {can.renew && (
              <DropdownMenuItem onSelect={() => setOpen('renew')}>
                <RefreshCw /> Renew
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setOpen('payments')}>
              <Wallet /> Payments
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setOpen('history')}>
              <History /> History
            </DropdownMenuItem>
            {(can.suspend || can.reactivate || can.cancel) && <DropdownMenuSeparator />}
            {can.reactivate && (
              <DropdownMenuItem onSelect={() => setOpen('reactivate')}>
                <RotateCcw /> Reactivate
              </DropdownMenuItem>
            )}
            {can.suspend && (
              <DropdownMenuItem onSelect={() => setOpen('suspend')}>
                <Ban /> Suspend
              </DropdownMenuItem>
            )}
            {can.cancel && (
              <DropdownMenuItem className="text-danger" onSelect={() => setOpen('cancel')}>
                <XCircle /> Cancel membership
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {(open === 'approve' || open === 'reactivate') && <ActivateDialog membership={m} gymId={gymId} action={open} onOpenChange={close} />}
      {open === 'renew' && <RenewDialog membership={m} gymId={gymId} onOpenChange={close} />}
      {open === 'payments' && <PaymentsDialog membership={m} gymId={gymId} onOpenChange={close} />}
      {open === 'history' && <HistoryDialog membership={m} onOpenChange={close} />}
      {NOTE_ACTIONS[open] && <NoteDialog {...NOTE_ACTIONS[open]} onOpenChange={close} onConfirm={(note) => status.mutateAsync({ action: open, note })} />}
    </>
  );
}

function paidTotal(m) {
  return (m.payments || []).filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);
}

export default function GymMembersPage() {
  const { timezone } = useAuth();
  const { gyms, gymId, setGymId } = useSelectedGym();
  const [filters, setFilters] = useState({ status: '', q: '', expiringInDays: '', page: 1 });
  const [search, setSearch] = useState('');
  const query = useApi(['gym-members', gymId], gymId ? `/gyms/${gymId}/members` : null, { params: { ...filters, limit: 20 }, paged: true, placeholderData: (prev) => prev });
  if (!gymId) return <NoGym />;
  const set = (patch) => setFilters((f) => ({ ...f, ...patch, page: 1 }));

  return (
    <>
      <PageHeader title="Members" description="Approve requests, assign plans, record payments and manage renewals." actions={<GymSelector gyms={gyms} gymId={gymId} setGymId={setGymId} />} />
      <Card className="mb-4 flex flex-col gap-3 p-3 md:flex-row md:items-center">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: search.trim() });
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <Input className={search ? 'pl-9 pr-9' : 'pl-9'} placeholder="Name or exact email, press Enter" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search members" />
          <SearchClear show={Boolean(search)} onClear={() => { setSearch(''); set({ q: '' }); }} />
        </form>
        <Select className="md:w-44" value={filters.status} onChange={(e) => set({ status: e.target.value, expiringInDays: '' })} options={STATUS_FILTERS} aria-label="Filter by status" />
        <Select
          className="md:w-48"
          value={filters.expiringInDays}
          onChange={(e) => set({ expiringInDays: e.target.value, status: '' })}
          options={[
            { value: '', label: 'Any end date' },
            { value: '7', label: 'Expiring in 7 days' },
            { value: '30', label: 'Expiring in 30 days' },
          ]}
          aria-label="Filter by expiry"
        />
      </Card>

      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={Users} title="No memberships match" description={filters.status || filters.q || filters.expiringInDays ? 'Try clearing the filters.' : 'Members appear here when they request to join from your public gym page.'} />}>
        {({ items, meta }) => (
          <>
            {/* Desktop table */}
            <Card className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Member</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Period</th>
                    <th className="px-4 py-3 font-medium">Paid</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((m) => (
                    <tr key={m._id} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-medium">{m.member?.name || 'Former user'}</p>
                        <p className="text-xs text-muted-foreground">{m.member?.email}</p>
                      </td>
                      <td className="px-4 py-3">{m.planSnapshot?.name || <span className="text-muted-foreground">—</span>}</td>
                      <td className="px-4 py-3 text-muted-foreground">{m.startDate ? `${formatDate(m.startDate, timezone)} – ${formatDate(m.endDate, timezone)}` : `Requested ${formatDate(m.createdAt, timezone)}`}</td>
                      <td className="px-4 py-3">{m.payments?.length ? formatCurrency(paidTotal(m), m.planSnapshot?.currency) : '—'}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={m.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <MembershipActions membership={m} gymId={gymId} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {items.map((m) => (
                <Card key={m._id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{m.member?.name || 'Former user'}</p>
                      <p className="truncate text-xs text-muted-foreground">{m.member?.email}</p>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                    {m.planSnapshot?.name || 'No plan yet'}
                    {m.endDate && ` · until ${formatDate(m.endDate, timezone)}`}
                  </p>
                  <div className="mt-3 flex justify-end">
                    <MembershipActions membership={m} gymId={gymId} />
                  </div>
                </Card>
              ))}
            </div>
            <Pagination meta={meta} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </QueryState>
    </>
  );
}
