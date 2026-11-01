import { cn } from '@/lib/utils';

export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-8 shrink-0', className)}>
      <circle cx="16" cy="16" r="12" fill="none" strokeWidth="3" className="stroke-primary" />
      <path d="M6.5 16.5 H11 L13.2 11.5 L17 21.5 L19.2 16.5 H25.5" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="stroke-accent" />
    </svg>
  );
}

export function Logo({ className, withMark = true }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-xl font-bold tracking-tight text-foreground', className)}>
      {withMark && <LogoMark />}
      <span>WellStreak</span>
    </span>
  );
}
