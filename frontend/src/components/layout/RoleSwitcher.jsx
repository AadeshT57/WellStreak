import { Check, ChevronsUpDown } from 'lucide-react';
import { useNavigate } from 'react-router';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/overlays';
import { useAuth } from '@/context/AuthContext';
import { ROLE_HOME, ROLE_LABELS, ROLE_TEXT } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { ROLE_ICONS } from './navigation';

const ORDER = ['member', 'gym_owner', 'trainer', 'nutritionist', 'admin'];

export function RoleSwitcher({ className, rail = false }) {
  const { roles, activeRole, setActiveRole } = useAuth();
  const navigate = useNavigate();
  const sorted = ORDER.filter((r) => roles.includes(r));
  const ActiveIcon = ROLE_ICONS[activeRole];

  if (sorted.length <= 1) {
    return (
      <div className={cn('flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm', rail && 'justify-center px-0', className)} title={rail ? ROLE_LABELS[activeRole] : undefined}>
        <ActiveIcon className={cn('size-[1.125rem] shrink-0', ROLE_TEXT[activeRole])} />
        {!rail && <span className="font-medium">{ROLE_LABELS[activeRole]}</span>}
        {rail && <span className="sr-only">{ROLE_LABELS[activeRole]}</span>}
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn('flex w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-left text-sm hover:bg-elevated', rail && 'justify-center px-0', className)}
        aria-label="Switch role"
        title={rail ? ROLE_LABELS[activeRole] : undefined}
      >
        <ActiveIcon className={cn('size-[1.125rem] shrink-0', ROLE_TEXT[activeRole])} />
        {!rail && (
          <>
            <span className="flex-1">
              <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">Viewing as</span>
              <span className="font-semibold">{ROLE_LABELS[activeRole]}</span>
            </span>
            <ChevronsUpDown className="size-4 text-muted-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Switch dashboard</DropdownMenuLabel>
        {sorted.map((role) => {
          const Icon = ROLE_ICONS[role];
          return (
            <DropdownMenuItem
              key={role}
              onSelect={() => {
                setActiveRole(role);
                navigate(ROLE_HOME[role]);
              }}
            >
              <Icon className={ROLE_TEXT[role]} />
              <span className="flex-1">{ROLE_LABELS[role]}</span>
              {role === activeRole && <Check className="text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
