import { Activity, Apple, CalendarCheck, Dumbbell, Flame, GlassWater, Heart, LineChart, Scale, ShieldCheck, Sparkles, Target, Trophy, UserPlus, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Logo } from '@/components/layout/Logo';
import { ThemeToggle } from '@/components/ThemeControls';
import { cn } from '@/lib/utils';

const TONE = {
  primary: 'bg-primary-soft text-primary',
  accent: 'bg-accent/15 text-accent',
  teal: 'bg-role-nutritionist/15 text-role-nutritionist',
};

const ASIDE = {
  login: {
    eyebrow: 'Welcome back',
    headline: [{ text: 'Your streak is' }, { text: 'waiting for you.', className: 'text-primary' }],
    highlights: [
      { icon: Flame, text: 'Pick up your plan exactly where you left off.' },
      { icon: LineChart, text: "See this week's workouts, meals and progress at a glance." },
      { icon: Users, text: 'Check upcoming sessions with your trainer or nutritionist.' },
    ],
    visual: {
      rings: [62, 48, 74],
      label: 'Weekly goal',
      feed: [
        { icon: Dumbbell, text: 'Bench press 5×5 logged', tone: TONE.primary },
        { icon: Flame, text: '420 kcal burned', tone: TONE.accent },
        { icon: Dumbbell, text: '12-day streak going', tone: TONE.teal },
        { icon: Trophy, text: 'New PR: Squat 100 kg', tone: TONE.accent },
        { icon: GlassWater, text: 'Water 1.8 L of 2.5 L', tone: TONE.primary },
        { icon: CalendarCheck, text: 'Arjun confirmed 6:30 PM', tone: TONE.teal },
      ],
      stats: [
        { icon: Dumbbell, label: 'Workouts', value: 4, step: [0, 0], decimals: 0, tone: TONE.teal },
        { icon: Flame, label: 'Kcal', value: 420, step: [1.5, 4.5], decimals: 0, tone: TONE.accent },
        { icon: GlassWater, label: 'Water', value: 1.8, step: [0.01, 0.03], decimals: 1, unit: 'L', tone: TONE.primary },
      ],
    },
  },
  default: {
    eyebrow: 'WellStreak',
    headline: [{ text: 'One platform.' }, { text: 'Every fitness journey.', className: 'text-primary' }],
    highlights: [
      { icon: Activity, text: 'Track workouts, meals and progress — no gym required.' },
      { icon: CalendarCheck, text: 'Book verified trainers and nutritionists in a few taps.' },
      { icon: ShieldCheck, text: 'You decide exactly who can see your health data.' },
    ],
    visual: {
      rings: [12, 6, 18],
      label: "Today's goal",
      feed: [
        { icon: Target, text: 'Goal set: Run 5 km', tone: TONE.primary },
        { icon: Apple, text: 'Breakfast logged · 420 kcal', tone: TONE.accent },
        { icon: UserPlus, text: 'Coach invite sent', tone: TONE.teal },
        { icon: Dumbbell, text: 'First workout complete', tone: TONE.primary },
        { icon: Scale, text: 'Starting weight saved', tone: TONE.teal },
        { icon: Sparkles, text: 'Day 1 streak started', tone: TONE.accent },
      ],
      stats: [
        { icon: Dumbbell, label: 'Workouts', value: 0, step: [0, 1], decimals: 0, tone: TONE.teal },
        { icon: Flame, label: 'Kcal', value: 0, step: [2, 6], decimals: 0, tone: TONE.accent },
        { icon: GlassWater, label: 'Water', value: 0, step: [0.015, 0.04], decimals: 1, unit: 'L', tone: TONE.primary },
      ],
    },
  },
};

/** Splits text into words that rise in one after another; restart it by changing the parent key. */
export function RevealText({ parts }) {
  let index = 0;
  return parts.map(({ text, className }, p) => (
    <span key={p} className={className}>
      {text.split(' ').map((word, w) => (
        <span key={w}>
          <span className="auth-word" style={{ '--i': index++ }}>
            {word}
          </span>{' '}
        </span>
      ))}
    </span>
  ));
}

const RING_TRACKS = [
  { r: 66, className: 'stroke-primary' },
  { r: 50, className: 'stroke-accent' },
  { r: 34, className: 'stroke-role-nutritionist' },
];

const TICK_MS = 1100;
const FEED_SIZE = 3;
const FEED_ROW = 44;
const FEED_AGO = ['now', '2m', '5m', '8m'];
const ECG_BEAT = 'h10 l3 -3 l3 3 h4 l2.5 4 l3.5 -20 l3.5 22 l2.5 -6 h5 l4 -4 l4 4 h11 ';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Tweens from the previously shown value to `value` so counters roll instead of jumping. */
function CountUp({ value, decimals = 0 }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    if (start === value || reducedMotion()) {
      from.current = value;
      setShown(value);
      return undefined;
    }
    const began = performance.now();
    let frame;
    const step = (now) => {
      const t = Math.min(1, (now - began) / TICK_MS);
      const next = start + (value - start) * t;
      from.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return shown.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** A simulated live dashboard: rings keep filling, an ECG trace scrolls, counters climb and activity pushes into a stacked feed. */
function LiveActivity({ rings: start, label, feed, stats }) {
  const [rings, setRings] = useState(() => start.map(() => 0));
  const [tick, setTick] = useState(0);
  const [bpm, setBpm] = useState(124);
  const [totals, setTotals] = useState(() => stats.map((s) => s.value));

  useEffect(() => {
    const draw = setTimeout(() => setRings(start), 120);
    if (reducedMotion()) return () => clearTimeout(draw);
    const id = setInterval(() => {
      setRings((rs) => rs.map((v) => (v >= 100 ? 6 : Math.min(100, v + 1.5 + Math.random() * 3.5))));
      setBpm((b) => Math.max(108, Math.min(152, b + Math.round((Math.random() - 0.45) * 10))));
      setTotals((ts) => ts.map((v, i) => v + stats[i].step[0] + Math.random() * (stats[i].step[1] - stats[i].step[0])));
      setTick((t) => t + 1);
    }, TICK_MS);
    return () => {
      clearTimeout(draw);
      clearInterval(id);
    };
  }, [start, stats]);

  // One extra card is kept at the bottom so the oldest can fade out while the stack shifts down.
  const items = Array.from({ length: FEED_SIZE + 1 }, (_, k) => ({ n: tick + FEED_SIZE - 1 - k, k })).filter(({ n }) => n >= 0);

  return (
    <div aria-hidden className="mt-6">
    <div className="flex items-center gap-8">
      <div className="flex w-44 shrink-0 flex-col items-center">
      <div className="relative size-44">
        <svg viewBox="0 0 160 160" className="size-full -rotate-90" fill="none">
          {RING_TRACKS.map(({ r, className }, i) => (
            <g key={r} className={className} strokeWidth="12" strokeLinecap="round">
              <circle cx="80" cy="80" r={r} strokeOpacity="0.14" />
              <circle
                cx="80"
                cy="80"
                r={r}
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={100 - rings[i]}
                className="transition-[stroke-dashoffset] ease-linear"
                style={{ transitionDuration: `${TICK_MS}ms`, transitionDelay: `${i * 60}ms` }}
              />
            </g>
          ))}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-base font-bold tabular-nums leading-none tracking-tight">{Math.round(rings[0])}%</span>
        </div>
      </div>
      <span className="mt-2 text-center text-[0.5625rem] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-3 flex items-center gap-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground">
          <span className="relative flex size-2">
            <span className="auth-ping absolute inline-flex size-full rounded-full bg-danger" />
            <span className="relative inline-flex size-2 rounded-full bg-danger" />
          </span>
          Live
          <span className="ml-auto flex items-center gap-1.5 normal-case tracking-normal text-foreground">
            <Heart className="auth-heartbeat size-3.5 fill-danger text-danger" />
            <span className="tabular-nums">{bpm}</span>
            <span className="text-muted-foreground">bpm</span>
          </span>
        </div>
        <div className="relative mb-3 h-7 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_20%,black_80%,transparent)]">
          <svg viewBox="0 0 224 28" preserveAspectRatio="none" className="auth-ecg absolute inset-y-0 left-0 h-full w-[200%]">
            <path d={`M0 18 ${ECG_BEAT.repeat(4)}`} fill="none" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" className="stroke-danger" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <ul className="relative" style={{ height: FEED_SIZE * FEED_ROW - 8 }}>
          {items.map(({ n, k }) => {
            const { icon: Icon, text, tone } = feed[n % feed.length];
            const gone = k === FEED_SIZE;
            return (
              <li
                key={n}
                className="absolute inset-x-0 top-0 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: `translateY(${k * FEED_ROW}px) scale(${1 - k * 0.035})`,
                  opacity: gone ? 0 : 1 - k * 0.22,
                }}
              >
                <div
                  className={cn(
                    'auth-feed-in flex items-center gap-2.5 rounded-lg border bg-background/70 py-1.5 pl-1.5 pr-3 text-xs font-medium shadow-card backdrop-blur transition-colors duration-500',
                    k === 0 ? 'border-primary/40' : 'border-border',
                  )}
                  style={tick === 0 ? { animationDelay: `${600 + (FEED_SIZE - 1 - k) * 180}ms` } : undefined}
                >
                  <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', tone)}>
                    <Icon className="size-3.5" />
                  </span>
                  <span className="truncate">{text}</span>
                  <span className="ml-auto pl-2 text-[0.625rem] text-subtle">{FEED_AGO[k]}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>

    <dl className="mt-4 grid grid-cols-3 gap-3">
      {stats.map(({ icon: Icon, label: name, unit, decimals, tone }, i) => (
        <div key={name} className="auth-feed-in rounded-lg border border-border bg-background/60 px-3 py-2.5 backdrop-blur" style={tick === 0 ? { animationDelay: `${900 + i * 120}ms` } : undefined}>
          <dt className="flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground">
            <span className={cn('flex size-5 items-center justify-center rounded', tone)}>
              <Icon className="size-3" />
            </span>
            {name}
          </dt>
          <dd className="mt-1.5 text-lg font-bold tabular-nums leading-none tracking-tight">
            <CountUp value={totals[i]} decimals={decimals} />
            {unit && <span className="ml-0.5 text-xs font-medium text-muted-foreground">{unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
    </div>
  );
}

function Aside({ mode }) {
  const copy = ASIDE[mode] || ASIDE.default;
  return (
    <div className={cn('relative hidden overflow-hidden border-r border-border bg-card lg:flex lg:flex-col lg:justify-between lg:p-8', mode === 'register' && 'auth-aside-shifted')}>
      <div aria-hidden className="auth-orb auth-orb-a"><span /></div>
      <div aria-hidden className="auth-orb auth-orb-b"><span /></div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [background-image:radial-gradient(color-mix(in_srgb,var(--color-foreground)_9%,transparent)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
      />

      <Link to="/" className="relative w-fit">
        <Logo className="text-xl" />
      </Link>

      <div key={mode || 'default'} className="relative max-w-md" style={{ '--dir': mode === 'register' ? 1 : -1 }}>
        <p className="auth-word text-sm font-semibold text-primary" style={{ '--i': 0 }}>
          {copy.eyebrow}
        </p>
        <h2 className="mt-3 text-4xl font-semibold leading-tight tracking-tight">
          <RevealText parts={copy.headline} />
        </h2>
        <LiveActivity {...copy.visual} />
        <ul className="auth-enter mt-6 space-y-3.5 text-sm [@media(max-height:860px)]:hidden">
          {copy.highlights.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-muted-foreground">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                <Icon className="size-4" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-xs text-subtle">WellStreak does not provide medical advice. Consult a qualified professional for medical concerns.</p>
    </div>
  );
}

export function AuthLayout({ title, description, children, footer, top, mode }) {
  return (
    <div className="grid h-dvh overflow-hidden lg:grid-cols-2">
      <Aside mode={mode} />

      <div className="relative flex min-h-0 flex-col overflow-hidden px-5 pb-3 pt-12 sm:px-10 lg:pt-8">
        <title>{`${title} · WellStreak`}</title>
        <ThemeToggle className="absolute right-4 top-4" />
        <div className="mx-auto w-full max-w-md">
          <Link to="/" className="mb-4 inline-block lg:hidden">
            <Logo className="text-xl" />
          </Link>
          {top}
          <div key={title}>
            <h1 className="text-2xl font-semibold tracking-tight">
              <RevealText parts={[{ text: title }]} />
            </h1>
            {description && <p className="mt-1.5 min-h-10 animate-fade-in text-sm text-muted-foreground">{description}</p>}
          </div>
          <div className="mt-4">{children}</div>
          {footer && <div className="mt-4 text-center text-sm text-muted-foreground">{footer}</div>}
          <p className="mt-4 text-center text-xs text-subtle">
            <Link to="/privacy" className="hover:text-foreground">
              Privacy Policy
            </Link>
            {' · '}
            <Link to="/terms" className="hover:text-foreground">
              Terms of Use
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
