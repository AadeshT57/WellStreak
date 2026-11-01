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

/** Text choices for light, dark and system. The selected choice is a solid pill. */
export function ThemePicker({ compact = false, className }) {
  const { choice, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Colour theme" className={cn('inline-flex flex-wrap', compact ? 'gap-1' : 'gap-2', className)}>
      {OPTIONS.map(({ value, label }) => {
        const active = choice === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={cn(
              'cursor-pointer rounded-md border font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              compact ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm',
              active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
