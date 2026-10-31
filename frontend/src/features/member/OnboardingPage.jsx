import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, CheckCircle2, Dumbbell, SkipForward, SlidersHorizontal, Target, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { ImageUpload } from '@/components/ImageUpload';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Card, Input, Progress, Select } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { dayToISO, isoToDay } from '@/lib/hooks';
import { ACTIVITY_LEVELS, DIETARY_PREFERENCES, EXPERIENCE_LEVELS, GENDERS, GOAL_TYPES, TIMEZONES, WORKOUT_CATEGORIES } from '@/lib/constants';
import { cn, todayKey } from '@/lib/utils';

const optNum = (min, max, label) =>
  z.preprocess((v) => (v === '' || v == null || Number.isNaN(v) ? undefined : Number(v)), z.number({ invalid_type_error: `Enter a number` }).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`).optional());

const schema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  dateOfBirth: z.string().optional(),
  gender: z.string().optional(),
  heightCm: optNum(50, 272, 'Height'),
  currentWeightKg: optNum(20, 400, 'Weight'),
  targetWeightKg: optNum(20, 400, 'Target weight'),
  fitnessGoal: z.string().optional(),
  activityLevel: z.string().optional(),
  experienceLevel: z.string().optional(),
  preferredWorkoutTypes: z.array(z.string()).max(10),
  dietaryPreference: z.string().optional(),
  city: z.string().max(80).optional(),
  timezone: z.string().min(1),
});

const STEPS = ['About you', 'Your goals', 'Preferences'];
const STEP_ICONS = [UserRound, Target, SlidersHorizontal];
const STEP_FIELDS = [['name', 'dateOfBirth', 'heightCm', 'currentWeightKg'], ['targetWeightKg'], ['city', 'timezone']];

function ChipGroup({ options, value, onChange }) {
  const toggle = (v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value.includes(o.value)}
          onClick={() => toggle(o.value)}
          className={cn('cursor-pointer rounded-full border px-3 py-1.5 text-sm transition-colors', value.includes(o.value) ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted-foreground hover:text-foreground')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function OnboardingPage() {
  const { user, profile, refreshMe, timezone } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar?.url);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    setValue,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: user?.name || '',
      dateOfBirth: isoToDay(profile?.dateOfBirth, 'UTC'),
      gender: profile?.gender || '',
      heightCm: profile?.heightCm ?? '',
      currentWeightKg: profile?.currentWeightKg ?? '',
      targetWeightKg: profile?.targetWeightKg ?? '',
      fitnessGoal: profile?.fitnessGoal || '',
      activityLevel: profile?.activityLevel || '',
      experienceLevel: profile?.experienceLevel || '',
      preferredWorkoutTypes: profile?.preferredWorkoutTypes || [],
      dietaryPreference: profile?.dietaryPreference || '',
      city: profile?.city || '',
      timezone: timezone,
    },
  });

  const finish = async (values) => {
    const p = {
      dateOfBirth: values.dateOfBirth ? values.dateOfBirth : undefined,
      gender: values.gender || undefined,
      heightCm: values.heightCm,
      currentWeightKg: values.currentWeightKg,
      targetWeightKg: values.targetWeightKg,
      fitnessGoal: values.fitnessGoal || undefined,
      activityLevel: values.activityLevel || undefined,
      experienceLevel: values.experienceLevel || undefined,
      preferredWorkoutTypes: values.preferredWorkoutTypes,
      dietaryPreference: values.dietaryPreference || undefined,
      city: values.city || undefined,
      timezone: values.timezone,
      onboardingCompleted: true,
    };
    try {
      await api.patch('/users/me', { name: values.name, profile: Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) });
      // Seed the weight history so progress charts have a baseline.
      if (values.currentWeightKg && values.currentWeightKg !== profile?.currentWeightKg) {
        await api.post('/fitness/measurements', { date: dayToISO(todayKey()), weightKg: values.currentWeightKg }).catch(() => {});
      }
      await refreshMe();
      toast.success("You're all set!");
      navigate('/app', { replace: true });
    } catch (err) {
      handleFormError(err, (field, e) => setError(field.replace(/^profile\./, ''), e));
    }
  };

  const skip = async () => {
    try {
      await api.patch('/users/me', { profile: { onboardingCompleted: true } });
      await refreshMe();
    } finally {
      navigate('/app', { replace: true });
    }
  };

  const next = async () => {
    if (await trigger(STEP_FIELDS[step])) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };
  const onInvalid = (errs) => {
    const first = STEP_FIELDS.findIndex((fields) => fields.some((f) => errs[f]));
    if (first >= 0) setStep(first);
  };

  const StepIcon = STEP_ICONS[step];

  return (
    <div className="min-h-dvh px-4 py-8">
      <div className="mx-auto max-w-xl">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <Button variant="ghost" size="sm" onClick={skip}>
            Skip for now <SkipForward />
          </Button>
        </div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Step {step + 1} of {STEPS.length}
        </p>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight">
          <StepIcon className="size-6 text-primary" aria-hidden />
          {STEPS[step]}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Everything here is optional and private to you. You can change it any time.</p>
        <Progress value={((step + 1) / STEPS.length) * 100} className="mt-4" />

        <Card className="mt-6 p-5">
          <form
            onSubmit={handleSubmit(finish, onInvalid)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target.tagName === 'INPUT' && step < STEPS.length - 1) {
                e.preventDefault();
                next();
              }
            }}
            noValidate
          >
            {step === 0 && (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <ImageUpload purpose="avatar" target="user" shape="circle" currentUrl={avatarUrl} onUploaded={(r) => setAvatarUrl(r.image.url)} />
                  <p className="text-sm text-muted-foreground">Add a profile photo (optional). JPG, PNG or WebP up to 5 MB.</p>
                </div>
                <Field label="Name" error={errors.name} required>
                  {(p) => <Input {...p} {...register('name')} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Date of birth" error={errors.dateOfBirth}>
                    {(p) => <Input type="date" max={new Date().toISOString().slice(0, 10)} {...p} {...register('dateOfBirth')} />}
                  </Field>
                  <Field label="Gender" hint="Optional">
                    {(p) => <Select options={GENDERS} placeholder="Prefer not to say" {...p} {...register('gender')} />}
                  </Field>
                  <Field label="Height (cm)" error={errors.heightCm}>
                    {(p) => <Input type="number" inputMode="decimal" step="0.1" {...p} {...register('heightCm')} />}
                  </Field>
                  <Field label="Current weight (kg)" error={errors.currentWeightKg}>
                    {(p) => <Input type="number" inputMode="decimal" step="0.1" {...p} {...register('currentWeightKg')} />}
                  </Field>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <Field label="Main fitness goal">{(p) => <Select options={GOAL_TYPES} placeholder="Choose a goal" {...p} {...register('fitnessGoal')} />}</Field>
                <Field label="Target weight (kg)" error={errors.targetWeightKg}>
                  {(p) => <Input type="number" inputMode="decimal" step="0.1" {...p} {...register('targetWeightKg')} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Activity level">{(p) => <Select options={ACTIVITY_LEVELS} placeholder="Select" {...p} {...register('activityLevel')} />}</Field>
                  <Field label="Experience">{(p) => <Select options={EXPERIENCE_LEVELS} placeholder="Select" {...p} {...register('experienceLevel')} />}</Field>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <Dumbbell className="size-4 text-muted-foreground" aria-hidden />
                    Preferred workout types
                  </p>
                  <ChipGroup options={WORKOUT_CATEGORIES} value={watch('preferredWorkoutTypes')} onChange={(v) => setValue('preferredWorkoutTypes', v)} />
                </div>
                <Field label="Dietary preference">{(p) => <Select options={DIETARY_PREFERENCES} placeholder="Select" {...p} {...register('dietaryPreference')} />}</Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="City" hint="Helps suggest nearby gyms">
                    {(p) => <Input {...p} {...register('city')} />}
                  </Field>
                  <Field label="Time zone" error={errors.timezone}>
                    {(p) => <Select options={TIMEZONES.map((t) => ({ value: t, label: t }))} {...p} {...register('timezone')} />}
                  </Field>
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-between gap-2">
              <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}>
                <ArrowLeft /> Back
              </Button>
              {step < STEPS.length - 1 ? (
                <Button onClick={next}>
                  Continue <ArrowRight />
                </Button>
              ) : (
                <Button type="submit" loading={isSubmitting}>
                  {!isSubmitting && <CheckCircle2 />} Finish
                </Button>
              )}
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
