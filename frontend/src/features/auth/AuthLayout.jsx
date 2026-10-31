import { Activity, CalendarCheck, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { Logo } from '@/components/layout/Logo';
import { ThemeToggle } from '@/components/ThemeControls';

const HIGHLIGHTS = [
  { icon: Activity, text: 'Track workouts, meals and progress — no gym required.' },
  { icon: CalendarCheck, text: 'Book verified trainers and nutritionists in a few taps.' },
  { icon: ShieldCheck, text: 'You decide exactly who can see your health data.' },
];

export function AuthLayout({ title, description, children, footer }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden border-r border-border bg-card lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute -left-32 -top-32 size-[28rem] rounded-full bg-primary/10 blur-3xl" />
        <Link to="/" className="relative">
          <Logo className="text-xl" />
        </Link>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            One platform. <span className="text-primary">Every fitness journey.</span>
          </h2>
          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-muted-foreground">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-subtle">FitSphere does not provide medical advice. Consult a qualified professional for medical concerns.</p>
      </div>

      <div className="relative flex flex-col justify-center px-5 py-10 sm:px-10">
        <title>{`${title} · FitSphere`}</title>
        <ThemeToggle className="absolute right-4 top-4" />
        <div className="mx-auto w-full max-w-sm">
          <Link to="/" className="mb-10 inline-block lg:hidden">
            <Logo className="text-xl" />
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-muted-foreground">{footer}</div>}
          <p className="mt-10 text-center text-xs text-subtle">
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
