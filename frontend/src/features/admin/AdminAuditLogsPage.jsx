import { Clock, Filter, Globe, ScrollText, Target } from 'lucide-react';
import { useState } from 'react';
import { Card, Select } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { useApi } from '@/lib/hooks';
import { formatDateTime } from '@/lib/utils';

const ACTION_PREFIXES = [
  { value: '', label: 'All actions' },
  { value: 'auth.', label: 'Authentication' },
  { value: 'user.', label: 'User accounts' },
  { value: 'gym.', label: 'Gym verification' },
  { value: 'verification.', label: 'Professional verification' },
  { value: 'trainer.', label: 'Trainer status' },
  { value: 'nutritionist.', label: 'Nutritionist status' },
  { value: 'report.', label: 'Reports' },
  { value: 'settings.', label: 'Settings' },
];

function Metadata({ value }) {
  if (!value || !Object.keys(value).length) return null;
  const entries = Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!entries.length) return null;
  return (
    <p className="mt-1 break-words text-xs text-subtle">
      {entries.map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' · ')}
    </p>
  );
}

export default function AdminAuditLogsPage() {
  const { timezone } = useAuth();
  const [filters, setFilters] = useState({ action: '', page: 1 });
  const query = useApi(['admin', 'audit-logs'], '/admin/audit-logs', { params: { ...filters, limit: 30 }, paged: true, placeholderData: (prev) => prev });

  return (
    <>
      <PageHeader title="Audit logs" description="An append-only record of sensitive administrative and security actions." />
      <Card className="mb-4 flex items-center gap-2 p-3">
        <Filter className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <Select className="sm:w-64" value={filters.action} onChange={(e) => setFilters({ action: e.target.value, page: 1 })} options={ACTION_PREFIXES} aria-label="Filter by action" />
      </Card>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={ScrollText} title="No audit entries" />}>
        {({ items, meta }) => (
          <>
            <Card className="divide-y divide-border">
              {items.map((log) => (
                <div key={log._id} className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p>
                      <code className="rounded bg-background px-1.5 py-0.5 text-xs text-primary">{log.action}</code>
                      <span className="ml-2 text-muted-foreground">by {log.actor?.name || 'system'}</span>
                    </p>
                    {log.targetType && (
                      <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        <Target className="size-3.5" aria-hidden /> Target: {log.targetType}
                        {log.targetId && <span className="text-subtle"> · {log.targetId}</span>}
                      </p>
                    )}
                    <Metadata value={log.metadata} />
                  </div>
                  <div className="shrink-0 text-xs text-muted-foreground sm:text-right">
                    <p className="flex items-center gap-1 sm:justify-end">
                      <Clock className="size-3.5" aria-hidden /> {formatDateTime(log.createdAt, timezone)}
                    </p>
                    {log.ip && (
                      <p className="flex items-center gap-1 text-subtle sm:justify-end">
                        <Globe className="size-3.5" aria-hidden /> {log.ip}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </Card>
            <Pagination meta={meta} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </QueryState>
    </>
  );
}
