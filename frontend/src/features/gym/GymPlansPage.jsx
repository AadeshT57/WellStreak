import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarDays, Check, ClipboardList, Pencil, Plus, Power, PowerOff, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Badge, Card, Checkbox, Input, Select, Textarea } from '@/components/ui/primitives';
import { EmptyState, PageHeader, QueryState } from '@/components/ui/states';
import { api } from '@/lib/api';
import { PLAN_DAYS, PLAN_TYPES } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { formatCurrency, titleCase } from '@/lib/utils';
import { TagInput } from './GymForm';
import { GymSelector, NoGym, useSelectedGym } from './useSelectedGym';

const schema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    description: z.string().max(1000).optional(),
    planType: z.string().min(1),
    durationDays: z.preprocess((v) => (v === '' || v == null ? undefined : Number(v)), z.number().int().min(1).max(1825).optional()),
    price: z.preprocess((v) => (v === '' ? undefined : Number(v)), z.number({ required_error: 'Price is required', invalid_type_error: 'Enter a price' }).min(0)),
    benefits: z.array(z.string()),
    facilitiesIncluded: z.array(z.string()),
    terms: z.string().max(3000).optional(),
    isActive: z.boolean(),
  })
  .refine((p) => p.planType !== 'custom' || p.durationDays, { message: 'Custom plans need a duration', path: ['durationDays'] });

function PlanDialog({ open, onOpenChange, plan, gymId }) {
  const editing = Boolean(plan);
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });
  useEffect(() => {
    if (open)
      reset({
        name: plan?.name || '',
        description: plan?.description || '',
        planType: plan?.planType || 'monthly',
        durationDays: plan?.durationDays ?? '',
        price: plan?.price ?? '',
        benefits: plan?.benefits || [],
        facilitiesIncluded: plan?.facilitiesIncluded || [],
        terms: plan?.terms || '',
        isActive: plan?.isActive ?? true,
      });
  }, [open, plan, reset]);
  const planType = watch('planType');

  const save = useAction((body) => (editing ? api.patch(`/gyms/${gymId}/plans/${plan._id}`, body) : api.post(`/gyms/${gymId}/plans`, body)), {
    invalidate: [['gym-plans', gymId], ['gym', gymId]],
    success: editing ? 'Plan updated' : 'Plan created',
    onSuccess: () => onOpenChange(false),
    onError: (err) => handleFormError(err, setError),
  });

  const submit = (v) =>
    save
      .mutateAsync({
        name: v.name,
        ...(v.description ? { description: v.description } : {}),
        planType: v.planType,
        ...(v.durationDays ? { durationDays: v.durationDays } : {}),
        price: v.price,
        benefits: v.benefits,
        facilitiesIncluded: v.facilitiesIncluded,
        ...(v.terms ? { terms: v.terms } : {}),
        isActive: v.isActive,
      })
      .catch(() => {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        wide
        title={editing ? 'Edit plan' : 'New membership plan'}
        description="Existing members keep the terms they signed up with; changes apply to new memberships and renewals."
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button type="submit" form="gym-plan-form" loading={isSubmitting}>
              {!isSubmitting && (editing ? <Save /> : <Plus />)} {editing ? 'Save plan' : 'Create plan'}
            </Button>
          </>
        }
      >
        <form id="gym-plan-form" onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Plan name" error={errors.name} required className="sm:col-span-2">
            {(p) => <Input placeholder="e.g. Monthly Unlimited" {...p} {...register('name')} />}
          </Field>
          <Field label="Billing period" error={errors.planType}>
            {(p) => <Select options={PLAN_TYPES} {...p} {...register('planType')} />}
          </Field>
          <Field label="Duration (days)" error={errors.durationDays} hint={planType !== 'custom' ? `Defaults to ${PLAN_DAYS[planType]} days` : 'Required for custom plans'}>
            {(p) => <Input type="number" min="1" placeholder={planType !== 'custom' ? String(PLAN_DAYS[planType]) : ''} {...p} {...register('durationDays')} />}
          </Field>
          <Field label="Price (INR)" error={errors.price} required>
            {(p) => <Input type="number" min="0" step="1" {...p} {...register('price')} />}
          </Field>
          <div className="flex items-end pb-2">
            <Controller control={control} name="isActive" render={({ field }) => <Checkbox id="plan-active" label="Active" description="Inactive plans are hidden from members" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />} />
          </div>
          <Field label="Description" className="sm:col-span-2">
            {(p) => <Textarea rows={2} {...p} {...register('description')} />}
          </Field>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Benefits</p>
            <Controller control={control} name="benefits" render={({ field }) => <TagInput value={field.value} onChange={field.onChange} placeholder="e.g. 2 PT sessions" />} />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Facilities included</p>
            <Controller control={control} name="facilitiesIncluded" render={({ field }) => <TagInput value={field.value} onChange={field.onChange} placeholder="e.g. Steam room" />} />
          </div>
          <Field label="Terms & conditions" className="sm:col-span-2">
            {(p) => <Textarea rows={3} {...p} {...register('terms')} />}
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function GymPlansPage() {
  const { gyms, gymId, setGymId } = useSelectedGym();
  const query = useApi(['gym-plans', gymId], gymId ? `/gyms/${gymId}/plans` : null);
  const toggle = useAction(({ id, isActive }) => api.patch(`/gyms/${gymId}/plans/${id}`, { isActive }), { invalidate: [['gym-plans', gymId]] });
  const [dialog, setDialog] = useState({ open: false, plan: null });
  if (!gymId) return <NoGym />;
  const add = (
    <Button onClick={() => setDialog({ open: true, plan: null })}>
      <Plus /> New plan
    </Button>
  );

  return (
    <>
      <PageHeader title="Membership plans" description="Monthly, quarterly, half-yearly, yearly or custom durations." actions={<><GymSelector gyms={gyms} gymId={gymId} setGymId={setGymId} />{add}</>} />
      <QueryState query={query} empty={<EmptyState icon={ClipboardList} title="No plans yet" description="Members can request to join without a plan, but published plans help them choose." action={add} />}>
        {(plans) => (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((p) => (
              <Card key={p._id} className={`flex flex-col p-5 ${p.isActive ? '' : 'opacity-60'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{p.name}</h3>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                      {titleCase(p.planType)} · {p.durationDays} days
                    </p>
                  </div>
                  <Badge tone={p.isActive ? 'success' : 'neutral'}>{p.isActive ? 'Active' : 'Inactive'}</Badge>
                </div>
                <p className="mt-3 text-2xl font-bold text-primary">{formatCurrency(p.price, p.currency)}</p>
                {p.description && <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>}
                {p.benefits?.length > 0 && (
                  <ul className="mt-3 flex-1 space-y-1 text-sm">
                    {p.benefits.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setDialog({ open: true, plan: p })}>
                    <Pencil /> Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ id: p._id, isActive: !p.isActive })} loading={toggle.isPending && toggle.variables?.id === p._id}>
                    {!(toggle.isPending && toggle.variables?.id === p._id) && (p.isActive ? <PowerOff /> : <Power />)} {p.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </QueryState>
      <PlanDialog open={dialog.open} plan={dialog.plan} gymId={gymId} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} />
    </>
  );
}
