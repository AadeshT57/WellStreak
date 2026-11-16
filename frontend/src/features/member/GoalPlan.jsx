import { Check, ClipboardList, Dumbbell, Utensils } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardContent, CardHeader, CardTitle, Select } from '@/components/ui/primitives';
import { QueryState } from '@/components/ui/states';
import { DAYS, DIETARY_PREFERENCES, MEAL_CATEGORIES, WORKOUT_CATEGORIES } from '@/lib/constants';
import { useApi } from '@/lib/hooks';
import { formatNumber, titleCase } from '@/lib/utils';
import { planMealToDraft, planSessionToDraft, stageMeal, stageWorkout } from './prefill';

const labelOf = (list, value) => list.find((option) => option.value === value)?.label || titleCase(value || '');

function optionList(values, source) {
  return (values || []).map((value) => ({ value, label: labelOf(source, value) }));
}

/**
 * Plan for the member's goal. Workouts follow the selected type and body details.
 * Meals follow the goal, body, and selected meal style.
 */
export function GoalPlan({ goalId, onGoalId }) {
  const navigate = useNavigate();
  const [workoutType, setWorkoutType] = useState('');
  const [diet, setDiet] = useState('');
  const goals = useApi(['fitness', 'goals', 'active'], '/fitness/goals', { params: { status: 'active', limit: 50 }, paged: true });
  const query = useApi(['fitness', 'plan', goalId, workoutType, diet], '/fitness/recommendations', {
    params: { goalId: goalId || undefined, workoutType: workoutType || undefined, diet: diet || undefined },
    placeholderData: (prev) => prev,
  });

  return (
    <QueryState query={query} isEmpty={(data) => !data?.available} empty={null}>
      {(data) => {
        if (!data?.goal || !data?.plan || data.goal.status !== 'active') return null;
        const active = goals.data?.items || [];
        const selectedId = data.goal.id;
        const choices = active.some((goal) => goal._id === selectedId) ? active : [{ _id: selectedId, title: data.goal.title }, ...active];
        const focus = workoutType || data.focus?.workoutType || '';
        const mealStyle = diet || data.diet?.value || '';
        const missing = data.profile?.missing || [];
        const week = data.week || [];
        const meals = data.meals || [];
        const logged = new Set(data.loggedDays || []);
        const logSession = (day) => {
          stageWorkout(planSessionToDraft(day));
          navigate('/app/workouts');
        };
        const logMeal = (meal) => {
          stageMeal(planMealToDraft(meal));
          navigate('/app/nutrition');
        };
        return (
          <Card id="goal-plan" className="mb-6 scroll-mt-24">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle icon={ClipboardList}>{data.plan.headline}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">{data.plan.summary}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="primary">{data.plan.weeks} weeks</Badge>
                  <Badge>{data.plan.sessionsPerWeek}× / week</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {data.plan.paceNote && <p className="rounded-md border border-warning/30 bg-warning/5 p-3 text-sm">{data.plan.paceNote}</p>}
              {missing.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  Add your {missing.join(', ')} on your{' '}
                  <Link to="/app/profile" className="text-primary hover:underline">
                    profile
                  </Link>{' '}
                  and this plan will use them.
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                {choices.length > 1 && (
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium">Goal</span>
                    <Select value={selectedId} onChange={(e) => onGoalId(e.target.value)} options={choices.map((goal) => ({ value: goal._id, label: goal.title }))} aria-label="Goal for this plan" />
                  </label>
                )}
                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium">Workout type</span>
                  <Select value={focus} onChange={(e) => setWorkoutType(e.target.value)} options={optionList(data.focus?.options, WORKOUT_CATEGORIES)} aria-label="Workout type" />
                </label>
                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium">Meal style</span>
                  <Select value={mealStyle} onChange={(e) => setDiet(e.target.value)} options={optionList(data.diet?.options, DIETARY_PREFERENCES)} aria-label="Meal style" />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Calories', data.targets?.calories, 'kcal'],
                  ['Protein', data.targets?.proteinG, 'g'],
                  ['Carbs', data.targets?.carbsG, 'g'],
                  ['Fats', data.targets?.fatsG, 'g'],
                ].map(([name, value, unit]) => (
                  <div key={name} className="rounded-md bg-background p-3">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-subtle">{name}</p>
                    <p className="text-lg font-bold">{value == null ? '—' : formatNumber(value)}</p>
                    <p className="text-xs text-muted-foreground">{value == null ? 'Needs body details' : `${unit} a day`}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="space-y-3">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                    <Dumbbell className="size-4 text-muted-foreground" aria-hidden />
                    Recommended workouts
                  </h3>
                  {week.map((day) => (
                    <div key={day.day} className={`rounded-md border p-3 ${logged.has(day.day) ? 'border-primary/40 bg-primary/5' : 'border-border'}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium">
                            {DAYS[day.day]} · {day.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {labelOf(WORKOUT_CATEGORIES, day.category)} · {day.minutes} min
                            {logged.has(day.day) ? ' · logged this week' : ''}
                          </p>
                        </div>
                        <Button size="sm" variant={logged.has(day.day) ? 'secondary' : 'default'} onClick={() => logSession(day)}>
                          {logged.has(day.day) ? <Check /> : <Dumbbell />} {logged.has(day.day) ? 'Log again' : 'Log this'}
                        </Button>
                      </div>
                      <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                        {(day.exercises || []).map((exercise, index) => (
                          <li key={`${exercise.name}-${index}`}>
                            {exercise.name}
                            <span className="text-subtle">
                              {' '}
                              · {exercise.sets} × {exercise.reps}
                              {exercise.restSeconds ? ` · ${exercise.restSeconds}s rest` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>

                <section className="space-y-3">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                    <Utensils className="size-4 text-muted-foreground" aria-hidden />
                    Recommended meals
                  </h3>
                  {meals.map((meal) => (
                    <div key={meal.category} className="rounded-md border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium">{labelOf(MEAL_CATEGORIES, meal.category)}</p>
                        <Button size="sm" variant="secondary" onClick={() => logMeal(meal)}>
                          <Utensils /> Log this
                        </Button>
                      </div>
                      <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                        {(meal.items || []).map((item, index) => (
                          <li key={`${item.name}-${index}`} className="flex justify-between gap-2">
                            <span>
                              {item.name}
                              <span className="text-subtle">
                                {' '}
                                · {item.quantity} {item.unit}
                              </span>
                            </span>
                            <span className="shrink-0">{formatNumber(item.calories)} kcal</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
              </div>

              <p className="text-xs text-subtle">{data.plan.disclaimer}</p>
            </CardContent>
          </Card>
        );
      }}
    </QueryState>
  );
}
