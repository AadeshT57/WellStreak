import {
  Activity,
  ArrowRight,
  Building2,
  CalendarCheck,
  Check,
  ChevronDown,
  Dumbbell,
  Flame,
  LineChart,
  Lock,
  QrCode,
  ShieldCheck,
  Target,
  UserCheck,
  Users,
  Utensils,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { ROLE_CHIP, ROLE_TEXT } from '@/lib/constants';

const STATS = [
  { value: '1 account', label: 'for every role you hold' },
  { value: '7 scopes', label: 'of data you can share or withhold' },
  { value: '0 ads', label: 'and no selling of your data' },
  { value: 'Any device', label: 'phone, tablet or desktop' },
];

const FEATURES = [
  { icon: Flame, title: 'Daily streak', text: 'A day counts when you log a workout, a meal or a weigh-in. Your current run, your longest run and the last seven days stay on the dashboard.' },
  { icon: Dumbbell, title: 'Workout logging', text: 'Sets, reps, weight, duration and how hard it felt — with a built-in exercise library.' },
  { icon: Utensils, title: 'Nutrition tracking', text: 'Log meals and water, see calories and macros against your daily targets.' },
  { icon: LineChart, title: 'Progress charts', text: 'Weight, measurements, training volume and streaks, all in one place.' },
  { icon: Target, title: 'Goals that stick', text: 'Set targets with deadlines and watch them move as you log.' },
  { icon: QrCode, title: 'Digital gym pass', text: 'Rotating, signed QR passes make check-ins fast and impossible to copy.' },
  { icon: CalendarCheck, title: 'Bookings', text: 'Book trainers and nutritionists in real availability, across time zones.' },
];

const AUDIENCES = [
  {
    icon: Building2,
    title: 'Gym owners',
    role: 'gym_owner',
    points: ['Publish a verified gym listing', 'Sell monthly, quarterly and annual plans', 'Approve members and scan QR check-ins', 'See attendance and revenue at a glance'],
  },
  {
    icon: Activity,
    title: 'Trainers',
    role: 'trainer',
    points: ['Clients connect with you on their terms', 'Build and assign workout plans', 'Track adherence with permitted data', 'Publish availability and take bookings'],
  },
  {
    icon: Utensils,
    title: 'Nutritionists',
    role: 'nutritionist',
    points: ['Review food logs only with consent', 'Assign structured meal plans', 'Run in-person or online consultations', 'Keep private notes per client'],
  },
];

const STEPS = [
  { title: 'Create your account', text: 'Sign up with email or Google. Tell us your goals and experience in under a minute.' },
  { title: 'Track on your own', text: 'Log workouts, meals and measurements. Your dashboard turns them into trends.' },
  { title: 'Connect when ready', text: 'Join a gym or invite a coach, choosing exactly which data they can see.' },
];

const PRIVACY_POINTS = [
  'Coaches see only the data scopes you approve',
  'Revoke access instantly — it takes effect on their next request',
  'Administrators verify professionals but cannot read your health logs',
  'Export everything or request deletion from your profile',
];

const FAQS = [
  { q: 'Is WellStreak free?', a: 'Yes for individuals. Tracking workouts, nutrition, goals and progress costs nothing. Gyms and professionals set their own prices for memberships and sessions.' },
  { q: 'Do I need a gym or a trainer to use it?', a: 'No. WellStreak works fully on its own. Connecting to a gym, trainer or nutritionist is optional and can be added later.' },
  { q: 'Who can see my health data?', a: 'Only you, by default. When you connect with a professional you choose specific scopes such as workouts or weight, and you can revoke them at any time.' },
  { q: 'Can I be a member and a trainer with one account?', a: 'Yes. Add professional roles from your profile and switch between them from the sidebar. Professional profiles go public only after verification.' },
  { q: 'How are professionals verified?', a: 'Trainers, nutritionists and gyms submit details that our administrators review before their listing becomes visible in Discover.' },
  { q: 'Is this medical advice?', a: 'No. WellStreak supports general wellness. Always consult a qualified medical professional about health conditions.' },
];

const HERO_SCENES = [
  {
    id: 'training',
    kicker: 'Good evening',
    title: "Aarav's week",
    badge: '12-day streak',
    BadgeIcon: Flame,
    stats: [
      ['Workouts', '4 / 5'],
      ['Calories', '1,820'],
      ['Weight', '78.4 kg'],
    ],
    chart: 'Training minutes',
    bars: [40, 65, 30, 80, 55, 90, 70],
    live: 5,
    rows: [
      { icon: CalendarCheck, title: 'Strength session with Arjun', meta: 'Today · 6:30 PM', status: 'Confirmed', tone: 'text-success' },
      { icon: QrCode, title: 'Iron Temple Gym pass', meta: 'Quarterly plan · 54 days left', status: 'Show', tone: 'text-primary' },
    ],
  },
  {
    id: 'nutrition',
    kicker: 'Shared with Meera',
    title: 'Nutrition check-in',
    badge: 'Meals visible',
    BadgeIcon: Utensils,
    stats: [
      ['Meals', '3 / 4'],
      ['Protein', '92 g'],
      ['Water', '1.8 L'],
    ],
    chart: 'Calories logged',
    bars: [48, 62, 55, 70, 64, 58, 92],
    live: 6,
    rows: [
      { icon: Utensils, title: 'Lunch reviewed by Meera', meta: 'Today · 1:10 PM', status: 'Seen', tone: 'text-success' },
      { icon: Target, title: 'Protein goal', meta: '92 of 110 g today', status: 'On track', tone: 'text-success' },
    ],
  },
];

function Crossfade({ active, items, className = '', align = 'start' }) {
  const end = align === 'end';
  return (
    <span className={`grid ${end ? 'w-max shrink-0 justify-items-end text-right' : 'min-w-0'} ${className}`}>
      {items.map((item, i) => (
        <span
          key={i}
          className={`col-start-1 row-start-1 transition-opacity duration-700 ease-in-out ${end ? 'whitespace-nowrap' : 'truncate'} ${i === active ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          {item}
        </span>
      ))}
    </span>
  );
}

function AppMockup() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = window.setInterval(() => setIndex((n) => (n + 1) % HERO_SCENES.length), 2000);
    return () => window.clearInterval(id);
  }, []);

  const scene = HERO_SCENES[index];

  return (
    <div className="relative py-6 sm:px-8 sm:py-8" aria-hidden>
      <div className="pointer-events-none absolute -inset-6 rounded-[2rem] bg-primary/10 blur-2xl" />
      <div className="hero-card relative rounded-xl border border-border bg-card p-5 shadow-2xl shadow-black/10">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Crossfade active={index} className="text-xs text-subtle" items={HERO_SCENES.map((s) => s.kicker)} />
            <Crossfade active={index} className="font-semibold" items={HERO_SCENES.map((s) => s.title)} />
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/12 px-2.5 py-1 text-xs font-semibold text-accent">
            <Crossfade
              active={index}
              items={HERO_SCENES.map((s) => {
                const BadgeIcon = s.BadgeIcon;
                return <BadgeIcon className="hero-streak size-3.5" />;
              })}
            />
            <Crossfade active={index} items={HERO_SCENES.map((s) => s.badge)} />
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          {[0, 1, 2].map((slot) => (
            <div key={slot} className="rounded-lg border border-border bg-background/60 p-3">
              <Crossfade active={index} className="text-[11px] text-subtle" items={HERO_SCENES.map((s) => s.stats[slot][0])} />
              <Crossfade active={index} className="mt-1 text-sm font-bold" items={HERO_SCENES.map((s) => s.stats[slot][1])} />
            </div>
          ))}
        </div>

        <div className="mt-5 rounded-lg border border-border bg-background/60 p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Crossfade active={index} items={HERO_SCENES.map((s) => s.chart)} />
            <span className="relative flex size-1.5 shrink-0">
              <span className="hero-live-ping absolute inline-flex size-full rounded-full bg-primary" />
              <span className="relative size-1.5 rounded-full bg-primary" />
            </span>
          </p>
          <div key={scene.id} className="mt-3 flex h-24 gap-2">
            {scene.bars.map((h, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center gap-1.5">
                <div className="flex w-full flex-1 items-end">
                  <div className="flex h-full w-full origin-bottom items-end" style={{ transform: `scaleY(${h / 100})` }}>
                    <div
                      className={`hero-bar w-full rounded-t ${i === scene.live ? 'bg-primary' : 'bg-primary/35'}`}
                      style={{ '--i': i }}
                    />
                  </div>
                </div>
                <span className="text-[10px] text-subtle">{['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][i]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {[0, 1].map((slot) => (
            <div key={slot} className="flex items-center gap-3 rounded-lg border border-border p-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                <Crossfade
                  active={index}
                  items={HERO_SCENES.map((s) => {
                    const Icon = s.rows[slot].icon;
                    return <Icon className="size-4" />;
                  })}
                />
              </span>
              <div className="min-w-0 flex-1">
                <Crossfade active={index} className="text-sm font-medium" items={HERO_SCENES.map((s) => s.rows[slot].title)} />
                <Crossfade active={index} className="text-xs text-subtle" items={HERO_SCENES.map((s) => s.rows[slot].meta)} />
              </div>
              <Crossfade
                active={index}
                align="end"
                className="text-xs font-semibold"
                items={HERO_SCENES.map((s) => (
                  <span className={s.rows[slot].tone}>{s.rows[slot].status}</span>
                ))}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ eyebrow, title, text }) {
  return (
    <div className="mx-auto mb-10 max-w-2xl text-center">
      <p className="text-sm font-semibold text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-muted-foreground">{text}</p>}
    </div>
  );
}

export default function LandingPage() {
  const { status } = useAuth();
  const authed = status === 'authenticated';

  return (
    <>
      <title>WellStreak — Every fitness journey, connected</title>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 left-1/3 size-[40rem] -translate-x-1/2 rounded-full bg-primary/12 blur-3xl" />
        <div className="pointer-events-none absolute -top-24 right-0 size-[28rem] rounded-full bg-accent/8 blur-3xl" />
        <div className="relative mx-auto grid max-w-[76rem] grid-cols-1 items-center gap-14 px-4 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-24">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary-soft px-3 py-1 text-xs font-medium text-primary">
              <Users className="size-3.5" /> For members, gyms, trainers and nutritionists
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Every fitness journey, <span className="text-primary">connected.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base text-muted-foreground sm:text-lg">
              Track training, nutrition and progress on your own. When you&apos;re ready, bring in a gym, trainer or nutritionist — and decide exactly what they can see.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link to={authed ? '/app' : '/register'}>
                  {authed ? 'Open dashboard' : 'Get started for free'} <ArrowRight />
                </Link>
              </Button>
              {!authed && (
                <Button asChild size="lg" variant="secondary">
                  <Link to="/login">
                    Log in
                  </Link>
                </Button>
              )}
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
              {['Workout, meal and weigh-in streaks', 'Signed QR gym passes', 'Trainer and nutritionist bookings'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 text-primary" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <AppMockup />
        </div>
      </section>

      {/* Stats strip */}
      <section className="border-y border-border bg-card/50" aria-label="WellStreak at a glance">
        <dl className="mx-auto grid max-w-[76rem] grid-cols-2 gap-6 px-4 py-8 lg:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.value} className="text-center">
              <dt className="text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">{s.value}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{s.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-24 mx-auto max-w-[76rem] px-4 py-20">
        <SectionHeading eyebrow="Features" title="Everything you need to train smarter" text="A complete personal fitness tracker that works on its own — no gym membership required." />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-lg border border-border bg-card p-6 transition-colors hover:border-primary/40">
              <span className="mb-4 flex size-10 items-center justify-center rounded-md bg-primary-soft text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* For professionals */}
      <section id="professionals" className="scroll-mt-24 border-y border-border bg-card/40">
        <div className="mx-auto max-w-[76rem] px-4 py-20">
          <SectionHeading eyebrow="For professionals" title="Run your fitness business in the same app" text="Add a professional role to your account. Your listing goes live once our team verifies it." />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {AUDIENCES.map(({ icon: Icon, title, role, points }) => (
              <div key={title} className="flex flex-col rounded-lg border border-border bg-background p-6">
                <div className="flex items-center gap-3">
                  <span className={`flex size-10 items-center justify-center rounded-md ${ROLE_CHIP[role]}`}>
                    <Icon className="size-5" />
                  </span>
                  <h3 className="text-lg font-semibold">{title}</h3>
                </div>
                <ul className="mt-5 space-y-2.5">
                  {points.map((p) => (
                    <li key={p} className="flex gap-2 text-sm text-muted-foreground">
                      <Check className={`mt-0.5 size-4 shrink-0 ${ROLE_TEXT[role]}`} /> {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-24 mx-auto max-w-[76rem] px-4 py-20">
        <SectionHeading eyebrow="How it works" title="Up and running in three steps" />
        <ol className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-lg border border-border bg-card p-6">
              <span className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
              <h3 className="mt-4 font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Privacy */}
      <section id="privacy" className="scroll-mt-24 border-y border-border bg-card/40">
        <div className="mx-auto grid max-w-[76rem] grid-cols-1 items-center gap-12 px-4 py-20 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-primary">Privacy by design</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Your health data, on your terms</h2>
            <p className="mt-3 text-muted-foreground">Sharing is opt-in, granular and reversible. Every access check happens on our servers, not just in the app.</p>
            <ul className="mt-6 space-y-3">
              {PRIVACY_POINTS.map((p) => (
                <li key={p} className="flex gap-3 text-sm">
                  <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" /> {p}
                </li>
              ))}
            </ul>
            <Link to="/privacy" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              Read our Privacy Policy <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="rounded-xl border border-border bg-background p-6" aria-hidden>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary">
                <UserCheck className="size-5" />
              </span>
              <div>
                <p className="font-semibold">Share with Arjun (Trainer)</p>
                <p className="text-xs text-subtle">Choose what this coach can access</p>
              </div>
            </div>
            <div className="mt-5 divide-y divide-border rounded-lg border border-border">
              {[
                ['Workout history', true],
                ['Weight trend', true],
                ['Body measurements', false],
                ['Food logs', false],
                ['Goals', true],
              ].map(([label, on]) => (
                <div key={label} className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="flex items-center gap-2">
                    {!on && <Lock className="size-3.5 text-subtle" />}
                    {label}
                  </span>
                  <span className={on ? 'relative h-5 w-9 rounded-full bg-primary' : 'relative h-5 w-9 rounded-full bg-input'}>
                    <span className={on ? 'absolute right-0.5 top-0.5 size-4 rounded-full bg-primary-foreground' : 'absolute left-0.5 top-0.5 size-4 rounded-full bg-card'} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 mx-auto max-w-3xl px-4 py-20">
        <SectionHeading eyebrow="FAQ" title="Questions, answered" />
        <div className="space-y-3">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-lg border border-border bg-card px-5 py-4 open:border-primary/40">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                {f.q}
                <ChevronDown className="size-4 shrink-0 text-subtle transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final call to action */}
      <section className="mx-auto max-w-[76rem] px-4 pb-20">
        <div className="relative overflow-hidden rounded-xl border border-primary/30 bg-primary-soft px-6 py-10 sm:px-10">
          <div className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-primary/15 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Start your journey today</h2>
              <p className="mt-2 text-muted-foreground">Free for individuals. Bring in a gym or coach whenever you&apos;re ready.</p>
            </div>
            <Button asChild size="lg" className="shrink-0">
              <Link to={authed ? '/app' : '/register'}>
                {authed ? 'Open dashboard' : 'Create your free account'} <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
