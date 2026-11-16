import { Archive, ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, ClipboardPlus, Dumbbell, LayoutDashboard, Lock, MessageSquarePlus, Scale, Send, StickyNote, Target, TrendingUp, UserRound, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Avatar, Badge, Card, CardContent, CardHeader, CardTitle, Input, Select, Textarea } from '@/components/ui/primitives';
import { EmptyState, ErrorState, LoadingCards, LoadingList, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api, apiError } from '@/lib/api';
import { scopeLabel } from '@/lib/constants';
import { dayToISO, useAction, useApi } from '@/lib/hooks';
import { formatDate, formatDateTime, formatNumber, relativeTime, titleCase, todayKey } from '@/lib/utils';
import { chartTooltip, CHART_COLORS } from '../member/chartTheme';
import { GoalProgressRow } from '../member/components';
import { MealPlanView, WorkoutPlanView } from '../member/PlanDetailPage';
import { apiBase, appBase, planNoun, proKey } from './shared';

function NotShared({ what }) {
  return <EmptyState icon={Lock} title="Not shared with you" description={`This client hasn't granted access to their ${what}. Members control sharing from My Connections and can change it at any time.`} />;
}

/** Loads one scoped resource; a 403 NO_DATA_ACCESS renders the "not shared" state. */
function ScopedResource({ type, memberId, resource, what, empty, emptyIcon, children }) {
  const [page, setPage] = useState(1);
  const query = useApi(proKey(type, 'client', memberId, resource), `${apiBase(type)}/clients/${memberId}/${resource}`, {
    params: { page, limit: 20 },
    paged: true,
    retry: (count, err) => err?.response?.status !== 403 && count < 2,
    placeholderData: (prev) => prev,
  });
  if (query.isError) {
    const { code } = apiError(query.error);
    if (code === 'NO_DATA_ACCESS') return <NotShared what={what} />;
    return <ErrorState error={query.error} onRetry={query.refetch} />;
  }
  if (query.isPending) return <LoadingList rows={4} />;
  const { items, meta } = query.data;
  if (!items.length) return <EmptyState icon={emptyIcon} title={empty} />;
  return (
    <>
      {children(items)}
      {meta && <Pagination meta={meta} onPage={setPage} />}
    </>
  );
}

function WorkoutList({ items, timezone }) {
  return (
    <div className="space-y-3">
      {items.map((w) => (
        <Card key={w._id} className="p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">{w.title}</p>
            <p className="text-xs text-muted-foreground">
              {formatDate(w.date, timezone)} · {titleCase(w.category)}
              {w.durationMinutes ? ` · ${w.durationMinutes} min` : ''}
            </p>
          </div>
          {w.exercises?.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
              {w.exercises.map((e, i) => (
                <li key={i}>
                  <span className="text-foreground">{e.name}</span>
                  {e.sets?.length > 0 && ` — ${e.sets.map((s) => [s.reps && `${s.reps} reps`, s.weightKg && `${s.weightKg} kg`, s.durationSeconds && `${Math.round(s.durationSeconds / 60)} min`].filter(Boolean).join(' @ ') || 'set').join(', ')}`}
                </li>
              ))}
            </ul>
          )}
          {w.notes && <p className="mt-2 text-xs text-subtle">{w.notes}</p>}
        </Card>
      ))}
    </div>
  );
}

function NutritionList({ items, timezone }) {
  return (
    <div className="space-y-3">
      {items.map((log) => (
        <Card key={log._id} className="p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">{titleCase(log.mealCategory)}</p>
            <p className="text-xs text-muted-foreground">
              {formatDate(log.date, timezone)}
              {log.totals?.calories ? ` · ${formatNumber(log.totals.calories)} kcal` : ''}
              {log.totals?.proteinG ? ` · P ${formatNumber(log.totals.proteinG)}g` : ''}
            </p>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{log.items.map((i) => `${i.name}${i.quantity != null ? ` (${i.quantity}${i.unit ? ` ${i.unit}` : ''})` : ''}`).join(', ')}</p>
          {log.notes && <p className="mt-1 text-xs text-subtle">{log.notes}</p>}
        </Card>
      ))}
    </div>
  );
}

const MEASURE_COLS = [
  ['weightKg', 'Weight (kg)'],
  ['bodyFatPct', 'Body fat %'],
  ['waistCm', 'Waist'],
  ['chestCm', 'Chest'],
  ['hipCm', 'Hip'],
  ['armCm', 'Arm'],
  ['thighCm', 'Thigh'],
];

function MeasurementView({ items, timezone }) {
  const cols = MEASURE_COLS.filter(([k]) => items.some((m) => m[k] != null));
  const weights = [...items]
    .filter((m) => m.weightKg != null)
    .reverse()
    .map((m) => ({ date: formatDate(m.date, timezone, { day: 'numeric', month: 'short' }), weight: m.weightKg }));
  return (
    <div className="space-y-4">
      {weights.length > 1 && (
        <Card className="p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-medium">
            <TrendingUp className="size-4 text-muted-foreground" aria-hidden />
            Weight trend
          </p>
          <div className="h-56">
            <ResponsiveContainer>
              <LineChart data={weights}>
                <CartesianGrid stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="date" stroke="var(--color-subtle)" fontSize={12} />
                <YAxis stroke="var(--color-subtle)" fontSize={12} domain={['auto', 'auto']} width={40} />
                <Tooltip {...chartTooltip} />
                <Line type="monotone" dataKey="weight" stroke={CHART_COLORS[0]} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Date</th>
              {cols.map(([k, label]) => (
                <th key={k} className="px-4 py-2 font-medium">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((m) => (
              <tr key={m._id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2">{formatDate(m.date, timezone)}</td>
                {cols.map(([k]) => (
                  <td key={k} className="px-4 py-2">
                    {m[k] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function AssignDialog({ open, onOpenChange, type, memberId }) {
  const templates = useApi(proKey(type, 'plans'), `${apiBase(type)}/plans`, { enabled: open });
  const [templateId, setTemplateId] = useState('');
  const [startDate, setStartDate] = useState(todayKey());
  const assign = useAction(
    () => api.post(`${apiBase(type)}/clients/${memberId}/${type === 'trainer' ? 'plans' : 'meal-plans'}`, { templateId, startDate: dayToISO(startDate) }),
    {
      invalidate: [proKey(type, 'client', memberId)],
      onSuccess: () => {
        setTemplateId('');
        onOpenChange(false);
      },
    },
  );
  const list = (templates.data || []).filter((t) => t.status === 'active');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={`Assign a ${planNoun(type)}`}
        description="A copy of the template is assigned, so later edits to the template won't change this client's plan."
        footer={
          list.length ? (
            <Button type="submit" form="assign-plan-form" disabled={!templateId} loading={assign.isPending}>
              {!assign.isPending && <Send />} Assign plan
            </Button>
          ) : null
        }
      >
        {templates.isPending ? (
          <LoadingList rows={2} />
        ) : list.length ? (
          <form
            id="assign-plan-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              assign.mutate();
            }}
          >
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Template</span>
              <Select value={templateId} onChange={(e) => setTemplateId(e.target.value)} options={list.map((t) => ({ value: t._id, label: t.name }))} placeholder="Choose a template" required />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Start date</span>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </label>
          </form>
        ) : (
          <EmptyState
            icon={ClipboardList}
            title="No templates yet"
            description={`Create a ${planNoun(type)} in your library first.`}
            action={
              <Button asChild>
                <Link to={`${appBase(type)}/plans`}>
                  Go to plan library <ArrowRight />
                </Link>
              </Button>
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AssignedPlans({ plans, type, memberId, timezone }) {
  const [open, setOpen] = useState(null);
  const update = useAction(({ id, status }) => api.patch(`${apiBase(type)}/plans/${id}`, { status }), { invalidate: [proKey(type, 'client', memberId)] });
  if (!plans.length) return <p className="text-sm text-muted-foreground">You haven&apos;t assigned any plans to this client yet.</p>;
  return (
    <>
      <ul className="divide-y divide-border">
        {plans.map((p) => (
          <li key={p._id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <button type="button" className="cursor-pointer text-left font-medium hover:text-primary" onClick={() => setOpen(p)}>
                {p.name}
              </button>
              <p className="text-xs text-muted-foreground">
                Started {formatDate(p.startDate, timezone)}
                {type === 'trainer' && ` · ${p.completions?.length || 0} sessions completed`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={p.status} />
              {p.status === 'active' && (
                <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: p._id, status: 'completed' })} loading={update.isPending && update.variables?.id === p._id}>
                  {!(update.isPending && update.variables?.id === p._id) && <CheckCircle2 />} Mark complete
                </Button>
              )}
              {p.status !== 'archived' && (
                <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: p._id, status: 'archived' })}>
                  <Archive /> Archive
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={Boolean(open)} onOpenChange={(o) => !o && setOpen(null)}>
        {open && (
          <DialogContent wide title={open.name}>
            {type === 'trainer' ? <WorkoutPlanView plan={open} /> : <MealPlanView plan={open} />}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function Notes({ connectionId, canWrite, timezone }) {
  const [body, setBody] = useState('');
  const query = useApi(['connection-notes', connectionId], `/connections/${connectionId}/notes`);
  const add = useAction(() => api.post(`/connections/${connectionId}/notes`, { body: body.trim() }), {
    invalidate: [['connection-notes', connectionId]],
    success: 'Note added',
    onSuccess: () => setBody(''),
  });
  return (
    <div className="space-y-4">
      {canWrite ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) add.mutate();
          }}
        >
          <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} placeholder="Session notes, cues, progress observations… The client can read these notes." aria-label="New coaching note" />
          <div className="flex justify-end">
            <Button type="submit" disabled={!body.trim()} loading={add.isPending}>
              {!add.isPending && <MessageSquarePlus />} Add note
            </Button>
          </div>
        </form>
      ) : (
        <p className="rounded-md bg-background p-3 text-sm text-muted-foreground">This client hasn&apos;t allowed coaching notes. You can still read earlier notes.</p>
      )}
      <QueryState query={query} empty={<p className="text-sm text-muted-foreground">No notes yet.</p>}>
        {(notes) => (
          <ul className="space-y-3">
            {notes.map((n) => (
              <li key={n._id} className="rounded-md border border-border p-3 text-sm">
                <p className="whitespace-pre-line">{n.body}</p>
                <p className="mt-1 text-xs text-subtle" title={formatDateTime(n.createdAt, timezone)}>
                  {n.author?.name} · {relativeTime(n.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </div>
  );
}

function ProfileFacts({ profile }) {
  const facts = [
    ['Goal', profile.fitnessGoal && titleCase(profile.fitnessGoal)],
    ['Experience', profile.experienceLevel && titleCase(profile.experienceLevel)],
    ['Activity level', profile.activityLevel && titleCase(profile.activityLevel)],
    ['Diet', profile.dietaryPreference && titleCase(profile.dietaryPreference)],
    ['Height', profile.heightCm && `${profile.heightCm} cm`],
    ['Current weight', profile.currentWeightKg && `${profile.currentWeightKg} kg`],
    ['Target weight', profile.targetWeightKg && `${profile.targetWeightKg} kg`],
    ['Prefers', profile.preferredWorkoutTypes?.length && profile.preferredWorkoutTypes.map(titleCase).join(', ')],
  ].filter(([, v]) => v);
  if (!facts.length) return <p className="text-sm text-muted-foreground">No profile details shared.</p>;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
      {facts.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function ProClientDetailPage({ type }) {
  const { memberId } = useParams();
  const { timezone } = useAuth();
  const [assignOpen, setAssignOpen] = useState(false);
  const query = useApi(proKey(type, 'client', memberId), `${apiBase(type)}/clients/${memberId}`);
  const primaryLog = type === 'trainer' ? { value: 'workouts', label: 'Workouts', what: 'workout history', icon: Dumbbell } : { value: 'nutrition-logs', label: 'Food logs', what: 'nutrition logs', icon: UtensilsCrossed };

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to={`${appBase(type)}/clients`}>
          <ArrowLeft /> All clients
        </Link>
      </Button>
      <QueryState query={query} loading={<LoadingCards count={2} />}>
        {(c) => (
          <>
            <PageHeader
              title={
                <span className="flex items-center gap-3">
                  <Avatar src={c.profile?.avatar?.url} name={c.member?.name} className="size-10" />
                  {c.member?.name}
                </span>
              }
              description={`Client since ${formatDate(c.acceptedAt, timezone)}`}
              actions={
                <Button onClick={() => setAssignOpen(true)}>
                  <ClipboardPlus /> Assign {planNoun(type)}
                </Button>
              }
            />
            <div className="mb-4 flex flex-wrap gap-1.5">
              {c.scopes.length ? c.scopes.map((s) => <Badge key={s} tone="primary">{scopeLabel(s)}</Badge>) : <Badge tone="neutral">No data shared yet</Badge>}
            </div>
            <Tabs defaultValue="overview">
              <div className="scrollbar-thin overflow-x-auto">
                <TabsList>
                  <TabsTrigger value="overview">
                    <LayoutDashboard /> Overview
                  </TabsTrigger>
                  <TabsTrigger value="log">
                    <primaryLog.icon /> {primaryLog.label}
                  </TabsTrigger>
                  <TabsTrigger value="measurements">
                    <Scale /> Body
                  </TabsTrigger>
                  <TabsTrigger value="goals">
                    <Target /> Goals
                  </TabsTrigger>
                  <TabsTrigger value="all-plans">
                    <ClipboardList /> All plans
                  </TabsTrigger>
                  <TabsTrigger value="notes">
                    <StickyNote /> Notes
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="overview">
                {c.adherence && (
                  <Card className="mb-6">
                    <CardHeader>
                      <CardTitle icon={CheckCircle2}>This week</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="mb-3 text-sm text-muted-foreground">
                        {c.adherence.logged} {c.adherence.label}
                        {c.adherence.planned ? ` · plan asks for ${c.adherence.planned}` : ''}
                      </p>
                      <ol className="grid grid-cols-7 gap-1.5">
                        {c.adherence.days.map((day) => (
                          <li key={day.date} className="text-center">
                            <span className={`mx-auto block size-3 rounded-full ${day.logged ? 'bg-primary' : 'bg-elevated'}`} />
                            <span className="text-[10px] uppercase text-subtle">{formatDate(`${day.date}T12:00:00Z`, 'UTC', { weekday: 'narrow' })}</span>
                          </li>
                        ))}
                      </ol>
                    </CardContent>
                  </Card>
                )}
                <div className="grid gap-6 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle icon={UserRound}>Shared profile</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ProfileFacts profile={c.profile || {}} />
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle icon={ClipboardList}>Plans you assigned</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <AssignedPlans plans={c.plans} type={type} memberId={memberId} timezone={timezone} />
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
              <TabsContent value="log">
                <ScopedResource type={type} memberId={memberId} resource={primaryLog.value} what={primaryLog.what} empty="Nothing logged yet" emptyIcon={primaryLog.icon}>
                  {(items) => (type === 'trainer' ? <WorkoutList items={items} timezone={timezone} /> : <NutritionList items={items} timezone={timezone} />)}
                </ScopedResource>
              </TabsContent>
              <TabsContent value="measurements">
                <ScopedResource type={type} memberId={memberId} resource="measurements" what="weight or body measurements" empty="No measurements logged yet" emptyIcon={Scale}>
                  {(items) => <MeasurementView items={items} timezone={timezone} />}
                </ScopedResource>
              </TabsContent>
              <TabsContent value="goals">
                <ScopedResource type={type} memberId={memberId} resource="goals" what="fitness goals" empty="No goals set yet" emptyIcon={Target}>
                  {(items) => (
                    <Card className="space-y-5 p-5">
                      {items.map((g) => (
                        <GoalProgressRow key={g._id} goal={g} timeZone={timezone} />
                      ))}
                    </Card>
                  )}
                </ScopedResource>
              </TabsContent>
              <TabsContent value="all-plans">
                <ScopedResource type={type} memberId={memberId} resource="plans" what="assigned plans from other professionals" empty="No plans assigned yet" emptyIcon={ClipboardList}>
                  {(items) => (
                    <Card className="divide-y divide-border">
                      {items.map((p) => (
                        <div key={p._id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                          <div>
                            <p className="font-medium">{p.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {p.kind === 'workout' ? 'Workout' : 'Meal'} plan by {p.createdBy?.name} · {formatDate(p.startDate, timezone)}
                            </p>
                          </div>
                          <StatusBadge status={p.status} />
                        </div>
                      ))}
                    </Card>
                  )}
                </ScopedResource>
              </TabsContent>
              <TabsContent value="notes">
                <Notes connectionId={c.connectionId} canWrite={c.scopes.includes('notes:write')} timezone={timezone} />
              </TabsContent>
            </Tabs>
            <AssignDialog open={assignOpen} onOpenChange={setAssignOpen} type={type} memberId={memberId} />
          </>
        )}
      </QueryState>
    </>
  );
}
