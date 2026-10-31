import { BadgeCheck, Building2, CalendarDays, Clock, Flag, IdCard, Server, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState, StatCard, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { ROLE_LABELS } from '@/lib/constants';
import { useApi } from '@/lib/hooks';
import { cn, formatNumber, titleCase } from '@/lib/utils';
import { chartTooltip, CHART_COLORS } from '../member/chartTheme';

function Breakdown({ data, labels }) {
  const entries = Object.entries(data || {});
  if (!entries.length) return <p className="text-sm text-muted-foreground">No data yet.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {entries.map(([k, v]) => (
        <li key={k} className="flex items-center justify-between">
          {labels ? <span>{labels[k] || k}</span> : <StatusBadge status={k} />}
          <span className="font-semibold">{formatNumber(v)}</span>
        </li>
      ))}
    </ul>
  );
}

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

function SystemHealthCard() {
  const query = useApi(['admin', 'health'], '/admin/health', { refetchInterval: 60_000 });
  const h = query.data;
  const rows = h
    ? [
        ['Database', h.database.status === 'connected' ? `Connected · ${h.database.latencyMs} ms` : 'Unreachable', h.database.status === 'connected'],
        ['Email delivery', h.integrations.email === 'console' ? 'Console (development)' : titleCase(h.integrations.email), h.integrations.email !== 'console'],
        ['Image uploads', h.integrations.uploads ? 'Cloudinary configured' : 'Not configured', h.integrations.uploads],
        ['Google sign-in', h.integrations.googleSignIn ? 'Enabled' : 'Not configured', h.integrations.googleSignIn],
        ['Scheduled jobs', h.integrations.cron ? 'Secured' : 'No cron secret', h.integrations.cron],
        ['Failed emails', formatNumber(h.emailQueue.failed), h.emailQueue.failed === 0],
      ]
    : [];
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Server className="size-4 text-primary" /> System health
        </CardTitle>
        {h && (
          <span className="flex items-center gap-1 text-xs text-subtle">
            <Clock className="size-3.5" aria-hidden /> Up {formatUptime(h.uptimeSeconds)}
          </span>
        )}
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <p className="text-sm text-muted-foreground">Checking…</p>
        ) : query.isError ? (
          <p className="text-sm text-danger">Health check failed.</p>
        ) : (
          <>
            <ul className="space-y-2 text-sm">
              {rows.map(([label, value, ok]) => (
                <li key={label} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span className={cn('size-2 rounded-full', ok ? 'bg-success' : 'bg-warning')} aria-hidden />
                    {label}
                  </span>
                  <span className="text-right text-muted-foreground">{value}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-subtle">
              {h.environment} · Node {h.node} · {h.memoryMb} MB{h.region ? ` · ${h.region}` : ''}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminOverviewPage() {
  const { adminCan } = useAuth();
  const query = useApi(['admin', 'dashboard'], '/admin/dashboard', { refetchInterval: 60_000 });
  return (
    <>
      <PageHeader eyebrow="Platform administration" title="Overview" description="Platform health and items that need review." />
      <QueryState query={query} loading={<LoadingCards count={4} />}>
        {(d) => {
          const totalUsers = Object.values(d.usersByStatus).reduce((a, b) => a + b, 0);
          return (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
                <StatCard label="Users" value={formatNumber(totalUsers)} icon={Users} accent />
                <StatCard label="Pending gyms" value={formatNumber(d.gymsByStatus.pending || 0)} icon={Building2} />
                <StatCard label="Pending verifications" value={formatNumber(d.pendingVerifications)} icon={BadgeCheck} />
                <StatCard label="Open reports" value={formatNumber(d.openReports)} icon={Flag} />
                <StatCard label="Active memberships" value={formatNumber(d.activeMemberships)} icon={IdCard} />
                <StatCard label="Bookings (30d)" value={formatNumber(d.bookingsLast30Days)} icon={CalendarDays} />
              </div>
              {(d.gymsByStatus.pending || d.pendingVerifications || d.openReports) > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {d.gymsByStatus.pending > 0 && adminCan('gyms.review') && (
                    <Button asChild size="sm" variant="secondary">
                      <Link to="/app/admin/gyms?status=pending">
                        <Building2 /> Review {d.gymsByStatus.pending} gyms
                      </Link>
                    </Button>
                  )}
                  {d.pendingVerifications > 0 && adminCan('professionals.review') && (
                    <Button asChild size="sm" variant="secondary">
                      <Link to="/app/admin/verifications">
                        <BadgeCheck /> Review {d.pendingVerifications} verifications
                      </Link>
                    </Button>
                  )}
                  {d.openReports > 0 && adminCan('reports.manage') && (
                    <Button asChild size="sm" variant="secondary">
                      <Link to="/app/admin/reports">
                        <Flag /> Handle {d.openReports} reports
                      </Link>
                    </Button>
                  )}
                </div>
              )}
              <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle icon={UserPlus}>Sign-ups, last 30 days</CardTitle>
                  </CardHeader>
                  <CardContent className="h-64">
                    {d.signups.length ? (
                      <ResponsiveContainer>
                        <BarChart data={d.signups}>
                          <CartesianGrid stroke="var(--color-border)" vertical={false} />
                          <XAxis dataKey="date" stroke="var(--color-subtle)" fontSize={11} tickFormatter={(v) => v.slice(5)} />
                          <YAxis stroke="var(--color-subtle)" fontSize={11} allowDecimals={false} width={30} />
                          <Tooltip {...chartTooltip} />
                          <Bar dataKey="count" name="Sign-ups" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="text-sm text-muted-foreground">No sign-ups in the last 30 days.</p>
                    )}
                  </CardContent>
                </Card>
                <div className="space-y-6">
                  <SystemHealthCard />
                  <Card>
                    <CardHeader>
                      <CardTitle icon={Users}>Users by role</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Breakdown data={d.usersByRole} labels={ROLE_LABELS} />
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle icon={Building2}>Gyms by status</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Breakdown data={d.gymsByStatus} />
                    </CardContent>
                  </Card>
                </div>
              </div>
            </>
          );
        }}
      </QueryState>
    </>
  );
}
