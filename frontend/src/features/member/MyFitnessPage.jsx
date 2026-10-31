import { zodResolver } from '@hookform/resolvers/zod';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Calendar, CheckCircle2, ChevronDown, ClipboardList, Dumbbell, History, MoreHorizontal, Pencil, Plus, Save, Target, Trash2, TrendingUp, Utensils, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Dialog, DialogContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Badge, Card, CardContent, Input, Progress, Select, Textarea } from '@/components/ui/primitives';
import { EmptyState, ErrorState, LoadingList, PageHeader, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api, unwrap } from '@/lib/api';
import { GOAL_TYPES } from '@/lib/constants';
import { dayToISO, isoToDay, useAction, useApi } from '@/lib/hooks';
import { formatDate, titleCase } from '@/lib/utils';
import { ActivityTimeline, goalProgress } from './components';

const num = z.preprocess((v) => (v === '' || v == null ? undefined : Number(v)), z.number({ invalid_type_error: 'Enter a number' }).optional());
const goalSchema = z.object({
  type: z.string().min(1, 'Choose a goal type'),
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(120),
  description: z.string().max(1000).optional(),
  unit: z.string().max(20).optional(),
  startValue: num,
  targetValue: num,
  targetDate: z.string().optional(),
});

function GoalDialog({ open, onOpenChange, goal }) {
  const { timezone } = useAuth();
  const editing = Boolean(goal);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(goalSchema) });

  useEffect(() => {
    if (open)
      reset({
        type: goal?.type || '',
        title: goal?.title || '',
        description: goal?.description || '',
        unit: goal?.unit || 'kg',
        startValue: goal?.startValue ?? '',
        targetValue: goal?.targetValue ?? '',
        targetDate: isoToDay(goal?.targetDate, timezone),
      });
  }, [open, goal, reset, timezone]);

  const save = useAction((body) => (editing ? api.patch(`/fitness/goals/${goal._id}`, body) : api.post('/fitness/goals', body)), {
    invalidate: [['fitness']],
    onSuccess: () => onOpenChange(false),
    onError: (err) => handleFormError(err, setError),
  });

  const submit = (v) =>
    save.mutateAsync({
      type: v.type,
      title: v.title,
      description: v.description || null,
      unit: v.unit || null,
      startValue: v.startValue ?? null,
      targetValue: v.targetValue ?? null,
      targetDate: v.targetDate ? dayToISO(v.targetDate) : null,
    }).catch(() => {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={editing ? 'Edit goal' : 'New goal'} description="Measurable goals (with a start and target value) show a progress bar.">
        <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
          <Field label="Goal type" error={errors.type} required>
            {(p) => <Select options={GOAL_TYPES} placeholder="Select a type" {...p} {...register('type')} />}
          </Field>
          <Field label="Title" error={errors.title} required>
            {(p) => <Input placeholder="e.g. Reach 72 kg" {...p} {...register('title')} />}
          </Field>
          <div className="grid grid-cols-2 gap-3 min-[400px]:grid-cols-3">
            <Field label="Start" error={errors.startValue}>
              {(p) => <Input type="number" step="any" {...p} {...register('startValue')} />}
            </Field>
            <Field label="Target" error={errors.targetValue}>
              {(p) => <Input type="number" step="any" {...p} {...register('targetValue')} />}
            </Field>
            <Field label="Unit" error={errors.unit}>
              {(p) => <Input placeholder="kg, km, reps" {...p} {...register('unit')} />}
            </Field>
          </div>
          <Field label="Target date" error={errors.targetDate}>
            {(p) => <Input type="date" {...p} {...register('targetDate')} />}
          </Field>
          <Field label="Notes" error={errors.description}>
            {(p) => <Textarea {...p} {...register('description')} />}
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {!isSubmitting && (editing ? <Save /> : <Plus />)}
              {editing ? 'Save changes' : 'Create goal'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProgressDialog({ goal, onOpenChange }) {
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (goal) {
      setValue(goal.currentValue ?? '');
      setNote('');
    }
  }, [goal]);
  const save = useAction((body) => api.patch(`/fitness/goals/${goal._id}`, body), { invalidate: [['fitness']], success: 'Progress updated', onSuccess: () => onOpenChange(false) });
  return (
    <Dialog open={Boolean(goal)} onOpenChange={(o) => !o && onOpenChange(false)}>
      <DialogContent title="Update progress" description={goal?.title}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (value === '') return;
            save.mutate({ currentValue: Number(value), progressNote: note || undefined });
          }}
        >
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Current value {goal?.unit ? `(${goal.unit})` : ''}</span>
            <Input type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} required />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Note (optional)</span>
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </label>
          {goal?.progress?.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <History className="size-3.5" aria-hidden />
                History
              </p>
              <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
                {[...goal.progress].reverse().map((p, i) => (
                  <li key={i} className="flex justify-between gap-2 text-muted-foreground">
                    <span>
                      {p.value} {goal.unit} {p.note && <span className="text-subtle">· {p.note}</span>}
                    </span>
                    <span className="shrink-0 text-xs">{formatDate(p.at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex justify-end">
            <Button type="submit" loading={save.isPending}>
              {!save.isPending && <Save />} Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function GoalsTab() {
  const { timezone } = useAuth();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState('active');
  const [editing, setEditing] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(params.get('newGoal') === '1');
  const [progressGoal, setProgressGoal] = useState(null);
  const query = useApi(['fitness', 'goals'], '/fitness/goals', { params: { status, limit: 50 }, paged: true });

  const update = useAction(({ id, ...body }) => api.patch(`/fitness/goals/${id}`, body), { invalidate: [['fitness']] });
  const remove = useAction((id) => api.delete(`/fitness/goals/${id}`), { invalidate: [['fitness']] });

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: 'active', label: 'Active goals' }, { value: 'completed', label: 'Completed' }, { value: 'abandoned', label: 'Abandoned' }, { value: '', label: 'All goals' }]} aria-label="Filter goals" />
        <Button onClick={openNew}>
          <Plus /> New goal
        </Button>
      </div>
      <QueryState query={query} empty={<EmptyState icon={Target} title={status === 'active' ? 'No active goals' : 'Nothing here yet'} description="Set a goal such as a target weight, a running distance or a strength milestone." action={<Button onClick={openNew}><Plus /> Create a goal</Button>} />}>
        {({ items }) => (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((g) => {
              const pct = goalProgress(g);
              return (
                <Card key={g._id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <Badge tone="primary">{titleCase(g.type)}</Badge>
                        <StatusBadge status={g.status} />
                      </div>
                      <h3 className="font-semibold">{g.title}</h3>
                      {g.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{g.description}</p>}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label="Goal actions">
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem
                          onSelect={() => {
                            setEditing(g);
                            setDialogOpen(true);
                          }}
                        >
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        {g.status === 'active' && (
                          <DropdownMenuItem onSelect={() => update.mutate({ id: g._id, status: 'abandoned' })}>
                            <History /> Mark abandoned
                          </DropdownMenuItem>
                        )}
                        {g.status !== 'active' && (
                          <DropdownMenuItem onSelect={() => update.mutate({ id: g._id, status: 'active' })}>
                            <Target /> Reactivate
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem className="text-danger" onSelect={() => remove.mutate(g._id)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {pct != null && (
                    <div className="mt-4 space-y-1.5">
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>
                          {g.currentValue ?? g.startValue} / {g.targetValue} {g.unit}
                        </span>
                        <span>{Math.round(pct)}%</span>
                      </div>
                      <Progress value={pct} />
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1 text-xs text-subtle">
                      <Calendar className="size-3.5" aria-hidden />
                      {g.status === 'completed' ? `Completed ${formatDate(g.completedAt, timezone)}` : g.targetDate ? `Target ${formatDate(g.targetDate, timezone)}` : `Started ${formatDate(g.createdAt, timezone)}`}
                    </p>
                    {g.status === 'active' && (
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => setProgressGoal(g)}>
                          <TrendingUp /> Update
                        </Button>
                        <Button size="sm" onClick={() => update.mutate({ id: g._id, status: 'completed' })} loading={update.isPending && update.variables?.id === g._id}>
                          {!(update.isPending && update.variables?.id === g._id) && <CheckCircle2 />} Complete
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </QueryState>
      <GoalDialog
        open={dialogOpen}
        goal={editing}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o && params.get('newGoal')) setParams({}, { replace: true });
        }}
      />
      <ProgressDialog goal={progressGoal} onOpenChange={() => setProgressGoal(null)} />
    </>
  );
}

function ActivityTab() {
  const { timezone } = useAuth();
  const query = useInfiniteQuery({
    queryKey: ['fitness', 'activity'],
    queryFn: async ({ pageParam }) => unwrap(await api.get('/fitness/activity', { params: { limit: 20, ...(pageParam ? { before: pageParam } : {}) } })),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextBefore,
  });
  if (query.isPending) return <LoadingList />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const items = query.data.pages.flatMap((p) => p.items);
  if (!items.length) return <EmptyState icon={History} title="No activity yet" description="Workouts, weigh-ins, meals, goals, memberships and sessions will appear here." />;
  return (
    <Card className="p-5">
      <ActivityTimeline items={items} timeZone={timezone} />
      {query.hasNextPage && (
        <Button variant="secondary" className="mt-6 w-full" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
          {!query.isFetchingNextPage && <ChevronDown />} Load older activity
        </Button>
      )}
    </Card>
  );
}

function PlanList({ kind }) {
  const { timezone } = useAuth();
  const query = useApi(['plans', kind], `/plans/${kind}`);
  return (
    <QueryState query={query} empty={<p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">No {kind} plans assigned yet. {kind === 'workout' ? 'Trainers' : 'Nutritionists'} you connect with can assign plans here.</p>}>
      {(plans) => (
        <div className="grid gap-3 md:grid-cols-2">
          {plans.map((p) => (
            <Link key={p._id} to={`/app/plans/${kind}/${p._id}`} className="rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/50">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold">{p.name}</h4>
                <StatusBadge status={p.status} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                By {p.createdBy?.name || 'your coach'} · {kind === 'workout' ? `${p.durationWeeks} weeks · ${p.frequencyPerWeek}×/week` : `${p.durationDays} days · ${p.meals?.length || 0} meals`}
              </p>
              <p className="mt-2 flex items-center gap-1 text-xs text-subtle">
                <Calendar className="size-3.5" aria-hidden />
                Assigned {formatDate(p.startDate || p.createdAt, timezone)}
              </p>
            </Link>
          ))}
        </div>
      )}
    </QueryState>
  );
}

function PlansTab() {
  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <Dumbbell className="size-4" aria-hidden />
          Workout plans
        </h3>
        <PlanList kind="workout" />
      </section>
      <section>
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <Utensils className="size-4" aria-hidden />
          Meal plans
        </h3>
        <PlanList kind="meal" />
      </section>
      <p className="text-xs text-subtle">Plans are general fitness and wellness guidance, not medical treatment.</p>
    </div>
  );
}

export default function MyFitnessPage() {
  const [params] = useSearchParams();
  const initial = typeof window !== 'undefined' && window.location.hash === '#plans' ? 'plans' : params.get('tab') || 'goals';
  return (
    <>
      <PageHeader title="My Fitness" description="Your goals, activity history and the plans your coaches assigned." />
      <Tabs defaultValue={initial}>
        <TabsList>
          <TabsTrigger value="goals">
            <Target /> Goals
          </TabsTrigger>
          <TabsTrigger value="activity">
            <History /> Activity
          </TabsTrigger>
          <TabsTrigger value="plans">
            <ClipboardList /> Assigned plans
          </TabsTrigger>
        </TabsList>
        <TabsContent value="goals">
          <GoalsTab />
        </TabsContent>
        <TabsContent value="activity">
          <ActivityTab />
        </TabsContent>
        <TabsContent value="plans">
          <PlansTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
