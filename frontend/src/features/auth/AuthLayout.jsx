import { Activity, CalendarCheck, Flame, LineChart, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router';
import { Logo } from '@/components/layout/Logo';
import { ThemeToggle } from '@/components/ThemeControls';
import { cn } from '@/lib/utils';

const ASIDE = {
  login: {
    eyebrow: 'Welcome back',
    headline: [{ text: 'Your streak is' }, { text: 'waiting for you.', className: 'text-primary' }],
    highlights: [
      { icon: Flame, text: 'Pick up your plan exactly where you left off.' },
      { icon: LineChart, text: "See this week's workouts, meals and progress at a glance." },
      { icon: Users, text: 'Check upcoming sessions with your trainer or nutritionist.' },
    ],
  },
  default: {
    eyebrow: 'FitSphere',
    headline: [{ text: 'One platform.' }, { text: 'Every fitness journey.', className: 'text-primary' }],
    highlights: [
      { icon: Activity, text: 'Track workouts, meals and progress — no gym required.' },
      { icon: CalendarCheck, text: 'Book verified trainers and nutritionists in a few taps.' },
      { icon: ShieldCheck, text: 'You decide exactly who can see your health data.' },
    ],
  },
};

const PULSE_PATH = 'M0 30 H110 L122 30 L132 14 L144 48 L156 4 L168 42 L178 30 H250 L260 22 L270 30 H400';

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

function Aside({ mode }) {
  const copy = ASIDE[mode] || ASIDE.default;
  const shifted = mode === 'register';
  return (
    <div className="relative hidden overflow-hidden border-r border-border bg-card lg:flex lg:flex-col lg:justify-between lg:p-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [background-image:radial-gradient(color-mix(in_srgb,var(--color-foreground)_9%,transparent)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
      />
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute -left-40 -top-40 transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)]',
          shifted && 'translate-x-[22rem] translate-y-[60vh]',
        )}
      >
        <div className="auth-float size-[30rem] rounded-full bg-primary/15 blur-3xl" />
      </div>
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute -bottom-48 -right-40 transition-transform duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)]',
          shifted && '-translate-x-[18rem] -translate-y-[55vh]',
        )}
      >
        <div className="auth-float size-[26rem] rounded-full bg-accent/10 blur-3xl [animation-delay:-4s]" />
      </div>

      <Link to="/" className="relative w-fit">
        <Logo className="text-xl" />
      </Link>

      <div key={mode || 'default'} className="relative max-w-md" style={{ '--dir': shifted ? 1 : -1 }}>
        <p className="auth-word text-sm font-semibold text-primary" style={{ '--i': 0 }}>
          {copy.eyebrow}
        </p>
        <h2 className="mt-3 text-4xl font-semibold leading-tight tracking-tight">
          <RevealText parts={copy.headline} />
        </h2>
        <svg viewBox="0 0 400 52" className="mt-6 h-12 w-full max-w-sm" fill="none" aria-hidden>
          <path d={PULSE_PATH} className="stroke-primary/20" strokeWidth="2" strokeLinejoin="round" />
          <path d={PULSE_PATH} pathLength="100" className="auth-pulse stroke-primary" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <ul className="auth-enter mt-6 space-y-3.5 text-sm">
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

      <p className="relative text-xs text-subtle">FitSphere does not provide medical advice. Consult a qualified professional for medical concerns.</p>
    </div>
  );
}

export function AuthLayout({ title, description, children, footer, top, mode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <Aside mode={mode} />

      <div className="relative flex flex-col px-5 pb-6 pt-[max(3.5rem,calc(50dvh-20rem))] sm:px-10 lg:pt-[max(2rem,calc(50dvh-20rem))]">
        <title>{`${title} · FitSphere`}</title>
        <ThemeToggle className="absolute right-4 top-4" />
        <div className="mx-auto w-full max-w-md">
          <Link to="/" className="mb-6 inline-block lg:hidden">
            <Logo className="text-xl" />
          </Link>
          {top}
          <div key={title}>
            <h1 className="text-3xl font-semibold tracking-tight">
              <RevealText parts={[{ text: title }]} />
            </h1>
            {description && <p className="mt-2 animate-fade-in text-sm text-muted-foreground">{description}</p>}
          </div>
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>}
          <p className="mt-6 text-center text-xs text-subtle">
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
