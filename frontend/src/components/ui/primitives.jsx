import * as LabelPrimitive from '@radix-ui/react-label';
import { cva } from 'class-variance-authority';
import { forwardRef } from 'react';
import { ROLE_CHIP, ROLE_LABELS } from '@/lib/constants';
import { cn, initials } from '@/lib/utils';

/* ---------------- Card ---------------- */
export const Card = ({ className, ...props }) => <div className={cn('rounded-lg border border-border bg-card text-card-foreground shadow-card', className)} {...props} />;
export const CardHeader = ({ className, ...props }) => <div className={cn('flex flex-col gap-1 p-5 pb-3', className)} {...props} />;
export const CardTitle = ({ className, icon: Icon, children, ...props }) => (
  <h3 className={cn('flex items-center gap-2 text-base font-semibold tracking-tight', className)} {...props}>
    {Icon && (
      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
        <Icon className="size-4" />
      </span>
    )}
    {children}
  </h3>
);
export const CardDescription = ({ className, ...props }) => <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
export const CardContent = ({ className, ...props }) => <div className={cn('p-5 pt-0', className)} {...props} />;
export const CardFooter = ({ className, ...props }) => <div className={cn('flex items-center gap-2 p-5 pt-0', className)} {...props} />;

/* ---------------- Form controls ---------------- */
const fieldBase =
  'w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-subtle transition-colors focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 disabled:opacity-50 aria-[invalid=true]:border-danger';

export const Input = forwardRef(({ className, type = 'text', ...props }, ref) => (
  <input ref={ref} type={type} className={cn(fieldBase, 'h-10', className)} {...props} />
));
Input.displayName = 'Input';

/** Cross shown on the right of a search field. Clears the text when pressed. */
export function SearchClear({ show, onClear, label = 'Clear search' }) {
  if (!show) return null;
  return (
    <button type="button" onClick={onClear} aria-label={label} className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-elevated hover:text-foreground">
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    </button>
  );
}

export const Textarea = forwardRef(({ className, rows = 3, ...props }, ref) => (
  <textarea ref={ref} rows={rows} className={cn(fieldBase, 'py-2 resize-y min-h-20', className)} {...props} />
));
Textarea.displayName = 'Textarea';

/** Native select (accessible, mobile-friendly) styled to match the design system. */
export const Select = forwardRef(({ className, options = [], placeholder, children, ...props }, ref) => (
  <select ref={ref} className={cn(fieldBase, 'h-10 appearance-none bg-[length:16px] bg-[right_0.6rem_center] bg-no-repeat pr-8', className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23a1a1aa' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...props}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
    {children}
  </select>
));
Select.displayName = 'Select';

export const Checkbox = forwardRef(({ className, label, description, id, ...props }, ref) => (
  <label htmlFor={id} className={cn('flex cursor-pointer items-start gap-3 text-sm', className)}>
    <input ref={ref} id={id} type="checkbox" className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-input accent-primary" {...props} />
    <span>
      <span className="font-medium">{label}</span>
      {description && <span className="block text-xs text-muted-foreground">{description}</span>}
    </span>
  </label>
));
Checkbox.displayName = 'Checkbox';

export const Label = ({ className, ...props }) => <LabelPrimitive.Root className={cn('text-sm font-medium text-foreground', className)} {...props} />;

/* ---------------- Badge ---------------- */
const badgeVariants = cva('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', {
  variants: {
    tone: {
      primary: 'bg-primary-soft text-primary',
      success: 'bg-success/12 text-success',
      warning: 'bg-warning/12 text-warning',
      danger: 'bg-danger/12 text-danger',
      info: 'bg-info/12 text-info',
      neutral: 'bg-elevated text-muted-foreground border border-border',
    },
  },
  defaultVariants: { tone: 'neutral' },
});
export const Badge = ({ className, tone, ...props }) => <span className={cn(badgeVariants({ tone }), className)} {...props} />;
export const RoleBadge = ({ role, className, ...props }) => (
  <span className={cn(badgeVariants(), 'border-0', ROLE_CHIP[role], className)} {...props}>
    {ROLE_LABELS[role]}
  </span>
);

/* ---------------- Misc ---------------- */
export const Skeleton = ({ className, ...props }) => <div className={cn('animate-pulse rounded-md bg-elevated', className)} {...props} />;
export const Separator = ({ className }) => <div role="separator" className={cn('h-px w-full bg-border', className)} />;

export function Avatar({ src, name, className }) {
  return src ? (
    <img src={src} alt={name ? `${name}'s photo` : ''} className={cn('size-10 shrink-0 rounded-full object-cover', className)} />
  ) : (
    <div aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary', className)}>
      {initials(name) || '?'}
    </div>
  );
}

export function Progress({ value = 0, className }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cn('h-2 w-full overflow-hidden rounded-full bg-elevated', className)}>
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}
