import { BookmarkPlus, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input, SearchClear } from '@/components/ui/primitives';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { titleCase } from '@/lib/utils';

function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Searchable exercise library (system + the user's own custom exercises). */
export function ExercisePicker({ onPick, category }) {
  const [q, setQ] = useState('');
  const debounced = useDebounced(q.trim());
  const query = useApi(['exercises'], '/fitness/exercises', { params: { q: debounced, limit: 30 }, paged: true, staleTime: 5 * 60_000 });
  const saveCustom = useAction(
    (name) => api.post('/fitness/exercises', { name, category: category || 'other' }),
    { invalidate: [['exercises']], onSuccess: (ex) => pick({ _id: ex._id, name: ex.name }) },
  );

  const pick = (ex) => {
    onPick(ex);
    setQ('');
  };
  const items = query.data?.items || [];
  const exact = items.some((e) => e.name.toLowerCase() === debounced.toLowerCase());

  return (
    <div className="rounded-md border border-border bg-background p-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercises, e.g. squat" className={q ? 'pl-9 pr-9' : 'pl-9'} aria-label="Search exercise library" />
        <SearchClear show={Boolean(q)} onClear={() => setQ('')} />
      </div>
      <div className="scrollbar-thin mt-2 max-h-48 overflow-y-auto">
        {query.isPending ? (
          <p className="p-2 text-sm text-muted-foreground">Loading library…</p>
        ) : (
          <ul className="space-y-0.5">
            {items.map((ex) => (
              <li key={ex._id}>
                <button type="button" onClick={() => pick({ _id: ex._id, name: ex.name })} className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-elevated">
                  <span>{ex.name}</span>
                  <span className="text-xs text-subtle">
                    {titleCase(ex.category)}
                    {!ex.isSystem && ' · custom'}
                  </span>
                </button>
              </li>
            ))}
            {!items.length && <li className="p-2 text-sm text-muted-foreground">No matches in the library.</li>}
          </ul>
        )}
      </div>
      {debounced && !exact && (
        <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-2">
          <Button size="sm" variant="secondary" onClick={() => pick({ name: debounced })}>
            <Plus /> Add “{debounced}” once
          </Button>
          <Button size="sm" variant="ghost" loading={saveCustom.isPending} onClick={() => saveCustom.mutate(debounced)}>
            {!saveCustom.isPending && <BookmarkPlus />} Save to my library
          </Button>
        </div>
      )}
    </div>
  );
}
