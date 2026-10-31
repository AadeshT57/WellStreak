import { BarChart3, Building2, CalendarCheck, CalendarDays, Handshake, IdCard, ScrollText, UserPlus, Users } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState, StatCard, StatusBadge } from '@/components/ui/states';
import { useApi } from '@/lib/hooks';
import { formatNumber } from '@/lib/utils';
import { CHART, CHART_COLORS, chartTooltip } from '../member/chartTheme';

const monthLabel = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const sum = (rows, key) => rows.reduce((total, r) => total + r[key], 0);

export default function AdminAnalyticsPage() {
  const query = useApi(['admin', 'analytics'], '/admin/analytics');
  return (
    <>
      <PageHeader eyebrow="Platform administration" title="Analytics" description="Growth and activity over the last 12 months. Aggregate counts only — no individual health data." />
      <QueryState query={query} loading={<LoadingCards count={4} />}>
        {(d) => {
          const months = d.months.map((m) => ({ ...m, label: monthLabel(m.month) }));
          const bookingTotal = Object.values(d.bookingStatus).reduce((a, b) => a + b, 0);
          return (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <StatCard label="New users" value={formatNumber(sum(months, 'users'))} hint="12 months" icon={Users} accent />
                <StatCard label="New gyms" value={formatNumber(sum(months, 'gyms'))} hint="12 months" icon={Building2} />
                <StatCard label="Memberships" value={formatNumber(sum(months, 'memberships'))} hint="12 months" icon={IdCard} />
                <StatCard label="Bookings" value={formatNumber(sum(months, 'bookings'))} hint="12 months" icon={CalendarDays} />
                <StatCard label="Coach connections" value={formatNumber(sum(months, 'connections'))} hint="12 months" icon={Handshake} />
              </div>

              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle icon={UserPlus}>User sign-ups</CardTitle>
                    <CardDescription>New accounts per month</CardDescription>
                  </CardHeader>
                  <CardContent className="h-64">
                    <ResponsiveContainer>
                      <AreaChart data={months}>
                        <defs>
                          <linearGradient id="usersFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={CHART.primary} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={CHART.primary} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke={CHART.grid} vertical={false} />
                        <XAxis dataKey="label" stroke={CHART.axis} fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke={CHART.axis} fontSize={11} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
                        <Tooltip {...chartTooltip} />
                        <Area type="monotone" dataKey="users" name="Sign-ups" stroke={CHART.primary} strokeWidth={2} fill="url(#usersFill)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle icon={BarChart3}>Platform activity</CardTitle>
                    <CardDescription>Memberships, bookings and coach connections</CardDescription>
                  </CardHeader>
                  <CardContent className="h-64">
                    <ResponsiveContainer>
                      <BarChart data={months}>
                        <CartesianGrid stroke={CHART.grid} vertical={false} />
                        <XAxis dataKey="label" stroke={CHART.axis} fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke={CHART.axis} fontSize={11} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
                        <Tooltip {...chartTooltip} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="memberships" name="Memberships" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} />
                        <Bar dataKey="bookings" name="Bookings" fill={CHART_COLORS[1]} radius={[3, 3, 0, 0]} />
                        <Bar dataKey="connections" name="Connections" fill={CHART_COLORS[2]} radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle icon={CalendarCheck}>Bookings by status</CardTitle>
                    <CardDescription>Last 12 months</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {bookingTotal ? (
                      <ul className="space-y-3">
                        {Object.entries(d.bookingStatus)
                          .sort((a, b) => b[1] - a[1])
                          .map(([status, count]) => (
                            <li key={status}>
                              <div className="mb-1 flex items-center justify-between text-sm">
                                <StatusBadge status={status} />
                                <span className="font-semibold">{formatNumber(count)}</span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                                <div className="h-full rounded-full bg-primary" style={{ width: `${(count / bookingTotal) * 100}%` }} />
                              </div>
                            </li>
                          ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">No bookings yet.</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle icon={ScrollText}>Top admin actions</CardTitle>
                    <CardDescription>Audit log, last 7 days</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {d.topActions.length ? (
                      <ul className="divide-y divide-border text-sm">
                        {d.topActions.map((a) => (
                          <li key={a.action} className="flex items-center justify-between py-2">
                            <code className="text-xs text-muted-foreground">{a.action}</code>
                            <span className="font-semibold">{formatNumber(a.count)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">No admin actions this week.</p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          );
        }}
      </QueryState>
    </>
  );
}
