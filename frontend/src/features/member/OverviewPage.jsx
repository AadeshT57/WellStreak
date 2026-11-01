import { Activity, Apple, ArrowRight, Building2, CalendarCheck, CalendarDays, ClipboardList, Dumbbell, Flame, Plus, Scale, Sparkles, Target, Timer, UserRoundPen } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { EmptyState, ErrorState, LoadingCards, PageHeader, StatCard, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { useApi } from '@/lib/hooks';
import { formatDate, formatDateTime, formatNumber, titleCase } from '@/lib/utils';
import { ActivityTimeline, GoalProgressRow } from './components';
import { StreakCard } from './StreakCard';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function GettingStarted({ onboardingCompleted }) {
  const steps = [
    !onboardingCompleted && { to: '/app/onboarding', icon: UserRoundPen, title: 'Complete your profile', text: 'Height, goal and preferences personalise your dashboard.' },
    { to: '/app/workouts?new=1', icon: Dumbbell, title: 'Log your first workout', text: 'Track exercises, sets, reps and weights.' },
    { to: '/app/progress?new=1', icon: Scale, title: 'Record your weight', text: 'Start a baseline to see your progress over time.' },
    { to: '/app/nutrition?new=1', icon: Apple, title: 'Log a meal', text: 'Keep an eye on calories and macros.' },
    { to: '/app/fitness?newGoal=1', icon: Target, title: 'Set a goal', text: 'Give yourself something specific to work towards.' },
  ].filter(Boolean);
  return (
    <Card className="mb-6 border-primary/30 bg-gradient-to-br from-primary/10 via-transparent to-transparent">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" aria-hidden /> Let's get you started
        </CardTitle>
        <p className="text-sm text-muted-foreground">WellStreak works on its own — no gym or coach needed. Pick any step below.</p>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map(({ to, icon: Icon, title, text }) => (
          <Link key={to} to={to} className="group flex gap-3 rounded-md border border-border bg-card p-4 transition-colors hover:border-primary/50">
            <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div>
              <p className="flex items-center gap-1 text-sm font-semibold">
                {title} <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
              </p>
              <p className="text-xs text-muted-foreground">{text}</p>
            </div>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

export default function OverviewPage() {
  const { user, timezone } = useAuth();
  const query = useApi(['fitness', 'dashboard'], '/fitness/dashboard');

  const header = <PageHeader eyebrow={formatDate(new Date(), timezone, { weekday: 'long', day: 'numeric', month: 'long' })} title={`${greeting()}, ${user?.name?.split(' ')[0] || 'there'}`} />;

  if (query.isPending)
    return (
      <>
        {header}
        <LoadingCards count={4} className="lg:grid-cols-4" />
      </>
    );
  if (query.isError)
    return (
      <>
        {header}
        <ErrorState error={query.error} onRetry={query.refetch} />
      </>
    );

  const d = query.data;
  const { profile, weeklySummary: week, todayNutrition: today } = d;
  const toGo = profile.currentWeightKg != null && profile.targetWeightKg != null ? Math.abs(profile.currentWeightKg - profile.targetWeightKg) : null;

  return (
    <>
      {header}
      {(d.isNewUser || !profile.onboardingCompleted) && <GettingStarted onboardingCompleted={profile.onboardingCompleted} />}

      <StreakCard streak={d.streak} className="mb-6" />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          accent
          icon={Scale}
          label="Current weight"
          value={profile.currentWeightKg != null ? `${formatNumber(profile.currentWeightKg, 1)} kg` : '—'}
          hint={profile.currentWeightDate ? `Logged ${formatDate(profile.currentWeightDate, timezone)}` : 'No weigh-ins yet'}
        />
        <StatCard icon={Target} label="Target weight" value={profile.targetWeightKg != null ? `${formatNumber(profile.targetWeightKg, 1)} kg` : '—'} hint={toGo != null ? `${formatNumber(toGo, 1)} kg to go` : profile.fitnessGoal ? titleCase(profile.fitnessGoal) : 'Set in your profile'} />
        <StatCard icon={Dumbbell} label="Workouts (7 days)" value={week.workouts} hint={`${week.minutes} active minutes`} />
        <StatCard icon={Flame} iconClassName="text-accent" label="Calories today" value={formatNumber(today.calories)} hint={`${today.meals} meal${today.meals === 1 ? '' : 's'} logged`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle icon={Target}>Active goals</CardTitle>
              <Button asChild variant="ghost" size="sm">
                <Link to="/app/fitness">
                  Manage <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {d.goals.length ? (
                <div className="space-y-5">
                  {d.goals.map((g) => (
                    <GoalProgressRow key={g._id} goal={g} timeZone={timezone} />
                  ))}
                </div>
              ) : (
                <EmptyState icon={Target} title="No active goals" description="Goals keep you focused. Set a target and a date." action={<Button asChild size="sm"><Link to="/app/fitness?newGoal=1"><Plus /> Create a goal</Link></Button>} />
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle icon={CalendarDays}>This week</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2 text-center">
                {[
                  { icon: Dumbbell, value: week.workouts, label: 'Workouts' },
                  { icon: Timer, value: week.minutes, label: 'Minutes' },
                  { icon: Flame, value: formatNumber(week.caloriesBurned), label: 'kcal burned', tone: 'text-accent' },
                ].map(({ icon: Icon, value, label, tone = 'text-primary' }) => (
                  <div key={label} className="rounded-md bg-background p-3">
                    <Icon className={`mx-auto mb-1 size-4 ${tone}`} aria-hidden />
                    <p className="text-lg font-bold">{value}</p>
                    <p className="text-[11px] text-muted-foreground">{label}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle icon={Apple}>Today's nutrition</CardTitle>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/app/nutrition">
                    <Plus /> Log
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2 text-center">
                {[
                  { value: today.proteinG, label: 'Protein' },
                  { value: today.carbsG, label: 'Carbs' },
                  { value: today.fatsG, label: 'Fats' },
                ].map(({ value, label }) => (
                  <div key={label} className="rounded-md bg-background p-3">
                    <p className="text-lg font-bold">{formatNumber(value)}g</p>
                    <p className="text-[11px] text-muted-foreground">{label}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle icon={Activity}>Recent activity</CardTitle>
              <Button asChild variant="ghost" size="sm">
                <Link to="/app/fitness">
                  View all <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {d.recentActivity.length ? <ActivityTimeline items={d.recentActivity} timeZone={timezone} /> : <p className="text-sm text-muted-foreground">Your workouts, meals and weigh-ins will appear here.</p>}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle icon={CalendarCheck}>Upcoming appointments</CardTitle>
              <Button asChild variant="ghost" size="sm">
                <Link to="/app/appointments">
                  All <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {d.upcomingAppointments.length ? (
                <ul className="space-y-3">
                  {d.upcomingAppointments.map((b) => (
                    <li key={b._id} className="flex items-start gap-3">
                      <CalendarCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{b.professional?.name}</p>
                        <p className="text-xs text-muted-foreground">{formatDateTime(b.startAt, timezone)}</p>
                      </div>
                      <StatusBadge status={b.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-sm text-muted-foreground">
                  No upcoming sessions.{' '}
                  <Link to="/app/discover?tab=trainers" className="text-primary hover:underline">
                    Find a coach
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle icon={Building2}>Gym membership</CardTitle>
              <Button asChild variant="ghost" size="sm">
                <Link to="/app/memberships">
                  Details <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {d.memberships.length ? (
                <ul className="space-y-3">
                  {d.memberships.map((m) => (
                    <li key={m._id} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{m.gym?.name}</p>
                        <p className="text-xs text-muted-foreground">{m.endDate ? `Until ${formatDate(m.endDate, timezone)}` : m.planSnapshot?.name}</p>
                      </div>
                      <StatusBadge status={m.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-sm text-muted-foreground">
                  Not a gym member yet — and that's fine.{' '}
                  <Link to="/app/discover" className="text-primary hover:underline">
                    Explore gyms
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle icon={ClipboardList}>Assigned plans</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Badge tone={d.activePlans.workout ? 'primary' : 'neutral'}>{d.activePlans.workout} workout plan{d.activePlans.workout === 1 ? '' : 's'}</Badge>
              <Badge tone={d.activePlans.meal ? 'primary' : 'neutral'}>{d.activePlans.meal} meal plan{d.activePlans.meal === 1 ? '' : 's'}</Badge>
              <Link to="/app/fitness#plans" className="ml-auto inline-flex items-center gap-1 text-sm text-primary hover:underline">
                Open <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
