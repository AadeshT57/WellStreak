import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, CheckCircle2, Clock, MapPin, Save, X } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Card, CardContent, CardHeader, CardTitle, Checkbox, Input, Select, Textarea } from '@/components/ui/primitives';
import { DAYS, TIMEZONES } from '@/lib/constants';
import { browserTimeZone } from '@/lib/utils';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
const schema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  description: z.string().max(3000).optional(),
  address: z.object({
    line1: z.string().trim().min(3, 'Street address is required').max(200),
    line2: z.string().max(200).optional(),
    city: z.string().trim().min(2, 'City is required').max(80),
    state: z.string().trim().min(2, 'State is required').max(80),
    postalCode: z.string().trim().min(3, 'Postal code is required').max(12),
  }),
  contactPhone: z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Enter a valid phone number'),
  email: z.string().trim().email('Enter a valid email'),
  timezone: z.string().min(1),
  lat: z.string().optional(),
  lng: z.string().optional(),
  operatingHours: z.array(z.object({ day: z.number(), closed: z.boolean(), open: z.string(), close: z.string() })).superRefine((hours, ctx) => {
    hours.forEach((h, i) => {
      if (h.closed) return;
      if (!time.safeParse(h.open).success || !time.safeParse(h.close).success) ctx.addIssue({ code: 'custom', path: [i, 'open'], message: 'Set open and close times' });
    });
  }),
  facilities: z.array(z.string()),
  workoutCategories: z.array(z.string()),
});

function TagInput({ value, onChange, placeholder, suggestions = [] }) {
  const [draft, setDraft] = useState('');
  const add = (t) => {
    const tag = t.trim();
    if (tag && !value.includes(tag) && value.length < 40) onChange([...value, tag]);
    setDraft('');
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-xs text-primary">
            {t}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${t}`} className="cursor-pointer">
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add(draft);
          }
        }}
        onBlur={() => draft && add(draft)}
        placeholder={placeholder}
      />
      {suggestions.filter((s) => !value.includes(s)).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions
            .filter((s) => !value.includes(s))
            .map((s) => (
              <button key={s} type="button" onClick={() => add(s)} className="cursor-pointer rounded-full border border-dashed border-border px-2.5 py-0.5 text-xs text-muted-foreground hover:border-primary hover:text-primary">
                + {s}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

const FACILITY_SUGGESTIONS = ['Free weights', 'Cardio zone', 'Locker rooms', 'Showers', 'Parking', 'Steam room', 'Group classes', 'Personal training', 'Air conditioning', 'Swimming pool'];
const CATEGORY_SUGGESTIONS = ['Strength', 'Cardio', 'HIIT', 'Yoga', 'CrossFit', 'Zumba', 'Pilates', 'Boxing'];

const defaultHours = () => DAYS.map((_, day) => ({ day, closed: day === 0, open: '06:00', close: '22:00' }));

function toForm(gym) {
  const hours = defaultHours().map((d) => {
    const h = gym?.operatingHours?.find((x) => x.day === d.day);
    return h ? { day: h.day, closed: h.closed, open: h.open || '06:00', close: h.close || '22:00' } : gym ? { ...d, closed: true } : d;
  });
  return {
    name: gym?.name || '',
    description: gym?.description || '',
    address: { line1: gym?.address?.line1 || '', line2: gym?.address?.line2 || '', city: gym?.address?.city || '', state: gym?.address?.state || '', postalCode: gym?.address?.postalCode || '' },
    contactPhone: gym?.contactPhone || '',
    email: gym?.email || '',
    timezone: gym?.timezone || browserTimeZone(),
    lat: gym?.location?.coordinates ? String(gym.location.coordinates[1]) : '',
    lng: gym?.location?.coordinates ? String(gym.location.coordinates[0]) : '',
    operatingHours: hours,
    facilities: gym?.facilities || [],
    workoutCategories: gym?.workoutCategories || [],
  };
}

export function GymForm({ gym, onSubmit, submitLabel, submitIcon: SubmitIcon = Save }) {
  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: toForm(gym) });

  const submit = async (v) => {
    const lat = v.lat === '' ? null : Number(v.lat);
    const lng = v.lng === '' ? null : Number(v.lng);
    const payload = {
      name: v.name,
      ...(v.description ? { description: v.description } : {}),
      address: Object.fromEntries(Object.entries(v.address).filter(([, x]) => x !== '')),
      contactPhone: v.contactPhone,
      email: v.email,
      timezone: v.timezone,
      operatingHours: v.operatingHours.map((h) => (h.closed ? { day: h.day, closed: true } : { day: h.day, open: h.open, close: h.close, closed: false })),
      facilities: v.facilities,
      workoutCategories: v.workoutCategories,
      ...(lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng) ? { coordinates: { lat, lng } } : {}),
    };
    try {
      await onSubmit(payload);
    } catch (err) {
      handleFormError(err, setError);
    }
  };

  const hours = watch('operatingHours');

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle icon={Building2}>Basics</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Gym name" error={errors.name} required className="sm:col-span-2">
            {(p) => <Input {...p} {...register('name')} />}
          </Field>
          <Field label="Description" error={errors.description} className="sm:col-span-2">
            {(p) => <Textarea rows={4} placeholder="What makes your gym special?" {...p} {...register('description')} />}
          </Field>
          <Field label="Contact phone" error={errors.contactPhone} required>
            {(p) => <Input type="tel" {...p} {...register('contactPhone')} />}
          </Field>
          <Field label="Contact email" error={errors.email} required>
            {(p) => <Input type="email" {...p} {...register('email')} />}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle icon={MapPin}>Location</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Street address" error={errors.address?.line1} required className="sm:col-span-2">
            {(p) => <Input {...p} {...register('address.line1')} />}
          </Field>
          <Field label="Address line 2" className="sm:col-span-2">
            {(p) => <Input {...p} {...register('address.line2')} />}
          </Field>
          <Field label="City" error={errors.address?.city} required>
            {(p) => <Input {...p} {...register('address.city')} />}
          </Field>
          <Field label="State" error={errors.address?.state} required>
            {(p) => <Input {...p} {...register('address.state')} />}
          </Field>
          <Field label="Postal code" error={errors.address?.postalCode} required>
            {(p) => <Input {...p} {...register('address.postalCode')} />}
          </Field>
          <Field label="Time zone" error={errors.timezone} hint="Used for opening hours and daily check-in limits.">
            {(p) => <Select options={TIMEZONES.map((t) => ({ value: t, label: t }))} {...p} {...register('timezone')} />}
          </Field>
          <Field label="Latitude" hint="Optional — enables 'near me' search">
            {(p) => <Input type="number" step="any" {...p} {...register('lat')} />}
          </Field>
          <Field label="Longitude">{(p) => <Input type="number" step="any" {...p} {...register('lng')} />}</Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle icon={Clock}>Operating hours</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {hours.map((h, i) => (
            <div key={h.day} className="grid grid-cols-[6rem_1fr] items-center gap-3 sm:grid-cols-[8rem_7rem_1fr_1fr]">
              <span className="text-sm font-medium">{DAYS[h.day]}</span>
              <Controller control={control} name={`operatingHours.${i}.closed`} render={({ field }) => <Checkbox id={`closed-${i}`} label="Closed" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />} />
              {!h.closed && (
                <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-2">
                  <Input type="time" aria-label={`${DAYS[h.day]} opens`} {...register(`operatingHours.${i}.open`)} />
                  <Input type="time" aria-label={`${DAYS[h.day]} closes`} {...register(`operatingHours.${i}.close`)} />
                </div>
              )}
              {errors.operatingHours?.[i]?.open && <p className="col-span-full text-xs text-danger">{errors.operatingHours[i].open.message}</p>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle icon={CheckCircle2}>Facilities & workout types</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Facilities</p>
            <Controller control={control} name="facilities" render={({ field }) => <TagInput value={field.value} onChange={field.onChange} placeholder="Type and press Enter" suggestions={FACILITY_SUGGESTIONS} />} />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Workout categories</p>
            <Controller control={control} name="workoutCategories" render={({ field }) => <TagInput value={field.value} onChange={field.onChange} placeholder="Type and press Enter" suggestions={CATEGORY_SUGGESTIONS} />} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" loading={isSubmitting}>
          {!isSubmitting && <SubmitIcon />} {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export { TagInput };
