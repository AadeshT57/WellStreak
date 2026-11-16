import { Bell, BellDot, CheckCheck, Inbox } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Card } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { cn, relativeTime } from '@/lib/utils';
import { UNREAD_KEY } from '@/components/layout/NotificationBell';
import { NudgeList } from '../member/daily';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [unreadOnly, setUnreadOnly] = useState('false');
  const [page, setPage] = useState(1);
  const query = useApi(['notifications', 'list'], '/notifications', { params: { unreadOnly, page, limit: 20 }, paged: true, placeholderData: (p) => p, refetchInterval: 60_000 });
  const nudges = useApi(['fitness', 'nudges'], '/fitness/nudges');
  const markRead = useAction((id) => api.patch(`/notifications/${id}/read`), { invalidate: [['notifications'], UNREAD_KEY], silent: true });
  const markAll = useAction(() => api.patch('/notifications/read-all'), { invalidate: [['notifications'], UNREAD_KEY] });

  const open = (n) => {
    if (!n.readAt) markRead.mutate(n._id);
    if (n.link?.startsWith('/')) navigate(n.link);
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates about memberships, connections, bookings and plans."
        actions={
          <Button variant="secondary" onClick={() => markAll.mutate()} loading={markAll.isPending}>
            {!markAll.isPending && <CheckCheck />} Mark all as read
          </Button>
        }
      />
      <Tabs
        value={unreadOnly}
        onValueChange={(v) => {
          setUnreadOnly(v);
          setPage(1);
        }}
        className="mb-4"
      >
        <TabsList>
          <TabsTrigger value="false">
            <Inbox /> All
          </TabsTrigger>
          <TabsTrigger value="true">
            <BellDot /> Unread
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="mb-4">
        <NudgeList nudges={nudges.data || []} />
      </div>
      <QueryState query={query} empty={<EmptyState icon={Bell} title={unreadOnly === 'true' ? "You're all caught up" : 'No notifications yet'} description="We'll let you know when something needs your attention." />}>
        {({ items, meta }) => (
          <>
            <Card className="divide-y divide-border overflow-hidden">
              {items.map((n) => (
                <button key={n._id} type="button" onClick={() => open(n)} className={cn('flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-elevated', !n.readAt && 'bg-primary/[0.03]')}>
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-primary')} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-sm', !n.readAt && 'font-semibold')}>{n.title}</span>
                    {n.body && <span className="mt-0.5 block text-sm text-muted-foreground">{n.body}</span>}
                    <span className="mt-1 block text-xs text-subtle">{relativeTime(n.createdAt)}</span>
                  </span>
                  {!n.readAt && <span className="sr-only">Unread</span>}
                </button>
              ))}
            </Card>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>
    </>
  );
}
