import { AlertTriangle, Ban, CheckCircle2, ChevronLeft, ChevronRight, Circle, Clock, Inbox, Info, RotateCw, XCircle } from 'lucide-react';
import { useLocation } from 'react-router';
import { NAVIGATION } from '@/components/layout/navigation';
import { apiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Card, Skeleton } from './primitives';
import { STATUS_TONE } from '@/lib/constants';
import { Badge } from './primitives';
import { titleCase } from '@/lib/utils';

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-12 text-center', className)}>
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
        <Icon className="size-5" />
      </div>
      <h3 className="font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }) {
  const { message } = apiError(error);
  return (
    <div role="alert" className={cn('flex flex-col items-center justify-center rounded-lg border border-danger/30 bg-danger/5 px-6 py-10 text-center', className)}>
      <AlertTriangle className="mb-3 size-6 text-danger" />
      <p className="font-medium">We couldn't load this</p>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          <RotateCw /> Try again
        </Button>
      )}
    </div>
  );
}

export function LoadingCards({ count = 3, className }) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-3', className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="p-5">
          <Skeleton className="mb-3 h-4 w-1/3" />
          <Skeleton className="mb-2 h-7 w-1/2" />
          <Skeleton className="h-3 w-2/3" />
        </Card>
      ))}
    </div>
  );
}

export function LoadingList({ rows = 5 }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

/**
 * Renders loading / error / empty / content for a TanStack Query result.
 * `isEmpty(data)` decides when to show the empty state.
 */
export function QueryState({ query, loading = <LoadingList />, empty, isEmpty, children }) {
  if (query.isPending) return loading;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const data = query.data;
  const emptyCheck = isEmpty ? isEmpty(data) : Array.isArray(data) ? data.length === 0 : Array.isArray(data?.items) && data.items.length === 0;
  if (emptyCheck && empty) return empty;
  return children(data);
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.totalPages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
      <span>
        Page {meta.page} of {meta.totalPages} · {meta.total} total
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page">
          <ChevronLeft /> Prev
        </Button>
        <Button variant="secondary" size="sm" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)} aria-label="Next page">
          Next <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

const STATUS_ICON = { success: CheckCircle2, warning: Clock, danger: XCircle, info: Info, neutral: Circle };
const NEUTRAL_STOPPED = new Set(['cancelled', 'revoked', 'deactivated', 'expired']);

export function StatusBadge({ status, className }) {
  const tone = STATUS_TONE[status] || 'neutral';
  const Icon = NEUTRAL_STOPPED.has(status) ? Ban : STATUS_ICON[tone];
  return (
    <Badge tone={tone} className={className}>
      <Icon className="size-3" aria-hidden />
      {titleCase(status)}
    </Badge>
  );
}

const NAV_ITEMS = Object.values(NAVIGATION).flat();

/** The sidebar icon for the current route; detail pages inherit their section's icon. */
function useRouteIcon() {
  const { pathname } = useLocation();
  let best;
  for (const item of NAV_ITEMS) {
    const matches = item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);
    if (matches && (!best || item.to.length > best.to.length)) best = item;
  }
  return best?.icon;
}

/** `icon` overrides the route's sidebar icon; pass `icon={null}` to hide it. */
export function PageHeader({ title, description, actions, eyebrow, icon }) {
  const routeIcon = useRouteIcon();
  const Icon = icon === undefined ? routeIcon : icon;
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-start gap-3.5">
        {Icon && (
          <span aria-hidden className="mt-0.5 hidden size-11 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary ring-1 ring-primary/15 sm:flex">
            <Icon className="size-5" />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>}
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, accent = false, iconClassName }) {
  return (
    <Card className={cn('p-4 sm:p-5', accent && 'border-primary/30 bg-gradient-to-br from-primary/10 to-transparent')}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        {Icon && <Icon className={cn('size-4', accent ? 'text-primary' : 'text-subtle', iconClassName)} />}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}
