import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Bell, Building2, Download, Dumbbell, KeyRound, Layers, Lock, LogIn, LogOut, Mail, Monitor, MonitorSmartphone, Palette, Plus, PowerOff, Save, ShieldAlert, ShieldCheck, Trash2, User, UserRound, Utensils } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { ImageUpload } from '@/components/ImageUpload';
import { ConfirmDialog } from '@/components/ConfirmButton';
import { ThemePicker } from '@/components/ThemeControls';
import { Button } from '@/components/ui/button';
import { Field, handleFormError } from '@/components/ui/form';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Select } from '@/components/ui/primitives';
import { PageHeader, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api, apiError, tokenStore, unwrap } from '@/lib/api';
import { ACTIVITY_LEVELS, DIETARY_PREFERENCES, EXPERIENCE_LEVELS, GENDERS, GOAL_TYPES, ROLE_CHIP, ROLE_HOME, ROLE_LABELS, TIMEZONES } from '@/lib/constants';
import { isoToDay, useAction, useApi, usePlatformConfig } from '@/lib/hooks';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
import { changePasswordSchema, setPasswordSchema } from '../auth/schemas';

const optNum = (min, max) => z.preprocess((v) => (v === '' || v == null ? null : Number(v)), z.number({ invalid_type_error: 'Enter a number' }).min(min).max(max).nullable());
const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  dateOfBirth: z.string().optional(),
  gender: z.string().optional(),
  heightCm: optNum(50, 272),
  targetWeightKg: optNum(20, 400),
  fitnessGoal: z.string().optional(),
  activityLevel: z.string().optional(),
  experienceLevel: z.string().optional(),
  dietaryPreference: z.string().optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  timezone: z.string().min(1),
});

function AccountTab() {
  const { user, profile, refreshMe, timezone } = useAuth();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(profileSchema) });

  useEffect(() => {
    reset({
      name: user?.name || '',
      dateOfBirth: isoToDay(profile?.dateOfBirth, 'UTC'),
      gender: profile?.gender || '',
      heightCm: profile?.heightCm ?? '',
      targetWeightKg: profile?.targetWeightKg ?? '',
      fitnessGoal: profile?.fitnessGoal || '',
      activityLevel: profile?.activityLevel || '',
      experienceLevel: profile?.experienceLevel || '',
      dietaryPreference: profile?.dietaryPreference || '',
      city: profile?.city || '',
      state: profile?.state || '',
      timezone,
    });
  }, [user, profile, timezone, reset]);

  const submit = async (v) => {
    const orNull = (x) => (x === '' || x == null ? null : x);
    try {
      await api.patch('/users/me', {
        name: v.name,
        profile: {
          dateOfBirth: orNull(v.dateOfBirth),
          gender: orNull(v.gender),
          heightCm: v.heightCm,
          targetWeightKg: v.targetWeightKg,
          fitnessGoal: orNull(v.fitnessGoal),
          activityLevel: orNull(v.activityLevel),
          experienceLevel: orNull(v.experienceLevel),
          dietaryPreference: orNull(v.dietaryPreference),
          city: orNull(v.city),
          state: orNull(v.state),
          timezone: v.timezone,
        },
      });
      await refreshMe();
      toast.success('Profile saved');
    } catch (err) {
      handleFormError(err, (field, e) => setError(field.replace(/^profile\./, ''), e));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle icon={User}>Personal details</CardTitle>
        <CardDescription>Only you can see this unless you explicitly share data with a professional.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-6 flex items-center gap-4">
          <ImageUpload purpose="avatar" target="user" shape="circle" currentUrl={profile?.avatar?.url} onUploaded={() => refreshMe()} />
          <div className="text-sm">
            <p className="flex items-center gap-1.5 font-medium">
              <Mail className="size-3.5 text-muted-foreground" aria-hidden />
              {user?.email}
            </p>
            <p className="text-muted-foreground">
              {user?.emailVerified ? <Badge tone="success">Email verified</Badge> : <Badge tone="warning">Email not verified</Badge>} · Member since {formatDate(user?.createdAt, timezone)}
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Name" error={errors.name} className="sm:col-span-2">
            {(p) => <Input {...p} {...register('name')} />}
          </Field>
          <Field label="Date of birth" error={errors.dateOfBirth}>
            {(p) => <Input type="date" {...p} {...register('dateOfBirth')} />}
          </Field>
          <Field label="Gender">{(p) => <Select options={GENDERS} placeholder="Not specified" {...p} {...register('gender')} />}</Field>
          <Field label="Height (cm)" error={errors.heightCm}>
            {(p) => <Input type="number" step="0.1" {...p} {...register('heightCm')} />}
          </Field>
          <Field label="Target weight (kg)" error={errors.targetWeightKg} hint="Current weight comes from your latest weigh-in on the Progress page.">
            {(p) => <Input type="number" step="0.1" {...p} {...register('targetWeightKg')} />}
          </Field>
          <Field label="Fitness goal">{(p) => <Select options={GOAL_TYPES} placeholder="Not set" {...p} {...register('fitnessGoal')} />}</Field>
          <Field label="Activity level">{(p) => <Select options={ACTIVITY_LEVELS} placeholder="Not set" {...p} {...register('activityLevel')} />}</Field>
          <Field label="Experience">{(p) => <Select options={EXPERIENCE_LEVELS} placeholder="Not set" {...p} {...register('experienceLevel')} />}</Field>
          <Field label="Dietary preference">{(p) => <Select options={DIETARY_PREFERENCES} placeholder="Not set" {...p} {...register('dietaryPreference')} />}</Field>
          <Field label="City">{(p) => <Input {...p} {...register('city')} />}</Field>
          <Field label="State">{(p) => <Input {...p} {...register('state')} />}</Field>
          <Field label="Time zone" error={errors.timezone} className="sm:col-span-2" hint="Appointments and dates are shown in this time zone.">
            {(p) => <Select options={TIMEZONES.map((t) => ({ value: t, label: t }))} {...p} {...register('timezone')} />}
          </Field>
          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
              {!isSubmitting && <Save />} Save changes
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function RolesTab() {
  const { roles, professional, gyms, refreshMe, setActiveRole } = useAuth();
  const navigate = useNavigate();
  const addRole = useAction((role) => api.post('/users/me/roles', { role }), {
    success: (_d, role) => `${ROLE_LABELS[role]} role added. Complete your profile to get verified.`,
    onSuccess: async (_d, role) => {
      await refreshMe();
      setActiveRole(role);
      navigate(`${ROLE_HOME[role]}/profile`);
    },
  });

  const proCard = (role, Icon, text) => {
    const has = roles.includes(role);
    return (
      <Card key={role} className="flex flex-col p-5">
        <span className={cn('mb-3 flex size-10 items-center justify-center rounded-md', ROLE_CHIP[role])}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="flex items-center gap-2">
          <h3 className="font-semibold">{ROLE_LABELS[role]}</h3>
          {has && <StatusBadge status={professional?.[role]?.verificationStatus || 'unverified'} />}
        </div>
        <p className="mt-1 flex-1 text-sm text-muted-foreground">{text}</p>
        {has ? (
          <Button asChild variant="secondary" className="mt-4">
            <Link to={ROLE_HOME[role]}>
              Open dashboard <ArrowRight />
            </Link>
          </Button>
        ) : (
          <Button className="mt-4" onClick={() => addRole.mutate(role)} loading={addRole.isPending && addRole.variables === role}>
            {!(addRole.isPending && addRole.variables === role) && <Plus />} Become a {ROLE_LABELS[role].toLowerCase()}
          </Button>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">One account, many roles. Your personal fitness data stays private no matter which roles you add.</p>
      <div className="grid gap-4 md:grid-cols-3">
        {proCard('trainer', Dumbbell, 'Offer training sessions, manage clients who connect with you and build workout plans. Profiles go live after admin verification.')}
        {proCard('nutritionist', Utensils, 'Offer consultations, review food logs your clients share and create meal plans. Profiles go live after admin verification.')}
        <Card className="flex flex-col p-5">
          <Building2 className="mb-3 size-6 text-primary" aria-hidden />
          <h3 className="font-semibold">Gym owner</h3>
          <p className="mt-1 flex-1 text-sm text-muted-foreground">Register your gym, publish membership plans and run QR check-ins. Gyms appear in discovery once approved.</p>
          {gyms.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {gyms.map((g) => (
                <li key={g._id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{g.name}</span>
                  <StatusBadge status={g.status} />
                </li>
              ))}
            </ul>
          )}
          <Button asChild className="mt-4" variant={gyms.length ? 'secondary' : 'default'}>
            <Link to="/app/gym/register">
              <Plus /> {gyms.length ? 'Register another gym' : 'Register a gym'}
            </Link>
          </Button>
        </Card>
      </div>
    </div>
  );
}

function PasswordCard() {
  const { user, refreshMe } = useAuth();
  const hasPassword = user?.hasPassword !== false;
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(hasPassword ? changePasswordSchema : setPasswordSchema), defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' } });

  const submit = async ({ currentPassword, newPassword }) => {
    try {
      const session = unwrap(await api.patch('/users/me/password', hasPassword ? { currentPassword, newPassword } : { newPassword }));
      if (session?.accessToken) tokenStore.set(session.accessToken);
      reset();
      await refreshMe();
      toast.success(hasPassword ? 'Password changed. Other devices were signed out.' : 'Password set. You can now sign in with your email too.');
    } catch (err) {
      handleFormError(err, setError);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle icon={Lock}>{hasPassword ? 'Change password' : 'Set a password'}</CardTitle>
        {!hasPassword && <CardDescription>You sign in with Google. Add a password to also sign in with your email address.</CardDescription>}
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(submit)} className="max-w-md space-y-4" noValidate>
          {hasPassword && (
            <Field label="Current password" error={errors.currentPassword}>
              {(p) => <Input type="password" autoComplete="current-password" {...p} {...register('currentPassword')} />}
            </Field>
          )}
          <Field label="New password" error={errors.newPassword} hint="At least 8 characters, with a letter and a number.">
            {(p) => <Input type="password" autoComplete="new-password" {...p} {...register('newPassword')} />}
          </Field>
          <Field label="Confirm new password" error={errors.confirmPassword}>
            {(p) => <Input type="password" autoComplete="new-password" {...p} {...register('confirmPassword')} />}
          </Field>
          <Button type="submit" loading={isSubmitting}>
            {!isSubmitting && <KeyRound />}
            {hasPassword ? 'Update password' : 'Set password'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function SignInMethodsCard() {
  const { user, hasRole } = useAuth();
  const { data: config } = usePlatformConfig();
  const canLinkGoogle = config?.googleEnabled && !user?.googleLinked && !hasRole('admin');
  return (
    <Card>
      <CardHeader>
        <CardTitle icon={LogIn}>Sign-in methods</CardTitle>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        <div className="flex items-center justify-between gap-3 pb-3">
          <span className="flex items-center gap-2 text-sm">
            <KeyRound className="size-4 text-subtle" aria-hidden /> Email and password
          </span>
          {user?.hasPassword === false ? <Badge tone="neutral">Not set</Badge> : <Badge tone="success">Active</Badge>}
        </div>
        <div className="pt-3">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm">
              <Mail className="size-4 text-subtle" aria-hidden /> Google
            </span>
            {user?.googleLinked ? <Badge tone="success">Connected</Badge> : <Badge tone="neutral">{hasRole('admin') ? 'Not available for admins' : 'Not connected'}</Badge>}
          </div>
          {canLinkGoogle && (
            <p className="mt-2 text-xs text-muted-foreground">
              To connect, sign out and choose “Continue with Google” using the Google account for <strong className="text-foreground">{user.email}</strong>.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function deviceLabel(ua) {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  return `${browser} on ${os}`;
}

function SessionsCard() {
  const { logout, timezone } = useAuth();
  const navigate = useNavigate();
  const sessions = useApi(['auth', 'sessions'], '/auth/sessions');
  const revoke = useAction((id) => api.delete(`/auth/sessions/${id}`), { success: 'Session signed out', invalidate: [['auth', 'sessions']] });
  const logoutAll = useAction(() => api.post('/auth/logout-all'), {
    success: 'Signed out of all devices',
    onSuccess: async () => {
      await logout().catch(() => {});
      navigate('/login');
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle icon={MonitorSmartphone}>Active sessions</CardTitle>
        <CardDescription>Devices signed in to your account. Sign out any you don&apos;t recognise.</CardDescription>
      </CardHeader>
      <CardContent>
        {sessions.isPending ? (
          <p className="text-sm text-muted-foreground">Loading sessions…</p>
        ) : sessions.isError ? (
          <p className="text-sm text-danger">Could not load sessions.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {sessions.data.map((s) => (
              <li key={s._id} className="flex items-center gap-3 px-4 py-3">
                <Monitor className="size-4 shrink-0 text-subtle" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {deviceLabel(s.userAgent)} {s.current && <Badge tone="success">This device</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">Last active {formatDateTime(s.lastUsedAt, timezone)}</p>
                </div>
                {!s.current && (
                  <Button size="sm" variant="ghost" loading={revoke.isPending && revoke.variables === s._id} onClick={() => revoke.mutate(s._id)}>
                    {!(revoke.isPending && revoke.variables === s._id) && <LogOut />} Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <Button variant="secondary" className="mt-4" onClick={() => logoutAll.mutate()} loading={logoutAll.isPending}>
          {!logoutAll.isPending && <LogOut />} Sign out of all devices
        </Button>
      </CardContent>
    </Card>
  );
}

function SecurityTab() {
  const { user } = useAuth();
  return (
    <div className="space-y-6">
      <SignInMethodsCard />
      <PasswordCard key={String(user?.hasPassword)} />
      <SessionsCard />
    </div>
  );
}

function AppearanceTab() {
  return (
    <Card>
      <CardHeader>
        <CardTitle icon={Palette}>Appearance</CardTitle>
        <CardDescription>Choose a theme. System follows your device&apos;s light or dark setting. Applies to this tab; new tabs open in dark.</CardDescription>
      </CardHeader>
      <CardContent>
        <ThemePicker />
      </CardContent>
    </Card>
  );
}

const CATEGORY_LABELS = {
  account: 'Account & security',
  gym: 'Gym registration',
  membership: 'Memberships',
  connection: 'Connections',
  booking: 'Appointments',
  plan: 'Workout & meal plans',
  permission: 'Data permissions',
  verification: 'Verification',
  system: 'Platform announcements',
};

function NotificationsTab() {
  const { profile, refreshMe } = useAuth();
  const [prefs, setPrefs] = useState({ email: {}, inApp: {} });
  useEffect(() => {
    const p = profile?.notificationPreferences || {};
    setPrefs({ email: { ...(p.email || {}) }, inApp: { ...(p.inApp || {}) } });
  }, [profile]);
  const save = useAction((body) => api.patch('/users/me/notification-preferences', body), { success: 'Preferences saved', onSuccess: () => refreshMe() });
  const value = (channel, cat) => prefs[channel]?.[cat] !== false;
  const toggle = (channel, cat) => setPrefs((p) => ({ ...p, [channel]: { ...p[channel], [cat]: !value(channel, cat) } }));

  return (
    <Card>
      <CardHeader>
        <CardTitle icon={Bell}>Notification preferences</CardTitle>
        <CardDescription>Account and security messages are always sent.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="py-2 font-medium">Category</th>
                <th className="w-20 py-2 text-center font-medium">In-app</th>
                <th className="w-20 py-2 text-center font-medium">Email</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(CATEGORY_LABELS).map(([cat, label]) => (
                <tr key={cat} className="border-b border-border/60">
                  <td className="py-2.5">{label}</td>
                  {['inApp', 'email'].map((ch) => (
                    <td key={ch} className="text-center">
                      <input type="checkbox" className="size-4 cursor-pointer accent-primary disabled:cursor-not-allowed" checked={cat === 'account' || value(ch, cat)} disabled={cat === 'account'} onChange={() => toggle(ch, cat)} aria-label={`${label} ${ch === 'email' ? 'email' : 'in-app'}`} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => save.mutate({ email: Object.fromEntries(Object.keys(CATEGORY_LABELS).filter((c) => c !== 'account').map((c) => [c, value('email', c)])), inApp: Object.fromEntries(Object.keys(CATEGORY_LABELS).filter((c) => c !== 'account').map((c) => [c, value('inApp', c)])) })} loading={save.isPending}>
            {!save.isPending && <Save />} Save preferences
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function PrivacyTab() {
  const { logout, hasRole, user } = useAuth();
  const googleOnly = user?.hasPassword === false;
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [password, setPassword] = useState('');

  const exportData = async () => {
    setExporting(true);
    try {
      const data = unwrap(await api.get('/users/me/export'));
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `wellstreak-export-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Your data export has been downloaded');
    } catch (err) {
      toast.error(apiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const run = async () => {
    try {
      await api.post(dialog === 'delete' ? '/users/me/deletion-request' : '/users/me/deactivate', googleOnly ? { confirmation: password } : { password });
      toast.success(dialog === 'delete' ? 'Deletion scheduled. Your data will be erased in 30 days unless you sign in again before then.' : 'Account deactivated. Sign in any time to reactivate it.');
      await logout().catch(() => {});
      navigate('/');
    } catch (err) {
      toast.error(apiError(err).message);
      throw err;
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle icon={ShieldCheck}>Export your data</CardTitle>
          <CardDescription>Download everything WellStreak stores about you as a JSON file.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" onClick={exportData} loading={exporting}>
            {!exporting && <Download />} Download my data
          </Button>
        </CardContent>
      </Card>
      <Card className="border-danger/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-danger">
            <ShieldAlert className="size-4" aria-hidden /> Danger zone
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">Deactivate account</p>
              <p className="text-sm text-muted-foreground">Hide your account and sign out everywhere. Signing in again reactivates it.</p>
            </div>
            <Button variant="secondary" onClick={() => setDialog('deactivate')}>
              <PowerOff /> Deactivate
            </Button>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">Delete account and data</p>
              <p className="text-sm text-muted-foreground">Personal and health data is erased after a 30-day grace period. Some records may be retained where legally required.</p>
            </div>
            <Button variant="destructive" onClick={() => setDialog('delete')} disabled={hasRole('admin')}>
              <Trash2 /> Request deletion
            </Button>
          </div>
        </CardContent>
      </Card>
      <ConfirmDialog
        open={Boolean(dialog)}
        onOpenChange={(o) => {
          if (!o) {
            setDialog(null);
            setPassword('');
          }
        }}
        title={dialog === 'delete' ? 'Delete your account?' : 'Deactivate your account?'}
        description={
          <span className="block space-y-3">
            {googleOnly ? (
              <>
                <span className="block">
                  Type <strong className="text-foreground">CONFIRM</strong> to continue.
                </span>
                <Input value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" aria-label="Type CONFIRM" />
              </>
            ) : (
              <>
                <span className="block">Enter your password to confirm.</span>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" aria-label="Password" />
              </>
            )}
          </span>
        }
        confirmLabel={dialog === 'delete' ? 'Delete my account' : 'Deactivate'}
        confirmIcon={dialog === 'delete' ? Trash2 : PowerOff}
        destructive
        onConfirm={run}
      />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="Account & settings" description="Manage your profile, roles, security, notifications and privacy." />
      <Tabs defaultValue="account">
        <TabsList>
          <TabsTrigger value="account">
            <UserRound /> Profile
          </TabsTrigger>
          <TabsTrigger value="roles">
            <Layers /> Roles
          </TabsTrigger>
          <TabsTrigger value="security">
            <Lock /> Security
          </TabsTrigger>
          <TabsTrigger value="notifications">
            <Bell /> Notifications
          </TabsTrigger>
          <TabsTrigger value="appearance">
            <Palette /> Appearance
          </TabsTrigger>
          <TabsTrigger value="privacy">
            <ShieldCheck /> Privacy
          </TabsTrigger>
        </TabsList>
        <TabsContent value="account">
          <AccountTab />
        </TabsContent>
        <TabsContent value="roles">
          <RolesTab />
        </TabsContent>
        <TabsContent value="security">
          <SecurityTab />
        </TabsContent>
        <TabsContent value="notifications">
          <NotificationsTab />
        </TabsContent>
        <TabsContent value="appearance">
          <AppearanceTab />
        </TabsContent>
        <TabsContent value="privacy">
          <PrivacyTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
