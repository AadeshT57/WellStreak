import { Apple, Building2, Calendar, CalendarCheck, Coffee, Cookie, Dumbbell, Ruler, Sandwich, Scale, Target, Utensils, UtensilsCrossed, Zap } from 'lucide-react';
import { Progress } from '@/components/ui/primitives';
import { formatDate, relativeTime, titleCase } from '@/lib/utils';

const KIND_ICON = {
  workout: Dumbbell,
  weight: Scale,
  measurement: Ruler,
  meal: Apple,
  goal: Target,
  membership: Building2,
  trainer_session: CalendarCheck,
  nutrition_consultation: Utensils,
};

const MEAL_ICON = {
  breakfast: Coffee,
  morning_snack: Cookie,
  lunch: Sandwich,
  evening_snack: Cookie,
  dinner: UtensilsCrossed,
  pre_workout: Zap,
  post_workout: Dumbbell,
};

export const mealIcon = (category) => MEAL_ICON[category] || Utensils;

export function MealIcon({ category, className = 'size-4' }) {
  const Icon = MEAL_ICON[category] || Utensils;
  return <Icon className={className} aria-hidden />;
}

export function ActivityTimeline({ items = [], timeZone }) {
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-border">
      {items.map((item) => {
        const Icon = KIND_ICON[item.kind] || Target;
        return (
          <li key={item.id} className="relative flex gap-3">
            <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary">
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-sm font-medium first-letter:uppercase">{item.title}</p>
              {item.detail && <p className="truncate text-xs text-muted-foreground first-letter:uppercase">{titleCase(item.detail)}</p>}
              <p className="mt-0.5 text-xs text-subtle" title={formatDate(item.at, timeZone, { dateStyle: 'medium', timeStyle: 'short' })}>
                {relativeTime(item.at)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Percentage of the way from start to target (works for both increasing and decreasing goals). */
export function goalProgress(goal) {
  const { startValue, currentValue, targetValue } = goal;
  if (goal.status === 'completed') return 100;
  if (startValue == null || currentValue == null || targetValue == null || startValue === targetValue) return null;
  return Math.max(0, Math.min(100, ((currentValue - startValue) / (targetValue - startValue)) * 100));
}

export function GoalProgressRow({ goal, timeZone }) {
  const pct = goalProgress(goal);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="truncate text-sm font-medium">{goal.title}</p>
        <span className="shrink-0 text-xs text-muted-foreground">
          {goal.currentValue != null && goal.targetValue != null ? `${goal.currentValue} / ${goal.targetValue} ${goal.unit || ''}` : titleCase(goal.type)}
        </span>
      </div>
      {pct != null && <Progress value={pct} />}
      {goal.targetDate && (
        <p className="flex items-center gap-1 text-xs text-subtle">
          <Calendar className="size-3.5" aria-hidden />
          Target: {formatDate(goal.targetDate, timeZone)}
        </p>
      )}
    </div>
  );
}
