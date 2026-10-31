import { LogIn, UserPlus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { cn } from '@/lib/utils';
import { AuthLayout } from './AuthLayout';
import { LoginForm } from './LoginForm';
import { RegisterForm } from './RegisterForm';

const MODES = {
  login: {
    path: '/login',
    tab: 'Sign in',
    icon: LogIn,
    title: 'Welcome back',
    description: 'Sign in to continue your fitness journey.',
    Form: LoginForm,
  },
  register: {
    path: '/register',
    tab: 'Create account',
    icon: UserPlus,
    title: 'Create your account',
    description: "Start tracking on your own. Connect gyms and coaches whenever you're ready.",
    Form: RegisterForm,
  },
};
const ORDER = ['login', 'register'];
const EXIT_MS = 320;
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';

/** Tracks an element's height so the card can glide between forms of different lengths. */
function useHeight(ref, key) {
  const [height, setHeight] = useState();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, key]);
  return height;
}

/** Sign in and Create account share one card; mounted as a layout route so switching tabs animates instead of remounting. */
export default function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const mode = location.pathname.startsWith('/register') ? 'register' : 'login';
  const tabRefs = useRef({});
  const panelRef = useRef(null);
  const current = MODES[mode];

  // The outgoing form stays mounted briefly so it can animate out while the new one animates in.
  const [shown, setShown] = useState(mode);
  const [leaving, setLeaving] = useState(null);
  if (shown !== mode) {
    setLeaving(shown);
    setShown(mode);
  }
  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(() => setLeaving(null), EXIT_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  const height = useHeight(panelRef, shown);
  const toRegister = mode === 'register';

  const select = (next) => {
    if (next === mode) return;
    navigate(MODES[next].path, { replace: true, state: location.state });
  };

  const onKeyDown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = ORDER[(ORDER.indexOf(mode) + (e.key === 'ArrowRight' ? 1 : ORDER.length - 1)) % ORDER.length];
    select(next);
    tabRefs.current[next]?.focus();
  };

  // The leading edge moves first and the trailing edge follows, so the pill stretches like liquid.
  const indicatorStyle = {
    left: toRegister ? '50%' : '0.25rem',
    right: toRegister ? '0.25rem' : '50%',
    transition: toRegister ? `right 0.38s ${EASE}, left 0.38s ${EASE} 0.12s` : `left 0.38s ${EASE}, right 0.38s ${EASE} 0.12s`,
  };

  const tabs = (
    <div role="tablist" aria-label="Account access" onKeyDown={onKeyDown} className="relative mb-6 grid grid-cols-2 rounded-full border border-border bg-muted p-1">
      <span
        aria-hidden
        style={indicatorStyle}
        className="absolute inset-y-1 rounded-full bg-primary shadow-[0_6px_20px_-6px_color-mix(in_srgb,var(--color-primary)_70%,transparent)]"
      />
      {ORDER.map((key) => {
        const { tab, icon: Icon } = MODES[key];
        const selected = key === mode;
        return (
          <button
            key={key}
            ref={(el) => {
              tabRefs.current[key] = el;
            }}
            type="button"
            role="tab"
            id={`auth-tab-${key}`}
            aria-selected={selected}
            aria-controls="auth-panel"
            tabIndex={selected ? 0 : -1}
            onClick={() => select(key)}
            className={cn(
              'relative z-10 inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold transition-colors delay-100 duration-300',
              selected ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon key={String(selected)} className={cn('size-4', selected && 'auth-pop')} aria-hidden />
            {tab}
          </button>
        );
      })}
    </div>
  );

  return (
    <AuthLayout title={current.title} description={current.description} top={tabs} mode={mode}>
      <div className="-m-1.5 overflow-hidden p-1.5" style={{ '--dir': toRegister ? 1 : -1 }}>
        <div className="relative transition-[height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]" style={{ height }}>
          {ORDER.map((key) => {
            if (key !== shown && key !== leaving) return null;
            const { Form } = MODES[key];
            const active = key === shown;
            return (
              <div
                key={key}
                ref={active ? panelRef : undefined}
                {...(active
                  ? { role: 'tabpanel', id: 'auth-panel', 'aria-labelledby': `auth-tab-${key}` }
                  : { 'aria-hidden': true, inert: true, className: 'auth-exit absolute inset-x-0 top-0' })}
              >
                <Form />
              </div>
            );
          })}
        </div>
      </div>
    </AuthLayout>
  );
}
