import { Clock, Flag, LifeBuoy, MapPin, ShieldCheck, UserRound } from 'lucide-react';
import { Link } from 'react-router';
import { CopyEmail } from '@/components/CopyEmail';
import { LEGAL_OPERATOR, SUPPORT_EMAIL } from '@/lib/constants';

const TOPICS = [
  {
    icon: LifeBuoy,
    title: 'Account & technical support',
    text: 'Trouble signing in, a bug, or a question about how something works. Include the email on your account and what you were trying to do.',
  },
  {
    icon: ShieldCheck,
    title: 'Privacy & data requests',
    text: 'Access, correction or deletion of your data, or a question about how we handle it. You can also export or delete your data yourself under Account & settings → Privacy.',
  },
  {
    icon: Flag,
    title: 'Report a listing or professional',
    text: 'Use the Report option on any gym or professional page so our team sees it with context. Write to us for anything urgent.',
  },
];

const DETAILS = [
  { icon: UserRound, label: 'Operated by', value: LEGAL_OPERATOR },
  { icon: MapPin, label: 'Location', value: 'India' },
  { icon: Clock, label: 'Response time', value: 'Usually within 2 business days' },
];

export default function ContactPage() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-[76rem] px-4 pb-20 pt-10">
      <title>Contact · WellStreak</title>
      <header className="max-w-2xl">
        <p className="text-sm font-semibold text-primary">Contact</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">We&apos;re here to help</h1>
        <p className="mt-3 text-pretty text-muted-foreground">Reach the WellStreak team by email. Click the address to copy it.</p>
      </header>

      <div className="mt-10 grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section aria-labelledby="contact-email" className="min-w-0 rounded-lg border border-border bg-card p-6 shadow-card">
          <h2 id="contact-email" className="text-sm font-semibold text-muted-foreground">
            Email us
          </h2>
          <CopyEmail email={SUPPORT_EMAIL} className="mt-2 text-lg" />
          <dl className="mt-6 space-y-4 border-t border-border pt-6">
            {DETAILS.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                  <Icon className="size-4" />
                </span>
                <div>
                  <dt className="text-xs text-subtle">{label}</dt>
                  <dd className="text-sm font-medium">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="contact-topics" className="min-w-0">
          <h2 id="contact-topics" className="sr-only">
            What we can help with
          </h2>
          <ul className="grid gap-4">
            {TOPICS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex min-w-0 gap-4 rounded-lg border border-border bg-card p-5 shadow-card">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-pretty text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-muted-foreground">
            WellStreak is not a medical service. For a medical emergency, contact your local emergency number. See our{' '}
            <Link to="/privacy" className="font-medium text-primary hover:underline">
              Privacy Policy
            </Link>{' '}
            and{' '}
            <Link to="/terms" className="font-medium text-primary hover:underline">
              Terms of Use
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
