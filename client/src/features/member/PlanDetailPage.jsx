import { ArrowLeft, CheckCircle2, Dumbbell } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatDate, formatNumber, titleCase } from '@/lib/utils';
import { WorkoutDialog } from './WorkoutsPage';

export function WorkoutPlanView({ plan, actions }) {
  const days = [...new Set(plan.exercises.map((e) => e.day))].sort((a, b) => a - b);
  return (
    <div className="space-y-4">
      {plan.description && <p className="text-sm text-muted-foreground">{plan.description}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {days.map((day) => (
          <Card key={day}>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Day {day}</CardTitle>
              {actions?.(day)}
            </CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {plan.exercises
                  .filter((e) => e.day === day)
                  .map((e, i) => (
                    <li key={i} className="rounded-md bg-background p-3">
                      <div className="flex justify-between gap-2">
                        <p className="font-medium">{e.name}</p>
                        <p className="shrink-0 text-sm text-primary">
                          {e.sets ? `${e.sets} × ${e.reps || '—'}` : e.reps}
                        </p>
                      </div>
                      {e.restSeconds != null && <p className="text-xs text-muted-foreground">Rest {e.restSeconds}s</p>}
                      {e.instructions && <p className="mt-1 text-xs text-muted-foreground">{e.instructions}</p>}
                    </li>
                  ))}
              </ol>
            </CardContent>
          </Card>
        ))}
      </div>
      {plan.notes && (
        <Card className="p-4 text-sm">
          <p className="mb-1 font-medium">Coach notes</p>
          <p className="whitespace-pre-line text-muted-foreground">{plan.notes}</p>
        </Card>
      )}
    </div>
  );
}

const mealTotals = (meal) => meal.items.reduce((t, i) => ({ calories: t.calories + (i.calories || 0), proteinG: t.proteinG + (i.proteinG || 0), carbsG: t.carbsG + (i.carbsG || 0), fatsG: t.fatsG + (i.fatsG || 0) }), { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0 });

export function MealPlanView({ plan }) {
  const day = plan.meals.reduce(
    (t, m) => {
      const x = mealTotals(m);
      return { calories: t.calories + x.calories, proteinG: t.proteinG + x.proteinG, carbsG: t.carbsG + x.carbsG, fatsG: t.fatsG + x.fatsG };
    },
    { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0 },
  );
  return (
    <div className="space-y-4">
      {plan.description && <p className="text-sm text-muted-foreground">{plan.description}</p>}
      <div className="flex flex-wrap gap-2">
        <Badge tone="primary">≈ {formatNumber(day.calories)} kcal / day</Badge>
        <Badge>P {formatNumber(day.proteinG)}g</Badge>
        <Badge>C {formatNumber(day.carbsG)}g</Badge>
        <Badge>F {formatNumber(day.fatsG)}g</Badge>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {plan.meals.map((m, idx) => {
          const t = mealTotals(m);
          return (
            <Card key={idx}>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>{titleCase(m.category)}</CardTitle>
                {t.calories > 0 && <span className="text-xs text-muted-foreground">{formatNumber(t.calories)} kcal</span>}
              </CardHeader>
              <CardContent>
                <ul className="space-y-1.5 text-sm">
                  {m.items.map((it, i) => (
                    <li key={i} className="flex justify-between gap-2">
                      <span>
                        {it.name}
                        {it.quantity != null && <span className="text-subtle"> · {it.quantity} {it.unit}</span>}
                      </span>
                      {it.calories != null && <span className="text-muted-foreground">{formatNumber(it.calories)} kcal</span>}
                    </li>
                  ))}
                </ul>
                {m.instructions && <p className="mt-2 text-xs text-muted-foreground">{m.instructions}</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>
      {(plan.instructions || plan.dietaryNotes) && (
        <Card className="space-y-3 p-4 text-sm">
          {plan.instructions && (
            <div>
              <p className="mb-1 font-medium">Instructions</p>
              <p className="whitespace-pre-line text-muted-foreground">{plan.instructions}</p>
            </div>
          )}
          {plan.dietaryNotes && (
            <div>
              <p className="mb-1 font-medium">Dietary notes</p>
              <p className="whitespace-pre-line text-muted-foreground">{plan.dietaryNotes}</p>
            </div>
          )}
        </Card>
      )}
      <p className="text-xs text-subtle">Meal plans are general wellness guidance and not medical treatment. Speak to a doctor about medical conditions or allergies.</p>
    </div>
  );
}

export default function PlanDetailPage() {
  const { kind, id } = useParams();
  const { timezone } = useAuth();
  const valid = kind === 'workout' || kind === 'meal';
  const query = useApi(['plans', kind, id], valid ? `/plans/${kind}/${id}` : null);
  const [logOpen, setLogOpen] = useState(false);
  const complete = useAction((day) => api.post(`/plans/workout/${id}/complete`, { day }), { invalidate: [['plans']], success: 'Session marked complete' });

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to="/app/fitness?tab=plans">
          <ArrowLeft /> Back to plans
        </Link>
      </Button>
      <QueryState query={query} loading={<LoadingCards count={2} />}>
        {(plan) => (
          <>
            <PageHeader
              eyebrow={`${kind === 'workout' ? 'Workout' : 'Meal'} plan · by ${plan.createdBy?.name || 'your coach'}`}
              title={plan.name}
              description={kind === 'workout' ? `${plan.durationWeeks} weeks · ${plan.frequencyPerWeek} sessions per week · started ${formatDate(plan.startDate, timezone)}` : `${plan.durationDays} days · started ${formatDate(plan.startDate, timezone)}`}
              actions={
                <>
                  <StatusBadge status={plan.status} />
                  {kind === 'workout' && plan.status === 'active' && (
                    <Button onClick={() => setLogOpen(true)}>
                      <Dumbbell /> Log a session
                    </Button>
                  )}
                </>
              }
            />
            {kind === 'workout' ? (
              <>
                <WorkoutPlanView
                  plan={plan}
                  actions={(day) =>
                    plan.status === 'active' && (
                      <Button size="sm" variant="secondary" onClick={() => complete.mutate(day)} loading={complete.isPending && complete.variables === day}>
                        <CheckCircle2 /> Done
                      </Button>
                    )
                  }
                />
                <Card className="mt-6">
                  <CardHeader>
                    <CardTitle>Completed sessions</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {plan.completions?.length ? (
                      <ul className="divide-y divide-border text-sm">
                        {[...plan.completions].reverse().map((c, i) => (
                          <li key={i} className="flex justify-between py-2">
                            <span>{c.day ? `Day ${c.day}` : 'Session'}{c.workout && <span className="text-subtle"> · logged workout</span>}</span>
                            <span className="text-muted-foreground">{formatDate(c.date, timezone)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">No sessions completed yet. Mark a day done or log a full workout.</p>
                    )}
                  </CardContent>
                </Card>
                <WorkoutDialog open={logOpen} onOpenChange={setLogOpen} defaultPlanId={plan._id} />
              </>
            ) : (
              <MealPlanView plan={plan} />
            )}
          </>
        )}
      </QueryState>
    </>
  );
}
