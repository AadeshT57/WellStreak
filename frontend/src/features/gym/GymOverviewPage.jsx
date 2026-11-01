import { Activity, AlertTriangle, ArrowRight, BarChart3, CalendarClock, ClipboardList, Inbox, QrCode, UserCheck, Users, UserCog } from 'lucide-react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState, StatCard, StatusBadge } from '@/components/ui/states';
import { useApi } from '@/lib/hooks';
import { relativeTime, titleCase } from '@/lib/utils';
import { chartTooltip } from '../member/chartTheme';
import { GymSelector, NoGym, useSelectedGym } from './useSelectedGym';

export function VerificationBanner({ gym }) {
  if (gym.status === 'approved') return null;
  const v = gym.verification || {};
  const tone = gym.status === 'pending' && !v.infoRequest ? 'border-info/30 bg-info/5' : 'border-warning/30 bg-warning/5';
  return (
    <Card className={`mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${tone}`}>
      <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-medium">
          {gym.status === 'pending' && (v.infoRequest ? 'The WellStreak team needs more information' : 'Your gym is awaiting verification')}
          {gym.status === 'rejected' && 'Your gym registration was not approved'}
          {gym.status === 'suspended' && 'Your gym is suspended'}
        </p>
        <p className="text-muted-foreground">{v.infoRequest || v.reviewNote || 'It will appear in discovery and can accept members once approved.'}</p>
      </div>
      <Button asChild size="sm" variant="secondary">
        <Link to="/app/gym/profile">
          View details <ArrowRight />
        </Link>
      </Button>
    </Card>
  );
}

export default function GymOverviewPage() {
  const { gyms, gymId, setGymId } = useSelectedGym();
  const query = useApi(['gym-dashboard', gymId], gymId ? `/gyms/${gymId}/dashboard` : null);
  if (!gymId) return <NoGym />;

  return (
    <QueryState query={query} loading={<LoadingCards count={6} />}>
      {(d) => (
        <>
          <PageHeader eyebrow="Gym overview" title={d.gym.name} actions={<><StatusBadge status={d.gym.status} /><GymSelector gyms={gyms} gymId={gymId} setGymId={setGymId} /></>} />
          <VerificationBanner gym={d.gym} />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard accent icon={Users} label="Total members" value={d.totals.totalMembers} />
            <StatCard icon={UserCheck} label="Active" value={d.totals.activeMemberships} />
            <StatCard icon={Inbox} label="Pending requests" value={d.totals.pendingRequests} />
            <StatCard icon={CalendarClock} label="Expiring (14d)" value={d.totals.expiringSoon} />
            <StatCard icon={UserCog} label="Trainers" value={d.totals.trainers} />
            <StatCard icon={QrCode} label="Check-ins (24h)" value={d.totals.checkInsLast24h} />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle icon={BarChart3}>Attendance · last 30 days</CardTitle>
                <Button asChild size="sm" variant="ghost">
                  <Link to="/app/gym/attendance">
                    <QrCode /> Check-in
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="h-64">
                {d.attendance.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.attendance.map((a) => ({ ...a, label: a.date.slice(5) }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                      <XAxis dataKey="label" stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} minTickGap={12} />
                      <YAxis stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
                      <Tooltip {...chartTooltip} formatter={(v) => [v, 'Check-ins']} />
                      <Bar dataKey="count" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="flex h-full items-center justify-center text-sm text-muted-foreground">No check-ins yet. Scan member passes from the Attendance page.</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle icon={ClipboardList}>Active by plan</CardTitle>
                <Button asChild size="sm" variant="ghost">
                  <Link to="/app/gym/plans">
                    Plans <ArrowRight />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {d.planOverview.length ? (
                  <ul className="space-y-2 text-sm">
                    {d.planOverview.map((p) => (
                      <li key={p.plan || 'none'} className="flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <ClipboardList className="size-4 text-primary" aria-hidden />
                          {p.plan || 'Unassigned'}
                        </span>
                        <span className="font-semibold">{p.members}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No active memberships yet.</p>
                )}
              </CardContent>
            </Card>
            <Card className="lg:col-span-3">
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle icon={Activity}>Recent membership activity</CardTitle>
                <Button asChild size="sm" variant="ghost">
                  <Link to="/app/gym/members">
                    Members <ArrowRight />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {d.recentActivity.length ? (
                  <ul className="divide-y divide-border text-sm">
                    {d.recentActivity.map((a, i) => (
                      <li key={`${a._id}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <span>
                          <span className="font-medium">{a.memberName || 'Member'}</span> <span className="text-muted-foreground">· {titleCase(a.action)}</span>
                          {a.note && <span className="text-subtle"> — {a.note}</span>}
                        </span>
                        <span className="text-xs text-subtle">{relativeTime(a.at)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Membership requests and changes will appear here.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </QueryState>
  );
}
