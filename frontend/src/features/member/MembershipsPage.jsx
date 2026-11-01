import { Ban, Building2, Calendar, CalendarCheck, CreditCard, History, MapPin, QrCode, RefreshCw, Search, Timer, Wallet, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Avatar, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives';
import { EmptyState, ErrorState, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';

function useCountdown(target) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ms = Math.max(0, new Date(target).getTime() - now);
  return { ms, label: `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}` };
}

function PassBody({ pass, onRefresh, refreshing }) {
  const { timezone } = useAuth();
  const { ms, label } = useCountdown(pass.expiresAt);
  return (
    <div className="flex flex-col items-center text-center">
      <p className="text-sm text-muted-foreground">{pass.membership.gym?.name}</p>
      <div className="relative mt-4 rounded-xl bg-white p-3">
        <img src={pass.qrDataUrl} alt="Membership QR pass" className={`size-64 ${ms === 0 ? 'opacity-20' : ''}`} />
        {ms === 0 && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Button onClick={onRefresh} loading={refreshing}>
              {!refreshing && <RefreshCw />} Refresh pass
            </Button>
          </div>
        )}
      </div>
      <p className="mt-4 text-sm">
        {pass.membership.planSnapshot?.name} · valid until {formatDate(pass.membership.endDate, timezone)}
      </p>
      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
        <Timer className="size-3.5" aria-hidden />
        {ms > 0 ? `Code refreshes automatically · expires in ${label}` : 'This code has expired'}
      </p>
      {ms > 0 && (
        <details className="mt-3 w-full text-left text-xs text-muted-foreground">
          <summary className="cursor-pointer text-center">Scanner not working? Show code</summary>
          <code className="mt-2 block break-all rounded-md bg-background p-2 select-all">{pass.token}</code>
        </details>
      )}
      <p className="mt-4 max-w-xs text-xs text-subtle">Show this at reception. The code is time-limited and contains no personal information — screenshots stop working after it expires.</p>
    </div>
  );
}

function PassDialog({ membershipId, onOpenChange }) {
  const query = useApi(['membership-pass', membershipId], membershipId ? `/memberships/${membershipId}/pass` : null, {
    enabled: Boolean(membershipId),
    refetchInterval: 8 * 60_000,
    refetchIntervalInBackground: false,
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <Dialog open={Boolean(membershipId)} onOpenChange={(o) => !o && onOpenChange()}>
      <DialogContent title="Digital membership pass">
        {query.isPending ? (
          <div className="flex flex-col items-center gap-3">
            <Skeleton className="size-72" />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={query.refetch} />
        ) : (
          <PassBody pass={query.data} onRefresh={() => query.refetch()} refreshing={query.isFetching} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AttendanceHistory() {
  const { timezone } = useAuth();
  const [page, setPage] = useState(1);
  const query = useApi(['attendance', 'mine'], '/attendance/history', { params: { page, limit: 10 }, paged: true, placeholderData: (p) => p });
  return (
    <Card>
      <CardHeader>
        <CardTitle icon={History}>Check-in history</CardTitle>
      </CardHeader>
      <CardContent>
        <QueryState query={query} empty={<p className="text-sm text-muted-foreground">Your gym check-ins will appear here.</p>}>
          {({ items, meta }) => (
            <>
              <ul className="divide-y divide-border">
                {items.map((a) => (
                  <li key={a._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="flex items-center gap-2">
                      <CalendarCheck className="size-4 text-primary" aria-hidden />
                      {a.gym?.name}
                    </span>
                    <span className="text-muted-foreground">{formatDateTime(a.checkedInAt, timezone)}</span>
                  </li>
                ))}
              </ul>
              <Pagination meta={meta} onPage={setPage} />
            </>
          )}
        </QueryState>
      </CardContent>
    </Card>
  );
}

export default function MembershipsPage() {
  const { timezone } = useAuth();
  const [passFor, setPassFor] = useState(null);
  const query = useApi(['memberships', 'mine'], '/memberships/me');
  const cancel = useAction(({ id, note }) => api.patch(`/memberships/${id}/status`, { action: 'cancel', ...(note ? { note } : {}) }), { invalidate: [['memberships'], ['fitness']] });

  return (
    <>
      <PageHeader
        title="Gym memberships"
        description="Your memberships, digital passes and check-in history."
        actions={
          <Button asChild variant="secondary">
            <Link to="/app/discover">
              <Search /> Find a gym
            </Link>
          </Button>
        }
      />
      <div className="space-y-6">
        <QueryState query={query} empty={<EmptyState icon={Building2} title="No gym memberships" description="You can use WellSphere without a gym. When you're ready, browse verified gyms and request a membership." action={<Button asChild><Link to="/app/discover"><Search /> Explore gyms</Link></Button>} />}>
          {(items) => (
            <div className="grid gap-4 md:grid-cols-2">
              {items.map((m) => (
                <Card key={m._id} className="p-5">
                  <div className="flex items-start gap-3">
                    <Avatar src={m.gym?.logo?.url} name={m.gym?.name} className="size-12 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link to={`/app/discover/gyms/${m.gym?._id}`} className="font-semibold hover:text-primary">
                          {m.gym?.name}
                        </Link>
                        <StatusBadge status={m.status} />
                      </div>
                      {m.gym?.address?.city && (
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="size-3.5" aria-hidden />
                          {m.gym.address.line1}, {m.gym.address.city}
                        </p>
                      )}
                    </div>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                        <CreditCard className="size-3.5" aria-hidden />
                        Plan
                      </dt>
                      <dd>{m.planSnapshot?.name || 'To be assigned by the gym'}</dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="size-3.5" aria-hidden />
                        {m.status === 'pending' ? 'Requested' : 'Valid'}
                      </dt>
                      <dd>{m.status === 'pending' ? formatDate(m.createdAt, timezone) : m.endDate ? `${formatDate(m.startDate, timezone)} – ${formatDate(m.endDate, timezone)}` : '—'}</dd>
                    </div>
                    {m.planSnapshot?.price != null && (
                      <div>
                        <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Wallet className="size-3.5" aria-hidden />
                          Payments recorded
                        </dt>
                        <dd>
                          {formatCurrency(m.paymentSummary.paid, m.planSnapshot.currency)} of {formatCurrency(m.planSnapshot.price, m.planSnapshot.currency)}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {m.status === 'pending' && <p className="mt-3 rounded-md bg-warning/10 px-3 py-2 text-xs text-warning">Waiting for the gym to review your request. Payments are arranged directly with the gym.</p>}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {m.status === 'active' && (
                      <Button onClick={() => setPassFor(m._id)}>
                        <QrCode /> Show pass
                      </Button>
                    )}
                    {['pending', 'active'].includes(m.status) && (
                      <ConfirmButton
                        variant="ghost"
                        title={m.status === 'pending' ? 'Withdraw request?' : 'Cancel membership?'}
                        description={m.status === 'active' ? 'Your pass will stop working immediately. Refunds, if any, are handled by the gym.' : undefined}
                        confirmLabel={m.status === 'pending' ? 'Withdraw' : 'Cancel membership'}
                        confirmIcon={Ban}
                        destructive
                        withReason
                        onConfirm={(note) => cancel.mutateAsync({ id: m._id, note })}
                      >
                        <X /> {m.status === 'pending' ? 'Withdraw request' : 'Cancel'}
                      </ConfirmButton>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </QueryState>
        <AttendanceHistory />
      </div>
      <PassDialog membershipId={passFor} onOpenChange={() => setPassFor(null)} />
    </>
  );
}
