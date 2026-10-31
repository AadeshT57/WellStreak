import { ArrowRight, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { ThemePicker, ThemeToggle } from '@/components/ThemeControls';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { usePlatformConfig } from '@/lib/hooks';
import { SUPPORT_EMAIL } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { Logo } from './Logo';

export const LANDING_SECTIONS = [
  { id: 'features', label: 'Features' },
  { id: 'professionals', label: 'For professionals' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'faq', label: 'FAQ' },
];

function AnnouncementBar() {
  const { data } = usePlatformConfig();
  const custom = data?.announcementBanner;
  return (
    <div className="border-b border-primary/20 bg-primary-soft px-4 py-2 text-center text-xs font-medium text-primary sm:text-sm">
      {custom || (
        <>
          Free for individuals. Track training, nutrition and progress, then bring in a coach only when you want one.{' '}
          <Link to="/register" className="inline-flex items-center gap-1 underline underline-offset-4 hover:no-underline">
            Get started <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </>
      )}
    </div>
  );
}

function SiteHeader() {
  const { status } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const authed = status === 'authenticated';
  const onLanding = pathname === '/';

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5">
        <Link to="/" aria-label="FitSphere home" className="shrink-0">
          <Logo />
        </Link>

        {onLanding && (
          <nav className="hidden flex-1 items-center justify-center gap-1 lg:flex" aria-label="Page sections">
            {LANDING_SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                {s.label}
              </a>
            ))}
          </nav>
        )}
        <div className={cn('flex items-center gap-1.5', onLanding ? 'ml-auto lg:ml-0' : 'ml-auto')}>
          <ThemeToggle />
          {authed ? (
            <Button asChild>
              <Link to="/app">Open dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="hidden sm:inline-flex">
                <Link to="/login">Log in</Link>
              </Button>
              <Button asChild>
                <Link to="/register">Create account</Link>
              </Button>
            </>
          )}
          {onLanding && (
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="mobile-sections" aria-label="Toggle menu">
              {open ? <X /> : <Menu />}
            </Button>
          )}
        </div>
      </div>
      {onLanding && open && (
        <nav id="mobile-sections" className="border-t border-border px-5 py-3 lg:hidden" aria-label="Page sections">
          <div className="grid gap-1">
            {LANDING_SECTIONS.map((s) => (
              <a key={s.id} href={`#${s.id}`} onClick={() => setOpen(false)} className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-elevated hover:text-foreground">
                {s.label}
              </a>
            ))}
            {!authed && (
              <Link to="/login" className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-elevated hover:text-foreground sm:hidden">
                Log in
              </Link>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}

const FOOTER_COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Features', to: '/#features' },
      { label: 'For professionals', to: '/#professionals' },
      { label: 'How it works', to: '/#how-it-works' },
      { label: 'FAQ', to: '/#faq' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Log in', to: '/login' },
      { label: 'Create account', to: '/register' },
      { label: 'Reset password', to: '/forgot-password' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', to: '/privacy' },
      { label: 'Terms of Use', to: '/terms' },
      { label: 'Contact', href: `mailto:${SUPPORT_EMAIL}` },
    ],
  },
];

function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-sm text-muted-foreground">One account for your own training and every gym, trainer and nutritionist you choose to work with.</p>
          <p className="mt-4 text-xs text-subtle">FitSphere supports general wellness. It is not a medical service and does not diagnose or treat any condition.</p>
          <div className="mt-5">
            <p className="mb-2 text-xs font-medium text-subtle">Theme</p>
            <ThemePicker compact />
          </div>
        </div>
        {FOOTER_COLUMNS.map((col) => (
          <div key={col.title}>
            <h2 className="text-sm font-semibold">{col.title}</h2>
            <ul className="mt-3 space-y-2">
              {col.links.map((l) => (
                <li key={l.label}>
                  {l.href ? (
                    <a href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                      {l.label}
                    </a>
                  ) : (
                    <Link to={l.to} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 py-5 text-xs text-subtle sm:flex-row">
          <p>© {new Date().getFullYear()} FitSphere. All rights reserved.</p>
          <p>Made in India · Your data stays yours</p>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <AnnouncementBar />
      <SiteHeader />
      <main id="main-content" className="flex-1" tabIndex={-1}>
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
