import { Flame } from 'lucide-react';
import { Card } from '@/components/ui/primitives';
import { useApi } from '@/lib/hooks';
import { cn } from '@/lib/utils';

function weekdayLetter(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

function message(streak) {
  if (streak.current === 0) {
    return streak.longest > 0
      ? `Your longest streak is ${streak.longest} day${streak.longest === 1 ? '' : 's'}. Log a workout, meal, glass of water or weigh-in to start again.`
      : 'Log a workout, a meal, a glass of water or a weigh-in to start your streak.';
  }
  if (streak.atRisk) return 'Log a workout, a meal, water or a weigh-in today to keep this streak.';
  if (streak.daysToMilestone) return `${streak.daysToMilestone} day${streak.daysToMilestone === 1 ? '' : 's'} to a ${streak.nextMilestone}-day streak.`;
  return 'Today counts.';
}

/** `streak` from the dashboard skips a second request. Without it, the card loads `/fitness/streak`. */
export function StreakCard({ streak, className }) {
  const query = useApi(['fitness', 'streak'], '/fitness/streak', { enabled: streak == null });
  const data = streak ?? query.data;

  if (streak == null && query.isPending) {
    return <div className={cn('h-28 animate-pulse rounded-lg bg-elevated', className)} aria-hidden />;
  }
  if (!data) return null;

  const weekLabel = data.week.map((day) => `${weekdayLetter(day.date)} ${day.active ? 'logged' : 'missed'}`).join(', ');

  return (
    <Card className={cn('border-accent/30 bg-gradient-to-br from-accent/10 via-transparent to-transparent', className)}>
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Flame className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Current streak</p>
            <p className="text-3xl font-bold tracking-tight">
              {data.current} <span className="text-base font-semibold text-muted-foreground">day{data.current === 1 ? '' : 's'}</span>
            </p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">{message(data)}</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-6 sm:flex-col sm:items-end">
          <p className="text-xs text-muted-foreground">
            Longest <span className="font-semibold text-foreground">{data.longest}</span>
          </p>
          <ol className="flex gap-2" aria-label={`Last 7 days: ${weekLabel}`}>
            {data.week.map((day) => (
              <li key={day.date} className="flex flex-col items-center gap-1">
                <span
                  className={cn('size-3 rounded-full', day.active ? 'bg-accent' : 'bg-elevated', day.date === data.today && 'outline outline-2 outline-offset-2 outline-accent')}
                  aria-hidden
                />
                <span className="text-[10px] uppercase text-subtle">{weekdayLetter(day.date)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Card>
  );
}
