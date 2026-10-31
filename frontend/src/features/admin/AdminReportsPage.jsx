import { ArrowRight, Clock, Filter, Flag, Save } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Badge, Card, Select, Textarea } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatDateTime, relativeTime, titleCase } from '@/lib/utils';

const STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'reviewing', label: 'Reviewing' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

const targetLink = (r) =>
  ({
    gym: '/app/admin/gyms',
    trainer: '/app/admin/trainers',
    nutritionist: '/app/admin/nutritionists',
    user: '/app/admin/users',
  })[r.targetType];

function ReportDialog({ report, onOpenChange }) {
  const { timezone } = useAuth();
  const [status, setStatus] = useState(report.status === 'open' ? 'reviewing' : report.status);
  const [note, setNote] = useState(report.resolutionNote || '');
  const save = useAction(() => api.patch(`/admin/reports/${report._id}`, { status, ...(note.trim() ? { resolutionNote: note.trim() } : {}) }), {
    invalidate: [['admin', 'reports'], ['admin', 'dashboard']],
    onSuccess: () => onOpenChange(false),
  });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent title={`Report: ${titleCase(report.reason)}`} description={`Filed by ${report.reporter?.name || 'a user'} · ${formatDateTime(report.createdAt, timezone)}`}>
        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-2">
            <Badge>{titleCase(report.targetType)}</Badge>
            <code className="text-xs text-muted-foreground">{report.targetId}</code>
            <Button asChild size="sm" variant="link">
              <Link to={targetLink(report)}>
                Open {report.targetType} admin <ArrowRight />
              </Link>
            </Button>
          </div>
          {report.details ? <p className="whitespace-pre-line rounded-md bg-background p-3">{report.details}</p> : <p className="text-muted-foreground">No details provided.</p>}
          <label className="block space-y-1.5">
            <span className="font-medium">Status</span>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} />
          </label>
          <label className="block space-y-1.5">
            <span className="font-medium">Resolution note (internal)</span>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
          </label>
          <div className="flex justify-end">
            <Button onClick={() => save.mutate()} loading={save.isPending}>
              {!save.isPending && <Save />} Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminReportsPage() {
  const [filters, setFilters] = useState({ status: 'open', page: 1 });
  const [selected, setSelected] = useState(null);
  const query = useApi(['admin', 'reports'], '/admin/reports', { params: { ...filters, limit: 20 }, paged: true, placeholderData: (prev) => prev });

  return (
    <>
      <PageHeader title="Reports" description="Content and accounts flagged by users." />
      <Card className="mb-4 flex items-center gap-2 p-3">
        <Filter className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <Select className="sm:w-48" value={filters.status} onChange={(e) => setFilters({ status: e.target.value, page: 1 })} options={[...STATUS_OPTIONS, { value: '', label: 'All' }]} aria-label="Filter by status" />
      </Card>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={Flag} title="No reports" description={filters.status === 'open' ? 'Nothing needs attention right now.' : undefined} />}>
        {({ items, meta }) => (
          <>
            <Card className="divide-y divide-border">
              {items.map((r) => (
                <button key={r._id} type="button" onClick={() => setSelected(r)} className="flex w-full cursor-pointer items-center gap-3 p-4 text-left hover:bg-elevated/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {titleCase(r.reason)} · {titleCase(r.targetType)}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">
                        {r.reporter?.name} · {relativeTime(r.createdAt)}
                        {r.details && ` · ${r.details}`}
                      </span>
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </button>
              ))}
            </Card>
            <Pagination meta={meta} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </QueryState>
      {selected && <ReportDialog report={selected} onOpenChange={() => setSelected(null)} />}
    </>
  );
}
