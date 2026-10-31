import { ClipboardList, Eye, History, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Card } from '@/components/ui/primitives';
import { EmptyState, PageHeader, QueryState } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { relativeTime } from '@/lib/utils';
import { MealPlanView, WorkoutPlanView } from '../member/PlanDetailPage';
import { PlanBuilderDialog } from './PlanBuilder';
import { apiBase, proKey } from './shared';

export default function ProPlansPage({ type }) {
  const isWorkout = type === 'trainer';
  const query = useApi(proKey(type, 'plans'), `${apiBase(type)}/plans`);
  const [builder, setBuilder] = useState({ open: false, plan: null });
  const [preview, setPreview] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const remove = useAction((id) => api.delete(`${apiBase(type)}/plans/${id}`), { invalidate: [proKey(type, 'plans')] });
  const add = (
    <Button onClick={() => setBuilder({ open: true, plan: null })}>
      <Plus /> New plan
    </Button>
  );

  return (
    <>
      <PageHeader title={isWorkout ? 'Workout plans' : 'Meal plans'} description="Reusable templates you can assign to any client." actions={add} />
      <QueryState query={query} empty={<EmptyState icon={ClipboardList} title="Your library is empty" description={`Build a ${isWorkout ? 'workout' : 'meal'} plan once and assign it to as many clients as you like.`} action={add} />}>
        {(plans) => (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((p) => (
              <Card key={p._id} className="flex flex-col p-5">
                <h3 className="font-semibold">{p.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isWorkout ? `${p.durationWeeks} weeks · ${p.frequencyPerWeek}×/week · ${p.exercises.length} exercises` : `${p.durationDays} days · ${p.meals.length} meals/day`}
                </p>
                {p.description && <p className="mt-2 line-clamp-3 flex-1 text-sm text-muted-foreground">{p.description}</p>}
                <p className="mt-3 flex items-center gap-1.5 text-xs text-subtle">
                  <History className="size-3.5" aria-hidden />
                  Updated {relativeTime(p.updatedAt)}
                </p>
                <div className="mt-3 flex gap-1">
                  <Button size="sm" variant="secondary" onClick={() => setPreview(p)}>
                    <Eye /> View
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setBuilder({ open: true, plan: p })}>
                    <Pencil /> Edit
                  </Button>
                  <Button size="sm" variant="ghost" className="ml-auto" aria-label={`Delete ${p.name}`} onClick={() => setToDelete(p)}>
                    <Trash2 />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </QueryState>
      <PlanBuilderDialog type={type} open={builder.open} plan={builder.plan} onOpenChange={(o) => setBuilder((b) => ({ ...b, open: o }))} />
      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        {preview && (
          <DialogContent wide title={preview.name}>
            {isWorkout ? <WorkoutPlanView plan={preview} /> : <MealPlanView plan={preview} />}
          </DialogContent>
        )}
      </Dialog>
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete “${toDelete?.name}”?`}
        description="Clients who were already assigned this plan keep their copy."
        confirmLabel="Delete"
        confirmIcon={Trash2}
        destructive
        onConfirm={() => remove.mutateAsync(toDelete._id)}
      />
    </>
  );
}
