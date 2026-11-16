import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDownRight, ArrowUpRight, BarChart3, Dumbbell, History, LineChart as LineIcon, Minus, Pencil, PieChart as PieChartIcon, Plus, Ruler, Save, Scale, Trash2, TrendingUp, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Dialog, DialogContent, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Card, CardContent, CardHeader, CardTitle, Input, Select, Textarea } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { dayToISO, isoToDay, useAction, useApi } from '@/lib/hooks';
import { cn, formatDate, formatNumber, titleCase, todayKey } from '@/lib/utils';
import { CHART_COLORS, chartTooltip } from './chartTheme';
import { StreakCard } from './StreakCard';

const FIELDS = [
  { key: 'weightKg', label: 'Weight', unit: 'kg', min: 20, max: 400 },
  { key: 'bodyFatPct', label: 'Body fat', unit: '%', min: 1, max: 75 },
  { key: 'waistCm', label: 'Waist', unit: 'cm', min: 20, max: 300 },
  { key: 'chestCm', label: 'Chest', unit: 'cm', min: 20, max: 300 },
  { key: 'hipCm', label: 'Hip', unit: 'cm', min: 20, max: 300 },
  { key: 'armCm', label: 'Arm', unit: 'cm', min: 5, max: 100 },
  { key: 'thighCm', label: 'Thigh', unit: 'cm', min: 10, max: 150 },
];

const optNum = (min, max) => z.preprocess((v) => (v === '' || v == null ? undefined : Number(v)), z.number({ invalid_type_error: 'Enter a number' }).min(min, `Min ${min}`).max(max, `Max ${max}`).optional());
const schema = z
  .object({ date: z.string().min(1, 'Choose a date'), notes: z.string().max(500).optional(), ...Object.fromEntries(FIELDS.map((f) => [f.key, optNum(f.min, f.max)])) })
  .refine((v) => FIELDS.some((f) => v[f.key] != null), { message: 'Record at least one measurement', path: ['weightKg'] });

function MeasurementDialog({ open, onOpenChange, entry }) {
  const { timezone } = useAuth();
  const editing = Boolean(entry);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });
  useEffect(() => {
    if (open) reset({ date: entry ? isoToDay(entry.date, timezone) : todayKey(timezone), notes: entry?.notes || '', ...Object.fromEntries(FIELDS.map((f) => [f.key, entry?.[f.key] ?? ''])) });
  }, [open, entry, reset, timezone]);

  const save = useAction((body) => (editing ? api.patch(`/fitness/measurements/${entry._id}`, body) : api.post('/fitness/measurements', body)), {
    invalidate: [['fitness']],
    onSuccess: () => onOpenChange(false),
    onError: (err) => handleFormError(err, setError),
  });

  const submit = (v) =>
    save.mutateAsync({ date: dayToISO(v.date), notes: v.notes || null, ...Object.fromEntries(FIELDS.map((f) => [f.key, v[f.key] ?? null])) }).catch(() => {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={editing ? 'Edit entry' : 'Record measurements'}
        description="Fill in whatever you measured. Values are for personal tracking only and are not a clinical assessment."
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button type="submit" form="measurement-form" loading={isSubmitting}>
              {!isSubmitting && <Save />} Save
            </Button>
          </>
        }
      >
        <form id="measurement-form" onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
          <Field label="Date" error={errors.date} required>
            {(p) => <Input type="date" max={todayKey(timezone)} {...p} {...register('date')} />}
          </Field>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {FIELDS.map((f) => (
              <Field key={f.key} label={`${f.label} (${f.unit})`} error={errors[f.key]}>
                {(p) => <Input type="number" step="0.1" inputMode="decimal" {...p} {...register(f.key)} />}
              </Field>
            ))}
          </div>
          <Field label="Notes">{(p) => <Textarea rows={2} {...p} {...register('notes')} />}</Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Delta({ value, unit, lowerIsBetter = true }) {
  if (value == null || Number.isNaN(value)) return <span className="text-subtle">—</span>;
  if (Math.abs(value) < 0.05)
    return (
      <span className="inline-flex items-center gap-0.5 text-muted-foreground">
        <Minus className="size-3.5" aria-hidden /> 0 {unit}
      </span>
    );
  const good = lowerIsBetter ? value < 0 : value > 0;
  const Icon = value < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5', good ? 'text-success' : 'text-warning')}>
      <Icon className="size-3.5" aria-hidden />
      {value > 0 ? '+' : ''}
      {formatNumber(value, 1)} {unit}
    </span>
  );
}

function MeasurementsTab() {
  const { timezone, profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const [metric, setMetric] = useState('weightKg');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState({ open: params.get('new') === '1', entry: null });
  const [deleting, setDeleting] = useState(null);
  const series = useApi(['fitness', 'measurements', 'series'], '/fitness/measurements/series');
  const list = useApi(['fitness', 'measurements'], '/fitness/measurements', { params: { page, limit: 10 }, paged: true, placeholderData: (p) => p });
  const remove = useAction((id) => api.delete(`/fitness/measurements/${id}`), { invalidate: [['fitness']] });

  const field = FIELDS.find((f) => f.key === metric);
  const chartData = useMemo(() => (series.data || []).filter((m) => m[metric] != null).map((m) => ({ date: formatDate(m.date, timezone, { day: 'numeric', month: 'short' }), value: m[metric] })), [series.data, metric, timezone]);

  const comparison = useMemo(() => {
    const data = series.data || [];
    return FIELDS.map((f) => {
      const points = data.filter((m) => m[f.key] != null);
      if (!points.length) return null;
      const first = points[0];
      const last = points[points.length - 1];
      return { ...f, first: first[f.key], last: last[f.key], firstDate: first.date, delta: last[f.key] - first[f.key] };
    }).filter(Boolean);
  }, [series.data]);

  const goalUp = profile?.fitnessGoal === 'muscle_gain';
  const newButton = (
    <Button onClick={() => setDialog({ open: true, entry: null })}>
      <Plus /> Record
    </Button>
  );

  return (
    <div className="space-y-6">
      <QueryState query={series} loading={<div className="h-72 animate-pulse rounded-lg bg-elevated" />} empty={<EmptyState icon={Ruler} title="No measurements yet" description="Record your weight or body measurements to see trends and comparisons." action={newButton} />}>
        {() => (
          <>
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle icon={metric === 'weightKg' ? Scale : Ruler}>{field.label} trend</CardTitle>
                <div className="flex gap-2">
                  <Select className="h-9 w-36" value={metric} onChange={(e) => setMetric(e.target.value)} options={FIELDS.map((f) => ({ value: f.key, label: f.label }))} aria-label="Metric" />
                  {newButton}
                </div>
              </CardHeader>
              <CardContent>
                {chartData.length ? (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                        <XAxis dataKey="date" stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} minTickGap={20} />
                        <YAxis stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} width={40} domain={['auto', 'auto']} />
                        <Tooltip {...chartTooltip} formatter={(v) => [`${v} ${field.unit}`, field.label]} />
                        <Line type="monotone" dataKey="value" stroke="var(--color-primary)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--color-primary)' }} activeDot={{ r: 5 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="py-10 text-center text-sm text-muted-foreground">No {field.label.toLowerCase()} entries yet.</p>
                )}
              </CardContent>
            </Card>

            {comparison.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle icon={TrendingUp}>Since you started</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {comparison.map((c) => (
                    <div key={c.key} className="rounded-md bg-background p-3">
                      <p className="text-xs text-muted-foreground">{c.label}</p>
                      <p className="text-lg font-bold">
                        {formatNumber(c.last, 1)} <span className="text-xs font-normal text-muted-foreground">{c.unit}</span>
                      </p>
                      <p className="text-xs">
                        <Delta value={c.delta} unit={c.unit} lowerIsBetter={!(goalUp && ['weightKg', 'armCm', 'chestCm', 'thighCm'].includes(c.key))} />
                      </p>
                      <p className="mt-0.5 text-[11px] text-subtle">from {formatDate(c.firstDate, timezone)}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </QueryState>

      <Card>
        <CardHeader>
          <CardTitle icon={History}>History</CardTitle>
        </CardHeader>
        <CardContent>
          <QueryState query={list} empty={<p className="text-sm text-muted-foreground">No entries yet.</p>}>
            {({ items, meta }) => (
              <>
                <div className="scrollbar-thin overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Date</th>
                        {FIELDS.map((f) => (
                          <th key={f.key} className="px-2 py-2 font-medium">
                            {f.label}
                          </th>
                        ))}
                        <th className="py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((m) => (
                        <tr key={m._id} className="border-b border-border/60">
                          <td className="py-2 pr-3 whitespace-nowrap">{formatDate(m.date, timezone)}</td>
                          {FIELDS.map((f) => (
                            <td key={f.key} className="px-2 py-2 text-muted-foreground">
                              {m[f.key] != null ? `${m[f.key]}${f.unit === '%' ? '%' : ''}` : '—'}
                            </td>
                          ))}
                          <td className="py-2 text-right whitespace-nowrap">
                            <Button variant="ghost" size="icon-sm" onClick={() => setDialog({ open: true, entry: m })} aria-label="Edit entry">
                              <Pencil />
                            </Button>
                            <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(m)} aria-label="Delete entry">
                              <Trash2 />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination meta={meta} onPage={setPage} />
              </>
            )}
          </QueryState>
        </CardContent>
      </Card>

      <MeasurementDialog
        open={dialog.open}
        entry={dialog.entry}
        onOpenChange={(o) => {
          setDialog((d) => ({ ...d, open: o }));
          if (!o && params.get('new')) setParams({}, { replace: true });
        }}
      />
      <ConfirmDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)} title="Delete this entry?" confirmLabel="Delete" confirmIcon={Trash2} destructive onConfirm={() => remove.mutateAsync(deleting._id)} />
    </div>
  );
}

function TrainingTab() {
  const [weeks, setWeeks] = useState(8);
  const query = useApi(['fitness', 'workout-stats'], '/fitness/workouts/stats', { params: { weeks } });
  return (
    <div className="space-y-6">
      <Select className="w-40" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} options={[4, 8, 12, 26].map((w) => ({ value: w, label: `Last ${w} weeks` }))} aria-label="Range" />
      <QueryState query={query} isEmpty={(d) => !d.weekly.length} loading={<div className="h-72 animate-pulse rounded-lg bg-elevated" />} empty={<EmptyState icon={LineIcon} title="No workouts in this period" description="Log workouts to see weekly frequency, minutes and training volume." />}>
        {(d) => (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle icon={BarChart3}>Workouts & minutes per week</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.weekly.map((w) => ({ ...w, label: w.week.split('-')[1] }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="label" stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis yAxisId="l" stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
                    <YAxis yAxisId="r" orientation="right" stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} width={40} />
                    <Tooltip {...chartTooltip} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar yAxisId="l" dataKey="workouts" name="Workouts" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="r" dataKey="minutes" name="Minutes" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle icon={PieChartIcon}>By category</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={d.byCategory.map((c) => ({ ...c, name: titleCase(c.category) }))} dataKey="count" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2} stroke="none">
                      {d.byCategory.map((c, i) => (
                        <Cell key={c.category} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip {...chartTooltip} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle icon={Dumbbell}>Training volume (reps × kg)</CardTitle>
              </CardHeader>
              <CardContent className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={d.weekly.map((w) => ({ ...w, label: w.week.split('-')[1] }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="label" stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} width={50} />
                    <Tooltip {...chartTooltip} formatter={(v) => [`${formatNumber(v)} kg`, 'Volume']} />
                    <Line type="monotone" dataKey="volumeKg" stroke="var(--color-primary)" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        )}
      </QueryState>
    </div>
  );
}

export default function ProgressPage() {
  return (
    <>
      <PageHeader title="Progress" description="Your body measurements and training trends over time." />
      <StreakCard className="mb-6" />
      <Tabs defaultValue="body">
        <TabsList>
          <TabsTrigger value="body">
            <Ruler /> Body
          </TabsTrigger>
          <TabsTrigger value="training">
            <Dumbbell /> Training
          </TabsTrigger>
        </TabsList>
        <TabsContent value="body">
          <MeasurementsTab />
        </TabsContent>
        <TabsContent value="training">
          <TrainingTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
