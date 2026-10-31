import { Activity, ArrowRight, Building2, CalendarCheck, Dumbbell, LineChart, QrCode, ShieldCheck, Utensils } from 'lucide-react';
import { Link } from 'react-router';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';

const AUDIENCES = [
  { icon: Activity, title: 'Individuals', text: 'Log workouts, meals, weight and measurements. Set goals and watch your progress — no gym needed.' },
  { icon: Building2, title: 'Gym owners', text: 'Publish your gym, sell membership plans, manage members and run QR check-ins.' },
  { icon: Dumbbell, title: 'Trainers', text: 'Build workout plans, manage clients who opted in, and fill your schedule with bookings.' },
  { icon: Utensils, title: 'Nutritionists', text: 'Review food logs with permission, assign meal plans and run consultations.' },
];

const FEATURES = [
  { icon: LineChart, title: 'Progress you can see', text: 'Charts for weight, measurements and training volume over time.' },
  { icon: ShieldCheck, title: 'Consent-first sharing', text: 'Grant coaches specific permissions and revoke them instantly.' },
  { icon: CalendarCheck, title: 'Conflict-free booking', text: 'Real availability, time-zone aware, no double bookings.' },
  { icon: QrCode, title: 'Digital gym pass', text: 'Secure, rotating QR passes for fast, verified check-ins.' },
];

export default function LandingPage() {
  const { status } = useAuth();
  const authed = status === 'authenticated';

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo className="text-lg" />
        <nav className="flex items-center gap-2">
          {authed ? (
            <Button asChild>
              <Link to="/app">Open dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button asChild>
                <Link to="/register">Get started</Link>
              </Button>
            </>
          )}
        </nav>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute left-1/2 top-0 size-[40rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative mx-auto max-w-4xl px-5 pb-20 pt-16 text-center sm:pt-24">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary-soft px-3 py-1 text-xs font-medium text-primary">
            The connected fitness & wellness ecosystem
          </p>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            One platform. Every fitness journey.
            <span className="block text-primary">All your wellness connections.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Track your training and nutrition on your own, then connect with gyms, trainers and nutritionists — from the same account, on your terms.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link to={authed ? '/app' : '/register'}>
                {authed ? 'Go to dashboard' : 'Create a free account'} <ArrowRight />
              </Link>
            </Button>
            {!authed && (
              <Button asChild size="lg" variant="secondary">
                <Link to="/login">I already have an account</Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-20">
        <h2 className="mb-8 text-center text-2xl font-bold tracking-tight sm:text-3xl">Built for everyone in fitness</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-lg border border-border bg-card p-6">
              <span className="mb-4 flex size-10 items-center justify-center rounded-md bg-primary-soft text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-card/50">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="mb-3 size-6 text-primary" />
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-xs text-subtle sm:flex-row">
        <Logo className="text-sm" />
        <p>FitSphere supports general wellness and does not provide medical diagnosis or treatment.</p>
      </footer>
    </div>
  );
}
