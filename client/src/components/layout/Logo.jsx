import { cn } from '@/lib/utils';

export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-7', className)}>
      <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="3.5" className="text-primary" />
      <circle cx="16" cy="16" r="3.5" className="fill-primary" />
    </svg>
  );
}

export function Logo({ className, withMark = true }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-lg font-extrabold tracking-tight', className)}>
      {withMark && <LogoMark />}
      <span>
        Fit<span className="text-primary">Sphere</span>
      </span>
    </span>
  );
}
