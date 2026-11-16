import { Bookmark, Check, Droplets, Dumbbell, Flame, Minus, Plus, Sparkles, Utensils } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Progress } from '@/components/ui/primitives';
import { api } from '@/lib/api';
import { DAYS } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { cn, formatNumber } from '@/lib/utils';
import { planMealToDraft, planSessionToDraft, stageMeal, stageWorkout } from './prefill';

const MILESTONES = [7, 14, 30, 60, 100, 365];

function weekdayLetter(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function WaterCounter({ className }) {
  const query = useApi(['fitness', 'water'], '/fitness/water');
  const save = useAction((glasses) => api.put('/fitness/water', { glasses }), { invalidate: [['fitness']], silent: true });
  const glasses = query.data?.glasses || 0;
  const target = query.data?.targetGlasses || 10;
  const set = (next) => save.mutate(Math.max(0, Math.min(40, next)));
  return (
    <Card className={className}>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle icon={Droplets}>Water</CardTitle>
        <p className="text-xs text-muted-foreground">{formatNumber((glasses * 250) / 1000, 1)} L of {formatNumber((target * 250) / 1000, 1)} L</p>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-3">
        <Button variant="secondary" size="icon" aria-label="Remove a glass" onClick={() => set(glasses - 1)} disabled={glasses <= 0 || save.isPending}>
          <Minus />
        </Button>
        <div className="text-center">
          <p className="text-3xl font-bold tabular-nums">{glasses}</p>
          <p className="text-xs text-muted-foreground">of {target} glasses</p>
        </div>
        <Button size="icon" aria-label="Add a glass" onClick={() => set(glasses + 1)} disabled={glasses >= 40 || save.isPending}>
          <Plus />
        </Button>
      </CardContent>
    </Card>
  );
}

const BARS = [
  { key: 'calories', targetKey: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'proteinG', targetKey: 'proteinG', label: 'Protein', unit: 'g' },
  { key: 'carbsG', targetKey: 'carbsG', label: 'Carbs', unit: 'g' },
  { key: 'fatsG', targetKey: 'fatsG', label: 'Fats', unit: 'g' },
];

export function MacroBars({ eaten = {}, targets }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {BARS.map((bar) => {
        const value = eaten[bar.key] || 0;
        const target = targets?.[bar.targetKey];
        const pct = target ? Math.min(100, (value / target) * 100) : 0;
        return (
          <div key={bar.key} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-medium">{bar.label}</span>
              <span className="text-muted-foreground">
                {formatNumber(value)}
                {target ? ` / ${formatNumber(target)}` : ''} {bar.unit}
              </span>
            </div>
            {target ? <Progress value={pct} /> : <div className="h-2 rounded-full bg-elevated" />}
          </div>
        );
      })}
    </div>
  );
}

export function WeekStrip({ days = [] }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5">
      {days.map((day) => (
        <li key={day.date} className={cn('rounded-md border px-1 py-2 text-center', day.today ? 'border-primary' : 'border-border')}>
          <p className="text-[10px] font-semibold uppercase text-subtle">{weekdayLetter(day.date)}</p>
          <div className="mt-1.5 flex flex-col items-center gap-1" aria-label={`${DAYS[day.weekday]}: ${[day.workout && 'workout', day.meal && 'meal', day.weighIn && 'weigh-in', day.water && 'water'].filter(Boolean).join(', ') || 'nothing logged'}`}>
            <span className={cn('size-2 rounded-full', day.workout ? 'bg-primary' : 'bg-elevated')} title="Workout" />
            <span className={cn('size-2 rounded-full', day.meal ? 'bg-accent' : 'bg-elevated')} title="Meal" />
            <span className={cn('size-2 rounded-full', day.weighIn ? 'bg-role-trainer' : 'bg-elevated')} title="Weigh-in" />
            <span className={cn('size-2 rounded-full', day.water ? 'bg-role-nutritionist' : 'bg-elevated')} title="Water" />
          </div>
        </li>
      ))}
    </ol>
  );
}

export function NudgeList({ nudges = [] }) {
  if (!nudges.length) return null;
  return (
    <ul className="space-y-2">
      {nudges.map((nudge) => (
        <li key={nudge.id}>
          <Link to={nudge.link || '/app'} className="block rounded-md border border-primary/30 bg-primary-soft/40 px-3 py-2 hover:border-primary/60">
            <p className="text-sm font-medium">{nudge.title}</p>
            <p className="text-xs text-muted-foreground">{nudge.body}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function MilestoneBanner({ streak }) {
  const hit = streak && MILESTONES.includes(streak.current) && streak.loggedToday;
  const storageKey = hit ? `fs_milestone_${streak.current}` : '';
  const [open, setOpen] = useState(() => hit && !sessionStorage.getItem(storageKey));
  if (!open) return null;
  const dismiss = () => {
    sessionStorage.setItem(storageKey, '1');
    setOpen(false);
  };
  return (
    <Card className="mb-6 border-accent/40 bg-gradient-to-br from-accent/15 via-transparent to-transparent">
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Sparkles className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-lg font-bold">{streak.current}-day streak</p>
            <p className="text-sm text-muted-foreground">You kept the chain going. That is the whole point of today.</p>
          </div>
        </div>
        <Button variant="secondary" onClick={dismiss}>
          Keep going
        </Button>
      </CardContent>
    </Card>
  );
}

export function TodaySession({ session, meals = [] }) {
  const navigate = useNavigate();
  if (!session && !meals.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle icon={Flame}>Today</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Set an active goal and this card will show today’s session and meals.{' '}
            <Link to="/app/fitness?newGoal=1" className="text-primary hover:underline">
              Create a goal
            </Link>
          </p>
        </CardContent>
      </Card>
    );
  }
  const logSession = () => {
    stageWorkout(planSessionToDraft(session));
    navigate('/app/workouts');
  };
  const logMeal = (meal) => {
    stageMeal(planMealToDraft(meal));
    navigate('/app/nutrition');
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle icon={Flame}>Today</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {session ? (
          <div className={cn('rounded-md border p-3', session.logged ? 'border-primary/40 bg-primary/5' : 'border-border')}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">
                  {DAYS[session.day]} · {session.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {session.minutes} min{session.goalTitle ? ` · ${session.goalTitle}` : ''}
                  {session.logged ? ' · logged' : ''}
                </p>
              </div>
              <Button size="sm" variant={session.logged ? 'secondary' : 'default'} onClick={logSession}>
                <Dumbbell /> {session.logged ? 'Log again' : 'Log this'}
              </Button>
            </div>
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
              {(session.exercises || []).slice(0, 4).map((exercise) => (
                <li key={exercise.name}>
                  {exercise.name} · {exercise.sets} × {exercise.reps}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No training session on today’s plan.{' '}
            <Link to="/app/fitness" className="text-primary hover:underline">
              Open your plan
            </Link>
          </p>
        )}
        {meals.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {meals.map((meal) => (
              <Button key={meal.category} size="sm" variant="secondary" onClick={() => logMeal(meal)}>
                <Utensils /> Log {meal.category.replace(/_/g, ' ')}
              </Button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function useSaved() {
  const query = useApi(['fitness', 'bookmarks'], '/fitness/bookmarks');
  const toggle = useAction((body) => api.post('/fitness/bookmarks', body), {
    invalidate: [['fitness', 'bookmarks']],
    success: (data) => (data?.saved ? 'Saved' : 'Removed'),
  });
  const isSaved = (kind, target) => (query.data || []).some((row) => row.kind === kind && String(row.target) === String(target));
  return { items: query.data || [], isSaved, toggle, pending: query.isPending };
}

export function SaveToggle({ kind, target, className }) {
  const { isSaved, toggle } = useSaved();
  const saved = isSaved(kind, target);
  return (
    <Button
      type="button"
      size="sm"
      variant={saved ? 'secondary' : 'outline'}
      className={className}
      aria-pressed={saved}
      loading={toggle.isPending && toggle.variables?.target === target}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle.mutate({ kind, target });
      }}
    >
      {saved ? <Check /> : <Bookmark />} {saved ? 'Saved' : 'Save'}
    </Button>
  );
}
