import { Dumbbell, Plus, Save, Trash2, UtensilsCrossed, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { handleFormError } from '@/components/ui/form';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Card, Input, Select, Textarea } from '@/components/ui/primitives';
import { api } from '@/lib/api';
import { MEAL_CATEGORIES } from '@/lib/constants';
import { useAction } from '@/lib/hooks';
import { ExercisePicker } from '../member/ExercisePicker';
import { apiBase, proKey } from './shared';

const DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: String(d), label: `Day ${d}` }));
const num = (v) => (v === '' || v == null ? undefined : Number(v));
const str = (v) => (v?.trim() ? v.trim() : undefined);
const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

function Labeled({ label, children, className }) {
  return (
    <label className={`block space-y-1 text-sm ${className || ''}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/* ----------------------------- Workout plan ----------------------------- */
const emptyWorkout = () => ({ name: '', description: '', durationWeeks: '4', frequencyPerWeek: '3', exercises: [], notes: '' });

function workoutFromPlan(p) {
  return {
    name: p.name,
    description: p.description || '',
    durationWeeks: String(p.durationWeeks),
    frequencyPerWeek: String(p.frequencyPerWeek),
    exercises: p.exercises.map((e) => ({ exercise: e.exercise, name: e.name, day: String(e.day || 1), sets: e.sets ?? '', reps: e.reps || '', restSeconds: e.restSeconds ?? '', instructions: e.instructions || '' })),
    notes: p.notes || '',
  };
}

function workoutPayload(f) {
  return compact({
    name: f.name.trim(),
    description: str(f.description),
    durationWeeks: num(f.durationWeeks),
    frequencyPerWeek: num(f.frequencyPerWeek),
    exercises: f.exercises.map((e) => compact({ exercise: e.exercise || undefined, name: e.name.trim(), day: num(e.day) || 1, sets: num(e.sets), reps: str(e.reps), restSeconds: num(e.restSeconds), instructions: str(e.instructions) })),
    notes: str(f.notes),
  });
}

function WorkoutFields({ form, setForm }) {
  const [day, setDay] = useState('1');
  const setEx = (i, patch) => setForm((f) => ({ ...f, exercises: f.exercises.map((e, idx) => (idx === i ? { ...e, ...patch } : e)) }));
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Labeled label="Duration (weeks)">
          <Input type="number" min="1" max="52" value={form.durationWeeks} onChange={(e) => setForm({ ...form, durationWeeks: e.target.value })} required />
        </Labeled>
        <Labeled label="Sessions per week">
          <Input type="number" min="1" max="7" value={form.frequencyPerWeek} onChange={(e) => setForm({ ...form, frequencyPerWeek: e.target.value })} required />
        </Labeled>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Dumbbell className="size-4 text-muted-foreground" aria-hidden />
            Exercises
          </p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            Add to
            <Select className="h-8 w-24 text-xs" value={day} onChange={(e) => setDay(e.target.value)} options={DAY_OPTIONS} aria-label="Day for new exercise" />
          </div>
        </div>
        <ExercisePicker onPick={(ex) => setForm((f) => ({ ...f, exercises: [...f.exercises, { exercise: ex._id, name: ex.name, day, sets: '3', reps: '10', restSeconds: '60', instructions: '' }] }))} />
        {form.exercises.length === 0 && <p className="text-sm text-muted-foreground">Pick exercises from the library above.</p>}
        <div className="space-y-2">
          {form.exercises.map((e, i) => (
            <Card key={i} className="space-y-2 p-3">
              <div className="flex items-center gap-2">
                <p className="flex-1 truncate font-medium">{e.name}</p>
                <Button size="icon-sm" variant="ghost" aria-label={`Remove ${e.name}`} onClick={() => setForm((f) => ({ ...f, exercises: f.exercises.filter((_, idx) => idx !== i) }))}>
                  <Trash2 />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Labeled label="Day">
                  <Select value={e.day} onChange={(ev) => setEx(i, { day: ev.target.value })} options={DAY_OPTIONS} />
                </Labeled>
                <Labeled label="Sets">
                  <Input type="number" min="1" max="50" value={e.sets} onChange={(ev) => setEx(i, { sets: ev.target.value })} />
                </Labeled>
                <Labeled label="Reps">
                  <Input value={e.reps} maxLength={30} placeholder="8-12" onChange={(ev) => setEx(i, { reps: ev.target.value })} />
                </Labeled>
                <Labeled label="Rest (s)">
                  <Input type="number" min="0" max="1800" value={e.restSeconds} onChange={(ev) => setEx(i, { restSeconds: ev.target.value })} />
                </Labeled>
              </div>
              <Input value={e.instructions} maxLength={1000} placeholder="Instructions / cues (optional)" onChange={(ev) => setEx(i, { instructions: ev.target.value })} aria-label="Instructions" />
            </Card>
          ))}
        </div>
      </div>
      <Labeled label="Coach notes">
        <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} />
      </Labeled>
    </>
  );
}

/* ------------------------------- Meal plan ------------------------------- */
const emptyItem = () => ({ name: '', quantity: '', unit: '', calories: '', proteinG: '', carbsG: '', fatsG: '' });
const emptyMeal = (category = 'breakfast') => ({ category, items: [emptyItem()], instructions: '' });
const emptyMealPlan = () => ({ name: '', description: '', durationDays: '7', meals: [emptyMeal()], instructions: '', dietaryNotes: '' });

function mealFromPlan(p) {
  const s = (v) => (v == null ? '' : String(v));
  return {
    name: p.name,
    description: p.description || '',
    durationDays: String(p.durationDays),
    meals: p.meals.map((m) => ({ category: m.category, instructions: m.instructions || '', items: m.items.map((it) => ({ name: it.name, quantity: s(it.quantity), unit: it.unit || '', calories: s(it.calories), proteinG: s(it.proteinG), carbsG: s(it.carbsG), fatsG: s(it.fatsG) })) })),
    instructions: p.instructions || '',
    dietaryNotes: p.dietaryNotes || '',
  };
}

function mealPayload(f) {
  return compact({
    name: f.name.trim(),
    description: str(f.description),
    durationDays: num(f.durationDays),
    meals: f.meals
      .map((m) => compact({ category: m.category, instructions: str(m.instructions), items: m.items.filter((it) => it.name.trim()).map((it) => compact({ name: it.name.trim(), quantity: num(it.quantity), unit: str(it.unit), calories: num(it.calories), proteinG: num(it.proteinG), carbsG: num(it.carbsG), fatsG: num(it.fatsG) })) }))
      .filter((m) => m.items.length),
    instructions: str(f.instructions),
    dietaryNotes: str(f.dietaryNotes),
  });
}

const named = (it) => Boolean(it?.name?.trim());

function MealFields({ form, setForm }) {
  const setMeal = (mi, patch) => setForm((f) => ({ ...f, meals: f.meals.map((m, i) => (i === mi ? { ...m, ...patch } : m)) }));
  const setItem = (mi, ii, patch) => setMeal(mi, { items: form.meals[mi].items.map((it, i) => (i === ii ? { ...it, ...patch } : it)) });
  const lastMealBlank = !form.meals.at(-1)?.items.some(named);
  return (
    <>
      <Labeled label="Duration (days)" className="sm:w-48">
        <Input type="number" min="1" max="365" value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: e.target.value })} required />
      </Labeled>
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <UtensilsCrossed className="size-4 text-muted-foreground" aria-hidden />
          Daily meals
        </p>
        {form.meals.map((m, mi) => (
          <Card key={mi} className="space-y-3 p-3">
            <div className="flex items-center gap-2">
              <Select className="h-9 flex-1" value={m.category} onChange={(e) => setMeal(mi, { category: e.target.value })} options={MEAL_CATEGORIES} aria-label="Meal category" />
              <Button size="icon-sm" variant="ghost" aria-label="Remove meal" disabled={form.meals.length === 1} onClick={() => setForm((f) => ({ ...f, meals: f.meals.filter((_, i) => i !== mi) }))}>
                <Trash2 />
              </Button>
            </div>
            {m.items.map((it, ii) => (
              <div key={ii} className="grid grid-cols-6 gap-2 rounded-md bg-background p-2 sm:grid-cols-12">
                <Input className="col-span-5 sm:col-span-4" value={it.name} placeholder="Food item" maxLength={120} onChange={(e) => setItem(mi, ii, { name: e.target.value })} aria-label="Food item" />
                <Input className="col-span-2 sm:col-span-1" type="number" min="0" value={it.quantity} placeholder="Qty" onChange={(e) => setItem(mi, ii, { quantity: e.target.value })} aria-label="Quantity" />
                <Input className="col-span-2 sm:col-span-1" value={it.unit} placeholder="Unit" maxLength={20} onChange={(e) => setItem(mi, ii, { unit: e.target.value })} aria-label="Unit" />
                <Input className="col-span-2 sm:col-span-2" type="number" min="0" value={it.calories} placeholder="kcal" onChange={(e) => setItem(mi, ii, { calories: e.target.value })} aria-label="Calories" />
                <Input className="col-span-2 sm:col-span-1" type="number" min="0" value={it.proteinG} placeholder="P g" onChange={(e) => setItem(mi, ii, { proteinG: e.target.value })} aria-label="Protein grams" />
                <Input className="col-span-2 sm:col-span-1" type="number" min="0" value={it.carbsG} placeholder="C g" onChange={(e) => setItem(mi, ii, { carbsG: e.target.value })} aria-label="Carbohydrate grams" />
                <Input className="col-span-2 sm:col-span-1" type="number" min="0" value={it.fatsG} placeholder="F g" onChange={(e) => setItem(mi, ii, { fatsG: e.target.value })} aria-label="Fat grams" />
                <Button className="col-span-1 col-start-6 row-start-1 self-center justify-self-center sm:col-start-auto sm:row-start-auto" size="icon-sm" variant="ghost" aria-label="Remove item" disabled={m.items.length === 1} onClick={() => setMeal(mi, { items: m.items.filter((_, i) => i !== ii) })}>
                  <Trash2 />
                </Button>
              </div>
            ))}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button size="sm" variant="ghost" disabled={!named(m.items.at(-1))} title={named(m.items.at(-1)) ? undefined : 'Name this food before adding another'} onClick={() => setMeal(mi, { items: [...m.items, emptyItem()] })}>
                <Plus /> Add item
              </Button>
              <Input className="flex-1" value={m.instructions} placeholder="Meal instructions (optional)" maxLength={1000} onChange={(e) => setMeal(mi, { instructions: e.target.value })} aria-label="Meal instructions" />
            </div>
          </Card>
        ))}
        <Button size="sm" variant="secondary" disabled={lastMealBlank} title={lastMealBlank ? 'Add a food to this meal before adding another' : undefined} onClick={() => setForm((f) => ({ ...f, meals: [...f.meals, emptyMeal(MEAL_CATEGORIES[Math.min(f.meals.length, MEAL_CATEGORIES.length - 1)].value)] }))}>
          <Plus /> Add meal
        </Button>
      </div>
      <Labeled label="General instructions">
        <Textarea rows={2} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} maxLength={2000} />
      </Labeled>
      <Labeled label="Dietary notes">
        <Textarea rows={2} value={form.dietaryNotes} onChange={(e) => setForm({ ...form, dietaryNotes: e.target.value })} maxLength={2000} placeholder="e.g. vegetarian, avoid peanuts" />
      </Labeled>
      <p className="text-xs text-subtle">Meal plans are general wellness guidance and must not be presented as medical treatment.</p>
    </>
  );
}

/** Create/edit dialog for a plan template. */
export function PlanBuilderDialog({ type, open, onOpenChange, plan }) {
  const isWorkout = type === 'trainer';
  const [form, setForm] = useState(null);
  useEffect(() => {
    if (open) setForm(plan ? (isWorkout ? workoutFromPlan(plan) : mealFromPlan(plan)) : isWorkout ? emptyWorkout() : emptyMealPlan());
  }, [open, plan, isWorkout]);

  const save = useAction((body) => (plan ? api.patch(`${apiBase(type)}/plans/${plan._id}`, body) : api.post(`${apiBase(type)}/plans`, body)), {
    invalidate: [proKey(type, 'plans')],
    onSuccess: () => onOpenChange(false),
    onError: (err) => handleFormError(err),
  });

  const submit = (e) => {
    e.preventDefault();
    const body = isWorkout ? workoutPayload(form) : mealPayload(form);
    if (isWorkout && !body.exercises.length) return handleFormError({ response: { data: { message: 'Add at least one exercise' } } });
    if (!isWorkout && !body.meals.length) return handleFormError({ response: { data: { message: 'Add at least one meal with a food item' } } });
    save.mutate(body);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        wide
        title={plan ? 'Edit plan template' : `New ${isWorkout ? 'workout' : 'meal'} plan`}
        description="Templates live in your library. Assigning a template gives the client their own copy."
        footer={
          form && (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                <X /> Cancel
              </Button>
              <Button type="submit" form="plan-template-form" loading={save.isPending}>
                {!save.isPending && (plan ? <Save /> : <Plus />)}
                {plan ? 'Save changes' : 'Create plan'}
              </Button>
            </>
          )
        }
      >
        {form && (
          <form id="plan-template-form" className="space-y-4" onSubmit={submit}>
            <Labeled label="Plan name">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} minLength={2} maxLength={120} required placeholder={isWorkout ? 'e.g. Beginner full body' : 'e.g. High-protein vegetarian'} />
            </Labeled>
            <Labeled label="Description">
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={2000} />
            </Labeled>
            {isWorkout ? <WorkoutFields form={form} setForm={setForm} /> : <MealFields form={form} setForm={setForm} />}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
