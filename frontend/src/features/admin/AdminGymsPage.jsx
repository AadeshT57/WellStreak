import { Ban, Building2, Calendar, Check, Clock, Dumbbell, History, MapPin, MessageSquareMore, Phone, RotateCcw, Search, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Avatar, Badge, Card, Input, SearchClear, Select } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { DAYS } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { formatDate, formatDateTime, titleCase } from '@/lib/utils';

const STATUS_FILTER = [
  { value: '', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'suspended', label: 'Suspended' },
];

const ACTIONS = {
  approve: { label: 'Approve', icon: Check, from: ['pending', 'rejected'], noteRequired: false, destructive: false, description: 'The gym becomes publicly discoverable and the owner is notified by email.' },
  request_info: { label: 'Request info', icon: MessageSquareMore, from: ['pending'], noteRequired: true, destructive: false, description: 'Explain what is missing. The gym stays pending until the owner responds.' },
  reject: { label: 'Reject', icon: XCircle, from: ['pending'], noteRequired: true, destructive: true, description: 'The owner is told why and can update and resubmit.' },
  suspend: { label: 'Suspend', icon: Ban, from: ['approved'], noteRequired: true, destructive: true, description: 'The gym is hidden from discovery and check-ins stop working.' },
  reinstate: { label: 'Reinstate', icon: RotateCcw, from: ['suspended'], noteRequired: false, destructive: false, description: 'The gym becomes visible again.' },
};

function GymDetail({ gym, onOpenChange, onAction }) {
  const { timezone } = useAuth();
  const v = gym.verification || {};
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        wide
        title={gym.name}
        description={`Owner: ${gym.owner?.name} (${gym.owner?.email})`}
        footer={(() => {
          const actions = Object.entries(ACTIONS).filter(([, a]) => a.from.includes(gym.status));
          if (!actions.length) return null;
          return actions.map(([key, a]) => (
            <Button key={key} variant={key === 'approve' || key === 'reinstate' ? 'default' : a.destructive ? 'destructive' : 'secondary'} onClick={() => onAction(gym, key)}>
              <a.icon /> {a.label}
            </Button>
          ));
        })()}
      >
        <div className="space-y-4 text-sm">
          {gym.coverImage?.url && <img src={gym.coverImage.url} alt="" className="h-36 w-full rounded-lg object-cover" />}
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={gym.status} />
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Calendar className="size-3.5" aria-hidden /> Submitted {formatDate(v.submittedAt, timezone)}
            </span>
          </div>
          {gym.description && <p className="whitespace-pre-line text-muted-foreground">{gym.description}</p>}
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="size-3.5" aria-hidden /> Address
              </dt>
              <dd>
                {gym.address?.line1}
                {gym.address?.line2 && `, ${gym.address.line2}`}, {gym.address?.city}, {gym.address?.state} {gym.address?.postalCode}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Phone className="size-3.5" aria-hidden /> Contact
              </dt>
              <dd>
                {gym.contactPhone} · {gym.email}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Dumbbell className="size-3.5" aria-hidden /> Facilities
              </dt>
              <dd className="mt-1 flex flex-wrap gap-1">{gym.facilities?.length ? gym.facilities.map((f) => <Badge key={f}>{f}</Badge>) : '—'}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5" aria-hidden /> Hours
              </dt>
              <dd>
                {gym.operatingHours?.length
                  ? gym.operatingHours.map((h) => (
                      <p key={h.day}>
                        {DAYS[h.day].slice(0, 3)}: {h.closed ? 'Closed' : `${h.open}–${h.close}`}
                      </p>
                    ))
                  : '—'}
              </dd>
            </div>
          </dl>
          {gym.gallery?.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {gym.gallery.map((g) => (
                <img key={g.publicId || g.url} src={g.url} alt="" className="size-24 shrink-0 rounded-md object-cover" />
              ))}
            </div>
          )}
          {v.infoRequest && (
            <p className="rounded-md border border-warning/30 bg-warning/5 p-3">
              <span className="font-medium">Information requested: </span>
              {v.infoRequest}
            </p>
          )}
          {v.ownerResponse && (
            <p className="rounded-md border border-border bg-background p-3">
              <span className="font-medium">Owner response: </span>
              {v.ownerResponse}
            </p>
          )}
          {v.history?.length > 0 && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">
                <History className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
                Verification history
              </summary>
              <ul className="mt-2 space-y-1">
                {[...v.history].reverse().map((h, i) => (
                  <li key={i}>
                    {titleCase(h.action)} · {formatDateTime(h.at, timezone)}
                    {h.note && ` — ${h.note}`}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminGymsPage() {
  const { timezone } = useAuth();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ q: '', status: params.get('status') || '', page: 1 });
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [pending, setPending] = useState(null);
  const query = useApi(['admin', 'gyms'], '/admin/gyms', { params: { ...filters, limit: 20 }, paged: true, placeholderData: (prev) => prev });
  const review = useAction(({ id, action, note }) => api.patch(`/admin/gyms/${id}/verification`, { action, ...(note ? { note } : {}) }), {
    invalidate: [['admin', 'gyms'], ['admin', 'dashboard']],
    onSuccess: () => setDetail(null),
  });
  const set = (patch) => setFilters((f) => ({ ...f, ...patch, page: 1 }));
  const action = pending && ACTIONS[pending.action];

  return (
    <>
      <PageHeader title="Gyms" description="Review registrations and manage gym visibility. Every decision is audit-logged and the owner is notified." />
      <Card className="mb-4 flex flex-col gap-3 p-3 md:flex-row">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: search.trim() });
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input className={search ? 'pl-9 pr-9' : 'pl-9'} placeholder="Search gym name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search gyms" />
          <SearchClear show={Boolean(search)} onClear={() => { setSearch(''); set({ q: '' }); }} />
        </form>
        <Select className="md:w-44" value={filters.status} onChange={(e) => set({ status: e.target.value })} options={STATUS_FILTER} aria-label="Filter by status" />
      </Card>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={Building2} title="No gyms match" description={filters.status === 'pending' ? 'The review queue is clear.' : undefined} />}>
        {({ items, meta }) => (
          <>
            <Card className="divide-y divide-border">
              {items.map((g) => (
                <button key={g._id} type="button" onClick={() => setDetail(g)} className="flex w-full cursor-pointer items-center gap-3 p-4 text-left hover:bg-elevated/50">
                  <Avatar src={g.logo?.url} name={g.name} className="size-10 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{g.name}</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">
                        {g.address?.city} · {g.owner?.name} · submitted {formatDate(g.verification?.submittedAt, timezone)}
                      </span>
                    </p>
                  </div>
                  <StatusBadge status={g.status} />
                </button>
              ))}
            </Card>
            <Pagination meta={meta} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </QueryState>
      {detail && <GymDetail gym={detail} onOpenChange={() => setDetail(null)} onAction={(gym, a) => setPending({ gym, action: a })} />}
      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(o) => !o && setPending(null)}
        title={action ? `${action.label}: ${pending.gym.name}` : ''}
        description={action?.description}
        confirmLabel={action?.label}
        confirmIcon={action?.icon}
        destructive={action?.destructive}
        withReason
        reasonLabel={action?.noteRequired ? 'Note to the owner (required)' : 'Note to the owner (optional)'}
        reasonRequired={action?.noteRequired}
        onConfirm={(note) => review.mutateAsync({ id: pending.gym._id, action: pending.action, note })}
      />
    </>
  );
}
