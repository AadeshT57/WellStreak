import { useQuery } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { Link } from 'react-router';
import { api, unwrap } from '@/lib/api';
import { cn } from '@/lib/utils';

export const UNREAD_KEY = ['notifications', 'unread-count'];

/** Polls the unread count (Vercel-friendly alternative to a persistent socket). */
export function useUnreadCount() {
  return useQuery({
    queryKey: UNREAD_KEY,
    queryFn: async () => unwrap(await api.get('/notifications/unread-count')),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    staleTime: 15_000,
  });
}

export function NotificationBell({ className }) {
  const { data } = useUnreadCount();
  const nudges = useQuery({
    queryKey: ['fitness', 'nudges'],
    queryFn: async () => unwrap(await api.get('/fitness/nudges')),
    staleTime: 30_000,
  });
  const count = (data?.count || 0) + (nudges.data?.length || 0);
  return (
    <Link
      to="/app/notifications"
      className={cn('relative inline-flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-elevated hover:text-foreground', className)}
      aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
    >
      <Bell className="size-5" />
      {count > 0 && (
        <span className="absolute right-1.5 top-1.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
