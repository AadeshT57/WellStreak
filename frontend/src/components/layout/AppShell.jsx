import { LogOut, MailCheck, MailWarning, Menu, PanelLeftClose, PanelLeftOpen, UserCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { toast } from 'sonner';
import { ThemeToggle } from '@/components/ThemeControls';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/overlays';
import { Avatar } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { api, apiError } from '@/lib/api';
import { usePlatformConfig } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Logo } from './Logo';
import { NAVIGATION } from './navigation';
import { NotificationBell } from './NotificationBell';
import { RoleSwitcher } from './RoleSwitcher';

const SIDEBAR_KEY = 'fs-sidebar-collapsed';

function readCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}

function NavItem({ item, onNavigate, compact = false, rail = false }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={rail ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-3 rounded-md px-3 py-[0.5625rem] text-sm font-semibold transition-colors',
          isActive ? 'bg-primary-soft text-primary' : 'text-muted-foreground hover:bg-elevated hover:text-foreground',
          compact && 'flex-col gap-1 px-1 py-1.5 text-[11px] font-medium',
          rail && 'justify-center px-0',
        )
      }
    >
      <Icon className={cn('shrink-0', compact ? 'size-5' : 'size-[1.125rem]')} />
      <span className={cn(compact && 'max-w-16 truncate', rail && 'sr-only')}>{item.label}</span>
    </NavLink>
  );
}

function VerifyEmailBanner() {
  const { user } = useAuth();
  const [sending, setSending] = useState(false);
  if (!user || user.emailVerified) return null;
  const resend = async () => {
    setSending(true);
    try {
      await api.post('/auth/resend-verification');
      toast.success('Verification email sent. Check your inbox.');
    } catch (err) {
      toast.error(apiError(err).message);
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-warning/20 bg-warning/10 px-4 py-2.5 text-sm text-warning sm:px-6">
      <MailWarning className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">Verify your email to request memberships, connect with professionals and book sessions.</span>
      <Button size="sm" variant="secondary" loading={sending} onClick={resend}>
        {!sending && <MailCheck />} Resend email
      </Button>
    </div>
  );
}

function AnnouncementBanner() {
  const { data } = usePlatformConfig();
  if (!data?.announcementBanner) return null;
  return <div className="border-b border-primary/20 bg-primary-soft px-4 py-2 text-center text-sm text-primary">{data.announcementBanner}</div>;
}

function UserMenu() {
  const { user, profile, logout } = useAuth();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="cursor-pointer rounded-full" aria-label="Account menu">
        <Avatar src={profile?.avatar?.url} name={user?.name} className="size-9" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>
          <span className="block font-medium text-foreground">{user?.name}</span>
          <span className="block truncate">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/app/profile">
            <UserCircle /> Account & settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => logout().then(() => toast.success('Signed out'))}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell() {
  const { activeRole, adminCan } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const location = useLocation();
  const items = (NAVIGATION[activeRole] || NAVIGATION.member).filter((i) => !i.permission || adminCan(i.permission));
  const primary = items.filter((i) => i.primary).slice(0, 4);
  const current = [...items].sort((a, b) => b.to.length - a.to.length).find((i) => (i.end ? location.pathname === i.to : location.pathname.startsWith(i.to)));
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  const toggleSidebar = () => {
    setCollapsed((open) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, open ? '0' : '1');
      } catch {
        // The choice lasts for this visit when storage is blocked.
      }
      return !open;
    });
  };

  return (
    <div className={cn('min-h-dvh lg:grid lg:grid-rows-[3.75rem_minmax(0,1fr)] lg:transition-[grid-template-columns] lg:duration-200', collapsed ? 'lg:grid-cols-[4.5rem_1fr]' : 'lg:grid-cols-[16rem_1fr]')}>
      <title>{current ? `${current.label} · WellStreak` : 'WellStreak'}</title>
      <a href="#main-content" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex h-15 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur lg:col-span-2 lg:px-4">
        <button
          type="button"
          className="hidden size-10 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-elevated lg:inline-flex"
          onClick={toggleSidebar}
          aria-expanded={!collapsed}
          aria-controls="primary-nav"
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
        >
          <ToggleIcon className="size-5" aria-hidden />
        </button>
        <Link to="/app" aria-label="WellStreak home" className="min-w-0">
          <Logo />
        </Link>
        <div className="flex-1" />
        <ThemeToggle />
        <NotificationBell />
        <UserMenu />
      </header>

      {/* Desktop sidebar */}
      <aside id="primary-nav" className="sticky top-15 hidden h-[calc(100dvh-3.75rem)] flex-col overflow-x-hidden border-r border-border bg-card/40 lg:flex">
        <div className={cn('pb-3 pt-4', collapsed ? 'px-2' : 'px-3')}>
          <RoleSwitcher rail={collapsed} />
        </div>
        <nav className={cn('scrollbar-thin flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden pb-4', collapsed ? 'px-2' : 'px-3')} aria-label="Main">
          {items.map((item, index) => (
            <div key={item.to}>
              {item.group === 'more' && items[index - 1]?.group !== 'more' &&
                (collapsed ? (
                  <div className="mx-2 my-3 h-px bg-border" role="separator" />
                ) : (
                  <p className="px-3 pb-1 pt-4 text-xs font-bold uppercase tracking-[0.1em] text-subtle">More</p>
                ))}
              <NavItem item={item} rail={collapsed} />
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col">
        <AnnouncementBanner />
        <VerifyEmailBanner />

        <main id="main-content" tabIndex={-1} className="w-full flex-1 px-4 pb-28 pt-6 focus:outline-none sm:px-8 lg:pb-10 lg:pt-8">
          <div key={location.pathname} className="mx-auto w-full max-w-6xl animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur safe-bottom lg:hidden" aria-label="Primary">
        <div className="grid grid-cols-5 px-1 py-1">
          {primary.map((item) => (
            <NavItem key={item.to} item={item} compact />
          ))}
          <button type="button" onClick={() => setMenuOpen(true)} className="flex cursor-pointer flex-col items-center gap-1 rounded-md px-1 py-1.5 text-[11px] font-medium text-muted-foreground">
            <Menu className="size-5" />
            More
          </button>
        </div>
      </nav>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent title="Menu">
          <RoleSwitcher className="mb-4" />
          <nav className="grid grid-cols-2 gap-1" aria-label="All sections">
            {items.map((item) => (
              <NavItem key={item.to} item={item} onNavigate={() => setMenuOpen(false)} />
            ))}
          </nav>
        </DialogContent>
      </Dialog>
    </div>
  );
}
