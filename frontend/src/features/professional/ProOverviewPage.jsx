import { Activity, ArrowRight, CalendarCheck, CalendarClock, CalendarDays, Check, CheckCircle2, Clock, Inbox, ShieldAlert, UserPlus, Users, XCircle } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState, StatCard, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { scopeLabel } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { formatDate, formatNumber, formatTime, relativeTime, titleCase } from '@/lib/utils';
import { apiBase, appBase, proKey, typeLabel } from './shared';

function VerificationNotice({ status, type }) {
  if (status === 'approved') return null;
  const copy = {
    unverified: 'Complete your profile and submit it for verification to appear in discovery.',
    pending: 'Your profile is under review. You can still work with existing clients.',
    more_info_requested: 'The WellStreak team requested more information about your profile.',
    rejected: 'Your verification was not approved. Update your profile and resubmit.',
    suspended: 'Your professional profile is suspended. Contact support for help.',
  };
  return (
    <Card className="mb-6 flex flex-col gap-3 border-warning/30 bg-warning/5 p-4 sm:flex-row sm:items-center">
      <ShieldAlert className="size-5 shrink-0 text-warning" aria-hidden />
      <p className="flex-1 text-sm">{copy[status] || copy.unverified}</p>
      {status !== 'suspended' && status !== 'pending' && (
        <Button asChild size="sm" variant="secondary">
          <Link to={`${appBase(type)}/profile`}>
            Open profile <ArrowRight />
          </Link>
        </Button>
      )}
    </Card>
  );
}

function PendingRequests({ items, type }) {
  const respond = useAction(({ id, action }) => api.patch(`/connections/${id}`, { action }), { invalidate: [proKey(type)] });
  const busy = (id, action) => respond.isPending && respond.variables?.id === id && respond.variables.action === action;
  if (!items.length) return <p className="text-sm text-muted-foreground">No pending requests.</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((c) => (
        <li key={c._id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{c.member?.name}</p>
            <p className="text-xs text-muted-foreground">
              {relativeTime(c.createdAt)}
              {c.requestedPermissions?.length > 0 && ` · offers access to ${c.requestedPermissions.map(scopeLabel).join(', ').toLowerCase()}`}
            </p>
            {c.message && <p className="mt-1 text-sm text-muted-foreground">“{c.message}”</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => respond.mutate({ id: c._id, action: 'accept' })} loading={busy(c._id, 'accept')}>
              {!busy(c._id, 'accept') && <Check />} Accept
            </Button>
            <Button size="sm" variant="ghost" onClick={() => respond.mutate({ id: c._id, action: 'reject' })} loading={busy(c._id, 'reject')}>
              {!busy(c._id, 'reject') && <XCircle />} Decline
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function SessionList({ items, timezone, empty, showDate }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((b) => (
        <li key={b._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <div className="min-w-0">
            <p className="truncate font-medium">{b.member?.name}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="size-3.5 shrink-0" aria-hidden />
              {showDate && `${formatDate(b.startAt, timezone, { weekday: 'short', day: 'numeric', month: 'short' })} · `}
              {formatTime(b.startAt, timezone)} – {formatTime(b.endAt, timezone)} · {titleCase(b.mode)}
            </p>
          </div>
          <StatusBadge status={b.status} />
        </li>
      ))}
    </ul>
  );
}

export default function ProOverviewPage({ type }) {
  const { user, timezone } = useAuth();
  const query = useApi(proKey(type, 'dashboard'), `${apiBase(type)}/dashboard`, { refetchInterval: 60_000 });

  return (
    <>
      <PageHeader eyebrow={`${typeLabel(type)} dashboard`} title={`Hello, ${user?.name?.split(' ')[0] || 'coach'}`} description="Your clients, requests and sessions at a glance." />
      <QueryState query={query} loading={<LoadingCards count={4} />}>
        {(d) => (
          <>
            <VerificationNotice status={d.verificationStatus} type={type} />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Active clients" value={formatNumber(d.totals.clients)} icon={Users} accent />
              <StatCard label="Pending requests" value={formatNumber(d.totals.pendingRequests)} icon={Inbox} />
              <StatCard label="Upcoming sessions" value={formatNumber(d.totals.upcomingSessions)} icon={CalendarClock} hint={`${d.totals.todaySessions} today`} />
              <StatCard label="Completed sessions" value={formatNumber(d.totals.completedSessions)} icon={CheckCircle2} />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle icon={UserPlus}>Client requests</CardTitle>
                </CardHeader>
                <CardContent>
                  <PendingRequests items={d.pendingRequests} type={type} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle icon={CalendarDays}>Today&apos;s schedule</CardTitle>
                  <Button asChild size="sm" variant="ghost">
                    <Link to="/app/appointments">
                      <CalendarCheck /> All appointments
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  <SessionList items={d.today} timezone={timezone} empty="No confirmed sessions today." />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle icon={CalendarClock}>Upcoming</CardTitle>
                </CardHeader>
                <CardContent>
                  <SessionList items={d.upcoming} timezone={timezone} empty="No upcoming sessions. Set your availability so clients can book." showDate />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle icon={Activity}>Recent client activity</CardTitle>
                </CardHeader>
                <CardContent>
                  {d.recentActivity.length ? (
                    <ul className="divide-y divide-border">
                      {d.recentActivity.map((a) => (
                        <li key={a._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <Link to={`${appBase(type)}/clients/${a.user?._id}`} className="min-w-0 hover:text-primary">
                            <p className="truncate font-medium">{a.user?.name}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {type === 'trainer' ? `${a.title || titleCase(a.category)}${a.durationMinutes ? ` · ${a.durationMinutes} min` : ''}` : `${titleCase(a.mealCategory)}${a.totals?.calories ? ` · ${formatNumber(a.totals.calories)} kcal` : ''}`}
                            </p>
                          </Link>
                          <span className="shrink-0 text-xs text-subtle">{formatDate(a.date, timezone)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">Activity from clients who shared their {type === 'trainer' ? 'workout' : 'nutrition'} logs with you appears here.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </QueryState>
    </>
  );
}
