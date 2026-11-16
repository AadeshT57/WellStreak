import { Calendar, ChevronRight, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar, Badge, Card, Input, SearchClear } from '@/components/ui/primitives';
import { EmptyState, PageHeader, QueryState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { useApi } from '@/lib/hooks';
import { formatDate } from '@/lib/utils';
import { apiBase, appBase, proKey } from './shared';

export default function ProClientsPage({ type }) {
  const { timezone } = useAuth();
  const [q, setQ] = useState('');
  const query = useApi(proKey(type, 'clients'), `${apiBase(type)}/clients`);

  return (
    <>
      <PageHeader title="My clients" description="Members who accepted a connection with you. You only see the data each client chooses to share." />
      <QueryState query={query} empty={<EmptyState icon={Users} title="No clients yet" description="When members request a connection and you accept, they appear here. A verified profile with availability helps members find you." />}>
        {(clients) => {
          const term = q.trim().toLowerCase();
          const shown = term ? clients.filter((c) => c.member?.name?.toLowerCase().includes(term)) : clients;
          return (
            <>
              {clients.length > 6 && (
                <div className="relative mb-4 max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
                  <Input className={q ? 'pl-9 pr-9' : 'pl-9'} placeholder="Filter clients" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter clients" />
                  <SearchClear show={Boolean(q)} onClear={() => setQ('')} label="Clear filter" />
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {shown.map((c) => (
                  <Link key={c._id} to={`${appBase(type)}/clients/${c.member?._id}`} className="group">
                    <Card className="flex items-center gap-3 p-4 transition-colors group-hover:border-primary/40">
                      <Avatar src={c.avatar?.url} name={c.member?.name} className="size-11" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{c.member?.name || 'Former member'}</p>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Calendar className="size-3.5 shrink-0" aria-hidden />
                          Client since {formatDate(c.acceptedAt, timezone)}
                        </p>
                        <div className="mt-1.5">
                          <Badge tone={c.grantedPermissions?.length ? 'primary' : 'neutral'}>{c.grantedPermissions?.length ? `${c.grantedPermissions.length} data permissions` : 'No data shared'}</Badge>
                        </div>
                      </div>
                      <ChevronRight className="size-4 text-subtle group-hover:text-primary" aria-hidden />
                    </Card>
                  </Link>
                ))}
              </div>
              {!shown.length && <p className="text-sm text-muted-foreground">No clients match “{q}”.</p>}
            </>
          );
        }}
      </QueryState>
    </>
  );
}
