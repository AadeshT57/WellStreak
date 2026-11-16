import { BadgeCheck, Check, FileText, Filter, History, Mail, MessageSquareMore, XCircle } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Badge, Card, Select } from '@/components/ui/primitives';
import { EmptyState, LoadingList, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatCurrency, formatDate, formatDateTime, relativeTime, titleCase } from '@/lib/utils';

const ACTIONS = {
  approve: { label: 'Approve', icon: Check, noteRequired: false, destructive: false, description: 'The profile becomes verified and appears in discovery.' },
  request_info: { label: 'Request info', icon: MessageSquareMore, noteRequired: true, destructive: false, description: 'Explain what is missing; the professional can update and resubmit.' },
  reject: { label: 'Reject', icon: XCircle, noteRequired: true, destructive: true, description: 'The professional is told why and may resubmit later.' },
};

function Detail({ id, onOpenChange, onAction }) {
  const { timezone } = useAuth();
  const query = useApi(['admin', 'verification', id], `/admin/verifications/${id}`);
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        wide
        title="Verification request"
        footer={
          query.data &&
          (() => {
            const v = query.data.verification;
            const open = ['pending', 'more_info_requested'].includes(v.status);
            if (!open && v.status === 'approved') return null;
            return (
              <>
                {open && (
                  <>
                    <Button variant="destructive" onClick={() => onAction(v, 'reject')}>
                      <XCircle /> Reject
                    </Button>
                    <Button variant="secondary" onClick={() => onAction(v, 'request_info')}>
                      <MessageSquareMore /> Request info
                    </Button>
                  </>
                )}
                {v.status !== 'approved' && (
                  <Button onClick={() => onAction(v, 'approve')}>
                    <Check /> Approve
                  </Button>
                )}
              </>
            );
          })()
        }
      >
        {query.isPending ? (
          <LoadingList rows={4} />
        ) : query.isError ? (
          <p className="text-sm text-danger">Could not load this request.</p>
        ) : (
          (() => {
            const { verification: v, profile: p } = query.data;
            const open = ['pending', 'more_info_requested'].includes(v.status);
            return (
              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-semibold">{v.user?.name}</p>
                  <Badge>{titleCase(v.professionalType)}</Badge>
                  <StatusBadge status={v.status} />
                </div>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Mail className="size-4 shrink-0" aria-hidden /> {v.user?.email} · account created {formatDate(v.user?.createdAt, timezone)}
                </p>
                {v.submissionNote && (
                  <p className="rounded-md bg-background p-3">
                    <span className="font-medium">Applicant note: </span>
                    {v.submissionNote}
                  </p>
                )}
                {p && (
                  <div className="space-y-3 rounded-md border border-border p-4">
                    {p.headline && <p className="font-medium">{p.headline}</p>}
                    {p.bio && <p className="whitespace-pre-line text-muted-foreground">{p.bio}</p>}
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-muted-foreground">Specializations</dt>
                        <dd className="mt-1 flex flex-wrap gap-1">{p.specializations?.length ? p.specializations.map((s) => <Badge key={s}>{s}</Badge>) : '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Qualifications</dt>
                        <dd>{p.qualifications?.join(', ') || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Certifications</dt>
                        <dd>{p.certifications?.length ? p.certifications.map((c) => `${c.name}${c.issuer ? ` (${c.issuer}${c.year ? `, ${c.year}` : ''})` : ''}`).join('; ') : '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Experience · fee</dt>
                        <dd>
                          {p.experienceYears ?? '—'} yrs · {p.fee != null ? formatCurrency(p.fee, p.currency) : '—'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}
                <div>
                  <p className="mb-1 flex items-center gap-1.5 font-medium">
                    <FileText className="size-4 text-muted-foreground" aria-hidden /> Documents
                  </p>
                  {v.documents?.length ? (
                    <ul className="space-y-1">
                      {v.documents.map((d) => (
                        <li key={d.publicId || d.url}>
                          <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-primary hover:underline">
                            <FileText className="size-4" aria-hidden /> {d.label || 'Document'}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">No documents uploaded.</p>
                  )}
                </div>
                {v.history?.length > 0 && (
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer">
                      <History className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
                      History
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
            );
          })()
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function AdminVerificationsPage() {
  const [filters, setFilters] = useState({ status: 'pending', type: '', page: 1 });
  const [detail, setDetail] = useState(null);
  const [pending, setPending] = useState(null);
  const query = useApi(['admin', 'verifications'], '/admin/verifications', { params: { ...filters, limit: 20 }, paged: true, placeholderData: (prev) => prev });
  const review = useAction(({ id, action, note }) => api.patch(`/admin/verifications/${id}`, { action, ...(note ? { note } : {}) }), {
    invalidate: [['admin', 'verifications'], ['admin', 'verification'], ['admin', 'dashboard'], ['admin', 'professionals']],
    onSuccess: () => setDetail(null),
  });
  const set = (patch) => setFilters((f) => ({ ...f, ...patch, page: 1 }));
  const action = pending && ACTIONS[pending.action];

  return (
    <>
      <PageHeader title="Verification requests" description="Review trainer and nutritionist credentials before they appear in discovery." />
      <Card className="mb-4 flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <Filter className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden />
        <Select
          className="sm:w-56"
          value={filters.status}
          onChange={(e) => set({ status: e.target.value })}
          options={[
            { value: 'pending', label: 'Pending' },
            { value: 'more_info_requested', label: 'More info requested' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
            { value: '', label: 'All' },
          ]}
          aria-label="Filter by status"
        />
        <Select
          className="sm:w-48"
          value={filters.type}
          onChange={(e) => set({ type: e.target.value })}
          options={[
            { value: '', label: 'All professionals' },
            { value: 'trainer', label: 'Trainers' },
            { value: 'nutritionist', label: 'Nutritionists' },
          ]}
          aria-label="Filter by type"
        />
      </Card>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={BadgeCheck} title="Nothing to review" description="New submissions will appear here." />}>
        {({ items, meta }) => (
          <>
            <Card className="divide-y divide-border">
              {items.map((v) => (
                <button key={v._id} type="button" onClick={() => setDetail(v._id)} className="flex w-full cursor-pointer items-center gap-3 p-4 text-left hover:bg-elevated/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{v.user?.name}</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <FileText className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">
                        {titleCase(v.professionalType)} · {v.documents?.length || 0} documents · updated {relativeTime(v.updatedAt)}
                      </span>
                    </p>
                  </div>
                  <StatusBadge status={v.status} />
                </button>
              ))}
            </Card>
            <Pagination meta={meta} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </QueryState>
      {detail && <Detail id={detail} onOpenChange={() => setDetail(null)} onAction={(v, a) => setPending({ v, action: a })} />}
      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(o) => !o && setPending(null)}
        title={action ? `${action.label}: ${pending.v.user?.name}` : ''}
        description={action?.description}
        confirmLabel={action?.label}
        confirmIcon={action?.icon}
        destructive={action?.destructive}
        withReason
        reasonLabel={action?.noteRequired ? 'Note to the professional (required)' : 'Note (optional)'}
        reasonRequired={action?.noteRequired}
        onConfirm={(note) => review.mutateAsync({ id: pending.v._id, action: pending.action, note })}
      />
    </>
  );
}
