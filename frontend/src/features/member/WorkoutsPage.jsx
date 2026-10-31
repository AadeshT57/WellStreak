import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarDays, Dumbbell, Flame, ListPlus, MoreHorizontal, Pencil, Plus, Repeat, Save, StickyNote, Timer, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Dialog, DialogContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/overlays';
import { Badge, Card, Input, Select, Textarea } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { WORKOUT_CATEGORIES } from '@/lib/constants';
import { dayToISO, isoToDay, useAction, useApi } from '@/lib/hooks';
import { formatDate, formatNumber, titleCase, todayKey } from '@/lib/utils';
import { ExercisePicker } from './ExercisePicker';

const CARDIO = ['cardio', 'sports'];
const toNum = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? undefined : Number(v));

const schema = z.object({
  title: z.string().trim().min(1, 'Give the workout a title').max(120),
  category: z.string().min(1, 'Choose a category'),
  date: z.string().min(1, 'Choose a date'),
  durationMinutes: z.any(),
  caloriesBurned: z.any(),
  notes: z.string().max(2000).optional(),
  workoutPlan: z.string().optional(),
  planDay: z.string().optional(),
  exercises: z.array(z.object({ exercise: z.string().optional(), name: z.string().min(1), notes: z.string().optional(), sets: z.array(z.object({ reps: z.any(), weightKg: z.any(), minutes: z.any(), distanceKm: z.any() })) })),
});

function SetsEditor({ control, register, getValues, index, cardio }) {
  const { fields, append, remove } = useFieldArray({ control, name: `exercises.${index}.sets` });
  return (
    <div className="space-y-2">
      {fields.length > 0 && (
        <div className="grid grid-cols-[2rem_1fr_1fr_2rem] gap-2 text-[11px] font-medium uppercase tracking-wide text-subtle">
          <span>Set</span>
          <span>{cardio ? 'Minutes' : 'Reps'}</span>
          <span>{cardio ? 'Distance (km)' : 'Weight (kg)'}</span>
          <span />
        </div>
      )}
      {fields.map((f, i) => (
        <div key={f.id} className="grid grid-cols-[2rem_1fr_1fr_2rem] items-center gap-2">
          <span className="text-center text-sm text-muted-foreground">{i + 1}</span>
          {cardio ? (
            <>
              <Input type="number" inputMode="decimal" step="any" min="0" className="h-9" aria-label={`Set ${i + 1} minutes`} {...register(`exercises.${index}.sets.${i}.minutes`)} />
              <Input type="number" inputMode="decimal" step="any" min="0" className="h-9" aria-label={`Set ${i + 1} distance`} {...register(`exercises.${index}.sets.${i}.distanceKm`)} />
            </>
          ) : (
            <>
              <Input type="number" inputMode="numeric" min="0" className="h-9" aria-label={`Set ${i + 1} reps`} {...register(`exercises.${index}.sets.${i}.reps`)} />
              <Input type="number" inputMode="decimal" step="any" min="0" className="h-9" aria-label={`Set ${i + 1} weight`} {...register(`exercises.${index}.sets.${i}.weightKg`)} />
            </>
          )}
          <Button variant="ghost" size="icon-sm" onClick={() => remove(i)} aria-label={`Remove set ${i + 1}`}>
            <X />
          </Button>
        </div>
      ))}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          const sets = getValues(`exercises.${index}.sets`) || [];
          append(sets.length ? { ...sets[sets.length - 1] } : { reps: '', weightKg: '', minutes: '', distanceKm: '' });
        }}
      >
        <Plus /> Add set
      </Button>
    </div>
  );
}

function toForm(w, tz) {
  return {
    title: w?.title || '',
    category: w?.category || 'strength',
    date: w ? isoToDay(w.date, tz) : todayKey(tz),
    durationMinutes: w?.durationMinutes ?? '',
    caloriesBurned: w?.caloriesBurned ?? '',
    notes: w?.notes || '',
    workoutPlan: w?.workoutPlan || '',
    planDay: '',
    exercises: (w?.exercises || []).map((e) => ({
      exercise: e.exercise || '',
      name: e.name,
      notes: e.notes || '',
      sets: e.sets.map((s) => ({ reps: s.reps ?? '', weightKg: s.weightKg ?? '', minutes: s.durationSeconds != null ? s.durationSeconds / 60 : '', distanceKm: s.distanceKm ?? '' })),
    })),
  };
}

function toPayload(v) {
  return {
    title: v.title,
    category: v.category,
    date: dayToISO(v.date),
    durationMinutes: toNum(v.durationMinutes) ?? null,
    caloriesBurned: toNum(v.caloriesBurned) ?? null,
    notes: v.notes || null,
    workoutPlan: v.workoutPlan || null,
    exercises: v.exercises.map((e) => ({
      ...(e.exercise ? { exercise: e.exercise } : {}),
      name: e.name,
      ...(e.notes ? { notes: e.notes } : {}),
      sets: e.sets
        .map((s) => ({ reps: toNum(s.reps), weightKg: toNum(s.weightKg), durationSeconds: toNum(s.minutes) != null ? Math.round(toNum(s.minutes) * 60) : undefined, distanceKm: toNum(s.distanceKm) }))
        .map((s) => Object.fromEntries(Object.entries(s).filter(([, x]) => x !== undefined)))
        .filter((s) => Object.keys(s).length),
    })),
  };
}

export function WorkoutDialog({ open, onOpenChange, workout, defaultPlanId }) {
  const { timezone } = useAuth();
  const editing = Boolean(workout);
  const plans = useApi(['plans', 'workout'], '/plans/workout', { enabled: open });
  const activePlans = (plans.data || []).filter((p) => p.status === 'active');
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: toForm(null, timezone) });
  const { fields, append, remove } = useFieldArray({ control, name: 'exercises' });
  const cardio = CARDIO.includes(watch('category'));
  const planId = watch('workoutPlan');

  useEffect(() => {
    if (open) reset({ ...toForm(workout, timezone), ...(defaultPlanId && !workout ? { workoutPlan: defaultPlanId } : {}) });
  }, [open, workout, reset, timezone, defaultPlanId]);

  const save = useAction(
    async ({ payload, planDay }) => {
      const res = editing ? await api.patch(`/fitness/workouts/${workout._id}`, payload) : await api.post('/fitness/workouts', payload);
      if (!editing && payload.workoutPlan) {
        await api.post(`/plans/workout/${payload.workoutPlan}/complete`, { workoutId: res.data.data._id, ...(planDay ? { day: Number(planDay) } : {}) });
      }
      return res;
    },
    { invalidate: [['fitness'], ['plans']], onSuccess: () => onOpenChange(false), onError: (err) => handleFormError(err, setError) },
  );

  const submit = (v) => save.mutateAsync({ payload: toPayload(v), planDay: v.planDay }).catch(() => {});
  const plan = activePlans.find((p) => p._id === planId);
  const planDays = plan ? [...new Set(plan.exercises.map((e) => e.day))].sort() : [];

  const fillFromPlanDay = (day) => {
    if (!plan || !day) return;
    plan.exercises
      .filter((e) => e.day === Number(day))
      .forEach((e) => append({ exercise: e.exercise || '', name: e.name, notes: '', sets: Array.from({ length: e.sets || 1 }, () => ({ reps: Number.parseInt(e.reps, 10) || '', weightKg: '', minutes: '', distanceKm: '' })) }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide title={editing ? 'Edit workout' : 'Log a workout'}>
        <form onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" error={errors.title} required>
              {(p) => <Input placeholder="e.g. Upper body push" {...p} {...register('title')} />}
            </Field>
            <Field label="Category" error={errors.category} required>
              {(p) => <Select options={WORKOUT_CATEGORIES} {...p} {...register('category')} />}
            </Field>
            <Field label="Date" error={errors.date} required>
              {(p) => <Input type="date" max={todayKey(timezone)} {...p} {...register('date')} />}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Duration (min)" error={errors.durationMinutes}>
                {(p) => <Input type="number" min="0" inputMode="numeric" {...p} {...register('durationMinutes')} />}
              </Field>
              <Field label="Calories" error={errors.caloriesBurned} hint="Estimate">
                {(p) => <Input type="number" min="0" inputMode="numeric" {...p} {...register('caloriesBurned')} />}
              </Field>
            </div>
          </div>

          {!editing && activePlans.length > 0 && (
            <div className="grid gap-4 rounded-md border border-border p-4 sm:grid-cols-2">
              <Field label="Part of an assigned plan?" hint="Logging it here records completion for your coach.">
                {(p) => <Select options={activePlans.map((pl) => ({ value: pl._id, label: pl.name }))} placeholder="No — standalone workout" {...p} {...register('workoutPlan')} />}
              </Field>
              {plan && (
                <Field label="Plan day">
                  {(p) => (
                    <div className="flex gap-2">
                      <Select options={planDays.map((d) => ({ value: String(d), label: `Day ${d}` }))} placeholder="Select day" {...p} {...register('planDay')} />
                      <Button variant="secondary" onClick={() => fillFromPlanDay(watch('planDay'))} disabled={!watch('planDay')}>
                        <ListPlus /> Fill
                      </Button>
                    </div>
                  )}
                </Field>
              )}
            </div>
          )}

          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Dumbbell className="size-4 text-muted-foreground" aria-hidden />
              Exercises
            </h3>
            {fields.map((f, i) => (
              <div key={f.id} className="rounded-md border border-border p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="font-medium">{f.name}</p>
                  <Button variant="ghost" size="icon-sm" onClick={() => remove(i)} aria-label={`Remove ${f.name}`}>
                    <Trash2 />
                  </Button>
                </div>
                <SetsEditor control={control} register={register} getValues={getValues} index={i} cardio={cardio} />
                <Input className="mt-2 h-9" placeholder="Notes (optional)" {...register(`exercises.${i}.notes`)} />
              </div>
            ))}
            <ExercisePicker category={watch('category')} onPick={(ex) => append({ exercise: ex._id || '', name: ex.name, notes: '', sets: [{ reps: '', weightKg: '', minutes: '', distanceKm: '' }] })} />
          </div>

          <Field label="Notes" error={errors.notes}>
            {(p) => <Textarea placeholder="How did it feel?" {...p} {...register('notes')} />}
          </Field>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {!isSubmitting && <Save />}
              {editing ? 'Save changes' : 'Save workout'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function setSummary(ex) {
  const sets = ex.sets || [];
  if (!sets.length) return 'No sets recorded';
  const s = sets[0];
  if (s.reps != null) return `${sets.length} × ${s.reps}${s.weightKg ? ` @ ${s.weightKg} kg` : ''}`;
  if (s.durationSeconds != null) return `${sets.length} × ${Math.round(s.durationSeconds / 60)} min${s.distanceKm ? ` · ${s.distanceKm} km` : ''}`;
  return `${sets.length} sets`;
}

export default function WorkoutsPage() {
  const { timezone } = useAuth();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const [dialog, setDialog] = useState({ open: params.get('new') === '1', workout: null });
  const [deleting, setDeleting] = useState(null);
  const query = useApi(['fitness', 'workouts'], '/fitness/workouts', { params: { page, limit: 10, category }, paged: true, placeholderData: (prev) => prev });
  const remove = useAction((id) => api.delete(`/fitness/workouts/${id}`), { invalidate: [['fitness']] });

  const close = (o) => {
    setDialog((d) => ({ ...d, open: o }));
    if (!o && params.get('new')) setParams({}, { replace: true });
  };
  const newButton = (
    <Button onClick={() => setDialog({ open: true, workout: null })}>
      <Plus /> Log workout
    </Button>
  );

  return (
    <>
      <PageHeader title="Workouts" description="Log training sessions and review your history." actions={newButton} />
      <div className="mb-4">
        <Select
          className="w-48"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          options={WORKOUT_CATEGORIES}
          placeholder="All categories"
          aria-label="Filter by category"
        />
      </div>
      <QueryState query={query} empty={<EmptyState icon={Dumbbell} title={category ? 'No workouts in this category' : 'No workouts logged yet'} description="Record exercises, sets, reps and weights to track your training over time." action={newButton} />}>
        {({ items, meta }) => (
          <>
            <div className="space-y-3">
              {items.map((w) => (
                <Card key={w._id} className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{w.title}</h3>
                        <Badge tone="primary">{titleCase(w.category)}</Badge>
                        {w.workoutPlan && <Badge tone="info">Plan session</Badge>}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="size-3.5" aria-hidden />
                          {formatDate(w.date, timezone, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                        {w.durationMinutes != null && (
                          <span className="inline-flex items-center gap-1">
                            <Timer className="size-3.5" aria-hidden />
                            {w.durationMinutes} min
                          </span>
                        )}
                        {w.caloriesBurned != null && (
                          <span className="inline-flex items-center gap-1">
                            <Flame className="size-3.5" aria-hidden />
                            {formatNumber(w.caloriesBurned)} kcal
                          </span>
                        )}
                      </div>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label="Workout actions">
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onSelect={() => setDialog({ open: true, workout: w })}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-danger" onSelect={() => setDeleting(w)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {w.exercises?.length > 0 && (
                    <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                      {w.exercises.map((ex, i) => (
                        <li key={i} className="flex justify-between gap-2 rounded bg-background px-3 py-2 text-sm">
                          <span className="truncate">{ex.name}</span>
                          <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
                            <Repeat className="size-3.5" aria-hidden />
                            {setSummary(ex)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {w.notes && (
                    <p className="mt-3 flex items-start gap-1.5 text-sm text-muted-foreground">
                      <StickyNote className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      {w.notes}
                    </p>
                  )}
                </Card>
              ))}
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>
      <WorkoutDialog open={dialog.open} workout={dialog.workout} onOpenChange={close} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this workout?"
        description={deleting ? `"${deleting.title}" will be permanently removed.` : ''}
        confirmLabel="Delete"
        confirmIcon={Trash2}
        destructive
        onConfirm={() => remove.mutateAsync(deleting._id)}
      />
    </>
  );
}
