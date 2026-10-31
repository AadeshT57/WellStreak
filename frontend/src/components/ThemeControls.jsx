import { Monitor, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];
const NEXT = { light: 'dark', dark: 'system', system: 'light' };

/** Header icon button that cycles light, dark and system. */
export function ThemeToggle({ className }) {
  const { choice, setTheme } = useTheme();
  const current = OPTIONS.find((o) => o.value === choice);
  const next = OPTIONS.find((o) => o.value === NEXT[choice]);
  const Icon = current.icon;
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      onClick={() => setTheme(next.value)}
      aria-label={`Theme: ${current.label}. Switch to ${next.label.toLowerCase()}`}
      title={`Theme: ${current.label}`}
    >
      <Icon />
    </Button>
  );
}

/** Segmented light / dark / system control for the footer and settings. */
export function ThemePicker({ compact = false, className }) {
  const { choice, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Colour theme" className={cn('inline-flex rounded-lg border border-border bg-card p-1', className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = choice === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium transition-colors',
              compact ? 'size-8 justify-center' : 'px-3 py-1.5',
              active ? 'bg-primary-soft text-primary' : 'text-muted-foreground hover:bg-elevated hover:text-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {!compact && label}
          </button>
        );
      })}
    </div>
  );
}
