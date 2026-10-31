import { BadgeCheck, Building2, CalendarDays, Flag, IdCard, Users } from 'lucide-react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState, StatCard, StatusBadge } from '@/components/ui/states';
import { ROLE_LABELS } from '@/lib/constants';
import { useApi } from '@/lib/hooks';
import { formatNumber } from '@/lib/utils';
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

export default function AdminOverviewPage() {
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
                  {d.gymsByStatus.pending > 0 && (
                    <Button asChild size="sm" variant="secondary">
                      <Link to="/app/admin/gyms?status=pending">Review {d.gymsByStatus.pending} gyms</Link>
                    </Button>
                  )}
                  {d.pendingVerifications > 0 && (
                    <Button asChild size="sm" variant="secondary">
                      <Link to="/app/admin/verifications">Review {d.pendingVerifications} verifications</Link>
                    </Button>
                  )}
                  {d.openReports > 0 && (
                    <Button asChild size="sm" variant="secondary">
                      <Link to="/app/admin/reports">Handle {d.openReports} reports</Link>
                    </Button>
                  )}
                </div>
              )}
              <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle>Sign-ups, last 30 days</CardTitle>
                  </CardHeader>
                  <CardContent className="h-64">
                    {d.signups.length ? (
                      <ResponsiveContainer>
                        <BarChart data={d.signups}>
                          <CartesianGrid stroke="#27272a" vertical={false} />
                          <XAxis dataKey="date" stroke="#71717a" fontSize={11} tickFormatter={(v) => v.slice(5)} />
                          <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} width={30} />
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
                  <Card>
                    <CardHeader>
                      <CardTitle>Users by role</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Breakdown data={d.usersByRole} labels={ROLE_LABELS} />
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle>Gyms by status</CardTitle>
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
