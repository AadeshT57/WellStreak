import { zodResolver } from '@hookform/resolvers/zod';
import { Apple, Beef, CalendarDays, ChevronLeft, ChevronRight, Clock, Copy, Droplet, Flame, Pencil, Plus, Save, Star, Trash2, TrendingUp, Utensils, Wheat, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Card, CardContent, CardHeader, CardTitle, Input, Select, Textarea } from '@/components/ui/primitives';
import { EmptyState, PageHeader, QueryState, StatCard } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { MEAL_CATEGORIES } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { formatDate, formatNumber, titleCase, todayKey } from '@/lib/utils';
import { chartTooltip } from './chartTheme';
import { MealIcon } from './components';
import { MacroBars, WaterCounter } from './daily';
import { clearMeal, peekMeal } from './prefill';

const toNum = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? undefined : Number(v));
const MACROS = ['calories', 'proteinG', 'carbsG', 'fatsG'];

const schema = z.object({
  mealCategory: z.string().min(1, 'Choose a meal'),
  time: z.string().optional(),
  notes: z.string().max(1000).optional(),
  items: z
    .array(z.object({ name: z.string().trim().min(1, 'Food name is required').max(120), quantity: z.any(), unit: z.string().max(20).optional(), calories: z.any(), proteinG: z.any(), carbsG: z.any(), fatsG: z.any() }))
    .min(1, 'Add at least one food item'),
});

const emptyItem = { name: '', quantity: '', unit: 'g', calories: '', proteinG: '', carbsG: '', fatsG: '' };
const shiftDay = (day, n) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const localTime = (iso) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function MealDialog({ open, onOpenChange, log, day, draft }) {
  const editing = Boolean(log);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { mealCategory: '', time: '', notes: '', items: [emptyItem] } });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const items = watch('items') || [];
  const lastItemBlank = !String(items.at(-1)?.name || '').trim();
  const recent = useApi(['fitness', 'recent-foods'], '/fitness/recent-foods', { enabled: open && !log });
  const favorites = useApi(['fitness', 'favorites'], '/fitness/favorites', { enabled: open && !log });
  const saveFavorite = useAction((body) => api.post('/fitness/favorites', body), { invalidate: [['fitness', 'favorites']], success: 'Saved to favourites' });

  useEffect(() => {
    if (!open) return;
    reset(
      log
        ? {
            mealCategory: log.mealCategory,
            time: localTime(log.date),
            notes: log.notes || '',
            items: log.items.map((i) => Object.fromEntries(Object.keys(emptyItem).map((k) => [k, i[k] ?? '']))),
          }
        : { mealCategory: draft?.mealCategory || '', time: localTime(new Date().toISOString()), notes: '', items: draft?.items?.length ? draft.items : [emptyItem] },
    );
  }, [open, log, draft, reset]);

  const save = useAction((body) => (editing ? api.patch(`/fitness/nutrition-logs/${log._id}`, body) : api.post('/fitness/nutrition-logs', body)), {
    invalidate: [['fitness']],
    onSuccess: () => onOpenChange(false),
    onError: (err) => handleFormError(err, setError),
  });

  const submit = (v) =>
    save
      .mutateAsync({
        date: new Date(`${day}T${v.time || '12:00'}:00`).toISOString(),
        mealCategory: v.mealCategory,
        notes: v.notes || null,
        items: v.items.map((i) => {
          const out = { name: i.name, unit: i.unit || undefined };
          for (const k of ['quantity', ...MACROS]) if (toNum(i[k]) != null) out[k] = toNum(i[k]);
          return out;
        }),
      })
      .catch(() => {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        wide
        title={editing ? 'Edit meal' : 'Log a meal'}
        description={`For ${formatDate(`${day}T12:00:00`, undefined, { dateStyle: 'full' })}. Enter nutrition values where you know them.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button type="submit" form="meal-form" loading={isSubmitting}>
              {!isSubmitting && <Save />}
              {editing ? 'Save changes' : 'Save meal'}
            </Button>
          </>
        }
      >
        <form id="meal-form" onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Meal" error={errors.mealCategory} required>
              {(p) => <Select options={MEAL_CATEGORIES} placeholder="Select a meal" {...p} {...register('mealCategory')} />}
            </Field>
            <Field label="Time">{(p) => <Input type="time" {...p} {...register('time')} />}</Field>
          </div>

          {!editing && (
            <div className="space-y-2">
              {favorites.data?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {favorites.data.map((food) => (
                    <Button key={food._id} size="sm" variant="secondary" onClick={() => append({ ...emptyItem, ...Object.fromEntries(Object.keys(emptyItem).map((key) => [key, food[key] ?? ''])) })}>
                      <Star /> {food.name}
                    </Button>
                  ))}
                </div>
              )}
              {recent.data?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {recent.data.map((food) => (
                    <Button key={food.name} size="sm" variant="ghost" onClick={() => append({ ...emptyItem, ...Object.fromEntries(Object.keys(emptyItem).map((key) => [key, food[key] ?? ''])) })}>
                      {food.name}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Utensils className="size-4 text-muted-foreground" aria-hidden />
              Food items
            </h3>
            {errors.items?.message && <p className="text-xs text-danger">{errors.items.message}</p>}
            {fields.map((f, i) => (
              <div key={f.id} className="rounded-md border border-border p-3">
                <div className="flex gap-2">
                  <Input placeholder="Food (e.g. Oats with milk)" aria-label="Food name" aria-invalid={Boolean(errors.items?.[i]?.name)} {...register(`items.${i}.name`)} />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Save this food"
                    disabled={!String(items[i]?.name || '').trim()}
                    onClick={() => {
                      const item = items[i];
                      const body = { name: item.name.trim() };
                      for (const key of ['quantity', 'unit', ...MACROS]) if (item[key] !== '' && item[key] != null) body[key] = key === 'unit' ? item[key] : Number(item[key]);
                      saveFavorite.mutate(body);
                    }}
                  >
                    <Star />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(i)} disabled={fields.length === 1} aria-label="Remove item">
                    <X />
                  </Button>
                </div>
                {errors.items?.[i]?.name && <p className="mt-1 text-xs text-danger">{errors.items[i].name.message}</p>}
                <div className="mt-2 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-6">
                  <Input type="number" step="any" min="0" placeholder="Qty" aria-label="Quantity" {...register(`items.${i}.quantity`)} />
                  <Input placeholder="Unit" aria-label="Unit" {...register(`items.${i}.unit`)} />
                  <Input type="number" step="any" min="0" placeholder="kcal" aria-label="Calories" {...register(`items.${i}.calories`)} />
                  <Input type="number" step="any" min="0" placeholder="Protein g" aria-label="Protein grams" {...register(`items.${i}.proteinG`)} />
                  <Input type="number" step="any" min="0" placeholder="Carbs g" aria-label="Carbohydrate grams" {...register(`items.${i}.carbsG`)} />
                  <Input type="number" step="any" min="0" placeholder="Fats g" aria-label="Fat grams" {...register(`items.${i}.fatsG`)} />
                </div>
              </div>
            ))}
            <Button variant="secondary" size="sm" disabled={lastItemBlank} title={lastItemBlank ? 'Name the food above before adding another' : undefined} onClick={() => append({ ...emptyItem })}>
              <Plus /> Add food item
            </Button>
          </div>

          <Field label="Notes" error={errors.notes}>
            {(p) => <Textarea {...p} {...register('notes')} />}
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TrendChart() {
  const query = useApi(['fitness', 'nutrition-summary'], '/fitness/nutrition-logs/summary');
  return (
    <Card>
      <CardHeader>
        <CardTitle icon={TrendingUp}>Last 14 days</CardTitle>
      </CardHeader>
      <CardContent>
        <QueryState query={query} loading={<div className="h-56 animate-pulse rounded-md bg-elevated" />} empty={<p className="text-sm text-muted-foreground">Log meals to see your calorie trend.</p>}>
          {(data) => (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.map((d) => ({ ...d, label: d.date.slice(5) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--color-subtle)" fontSize={11} tickLine={false} axisLine={false} width={40} />
                  <Tooltip {...chartTooltip} formatter={(v) => [`${formatNumber(v)} kcal`, 'Calories']} />
                  <Bar dataKey="calories" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </QueryState>
      </CardContent>
    </Card>
  );
}

export default function NutritionPage() {
  const { timezone } = useAuth();
  const [params, setParams] = useSearchParams();
  const today = todayKey();
  const [day, setDay] = useState(today);
  const [dialog, setDialog] = useState({ open: params.get('new') === '1', log: null, draft: null });
  const [deleting, setDeleting] = useState(null);
  const opened = useRef(false);
  const plan = useApi(['fitness', 'plan', 'targets'], '/fitness/recommendations');
  const copyMeals = useAction(() => api.post('/fitness/nutrition-logs/copy-yesterday'), { invalidate: [['fitness']] });
  const range = useMemo(() => ({ from: new Date(`${day}T00:00:00`).toISOString(), to: new Date(`${day}T23:59:59.999`).toISOString(), limit: 50 }), [day]);
  const query = useApi(['fitness', 'nutrition-logs'], '/fitness/nutrition-logs', { params: range, paged: true });
  const remove = useAction((id) => api.delete(`/fitness/nutrition-logs/${id}`), { invalidate: [['fitness']] });

  const totals = useMemo(() => {
    const t = { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0 };
    for (const log of query.data?.items || []) for (const k of MACROS) t[k] += log.totals?.[k] || 0;
    return t;
  }, [query.data]);

  useEffect(() => {
    if (opened.current) return;
    const staged = peekMeal();
    if (!staged) return;
    opened.current = true;
    setDialog({ open: true, log: null, draft: staged });
  }, []);

  const newButton = (
    <Button onClick={() => setDialog({ open: true, log: null, draft: null })}>
      <Plus /> Log meal
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Nutrition"
        description="Log what you eat. Targets come from your active goal and stay general wellness guidance."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => copyMeals.mutate()} loading={copyMeals.isPending}>
              {!copyMeals.isPending && <Copy />} Same as yesterday
            </Button>
            {newButton}
          </div>
        }
      />
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle icon={Flame}>Against your plan</CardTitle>
          </CardHeader>
          <CardContent>
            <MacroBars eaten={totals} targets={plan.data?.available ? plan.data.targets : null} />
          </CardContent>
        </Card>
        <WaterCounter />
      </div>

      <div className="mb-4 flex items-center gap-2">
        <Button variant="secondary" size="icon" onClick={() => setDay((d) => shiftDay(d, -1))} aria-label="Previous day">
          <ChevronLeft />
        </Button>
        <Input type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} className="w-44" aria-label="Day" />
        <Button variant="secondary" size="icon" onClick={() => setDay((d) => shiftDay(d, 1))} disabled={day >= today} aria-label="Next day">
          <ChevronRight />
        </Button>
        {day !== today && (
          <Button variant="ghost" size="sm" onClick={() => setDay(today)}>
            <CalendarDays /> Today
          </Button>
        )}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard accent icon={Flame} label="Calories" value={formatNumber(totals.calories)} hint="kcal" />
        <StatCard icon={Beef} label="Protein" value={`${formatNumber(totals.proteinG)} g`} />
        <StatCard icon={Wheat} label="Carbs" value={`${formatNumber(totals.carbsG)} g`} />
        <StatCard icon={Droplet} label="Fats" value={`${formatNumber(totals.fatsG)} g`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <QueryState query={query} empty={<EmptyState icon={Apple} title="No meals logged for this day" description="Add breakfast, lunch, dinner or snacks with as much detail as you like." action={newButton} />}>
            {({ items }) => (
              <div className="space-y-3">
                {items.map((log) => (
                  <Card key={log._id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-2 font-semibold">
                          <MealIcon category={log.mealCategory} className="size-4 text-primary" />
                          {titleCase(log.mealCategory)}
                        </h3>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="size-3.5 shrink-0" aria-hidden />
                          {formatDate(log.date, timezone, { timeStyle: 'short' })} · {formatNumber(log.totals?.calories)} kcal · P {formatNumber(log.totals?.proteinG)}g · C {formatNumber(log.totals?.carbsG)}g · F {formatNumber(log.totals?.fatsG)}g
                        </p>
                      </div>
                      <div className="flex">
                        <Button variant="ghost" size="icon-sm" onClick={() => setDialog({ open: true, log, draft: null })} aria-label="Edit meal">
                          <Pencil />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(log)} aria-label="Delete meal">
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                    <ul className="mt-2 space-y-1 text-sm">
                      {log.items.map((it, i) => (
                        <li key={i} className="flex justify-between gap-2">
                          <span className="truncate">
                            {it.name}
                            {it.quantity != null && <span className="text-subtle"> · {it.quantity} {it.unit}</span>}
                          </span>
                          {it.calories != null && <span className="shrink-0 text-muted-foreground">{formatNumber(it.calories)} kcal</span>}
                        </li>
                      ))}
                    </ul>
                    {log.notes && <p className="mt-2 text-xs text-muted-foreground">{log.notes}</p>}
                  </Card>
                ))}
              </div>
            )}
          </QueryState>
        </div>
        <div className="lg:col-span-2">
          <TrendChart />
        </div>
      </div>

      <MealDialog
        open={dialog.open}
        log={dialog.log}
        draft={dialog.draft}
        day={day}
        onOpenChange={(o) => {
          if (!o) clearMeal();
          setDialog((d) => ({ ...d, open: o }));
          if (!o && params.get('new')) setParams({}, { replace: true });
        }}
      />
      <ConfirmDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)} title="Delete this meal?" confirmLabel="Delete" confirmIcon={Trash2} destructive onConfirm={() => remove.mutateAsync(deleting._id)} />
    </>
  );
}
