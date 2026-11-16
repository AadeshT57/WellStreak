import { Bookmark, Briefcase, Building2, Dumbbell, IndianRupee, LocateFixed, MapPin, Search, Utensils, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Avatar, Badge, Card, Input, SearchClear, Select } from '@/components/ui/primitives';
import { EmptyState, LoadingCards, PageHeader, Pagination, QueryState } from '@/components/ui/states';
import { PLAN_TYPES } from '@/lib/constants';
import { useApi } from '@/lib/hooks';
import { cn, formatCurrency } from '@/lib/utils';
import { SaveToggle, useSaved } from '../member/daily';

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function SearchInput({ value, onChange, placeholder, className }) {
  return (
    <div className={cn('relative w-full', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn('pl-9', value && 'pr-9')} aria-label={placeholder} />
      <SearchClear show={Boolean(value)} onClear={() => onChange('')} />
    </div>
  );
}

function GymsTab() {
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [planType, setPlanType] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [facilities, setFacilities] = useState([]);
  const [coords, setCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [permission, setPermission] = useState('unknown');
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q);
  const debouncedPrice = useDebounced(maxPrice);
  const filters = useApi(['gyms', 'filters'], '/gyms/filters', { staleTime: 10 * 60_000 });
  const params = { q: debouncedQ, city, planType, maxPrice: debouncedPrice, facilities: facilities.join(','), page, limit: 12, ...(coords ? { lat: coords.lat, lng: coords.lng, radiusKm: 15 } : {}) };
  const query = useApi(['gyms', 'list'], '/gyms', { params, paged: true, placeholderData: (p) => p });

  useEffect(() => setPage(1), [debouncedQ, city, planType, debouncedPrice, facilities, coords]);

  useEffect(() => {
    let status;
    let active = true;
    if (!navigator.permissions?.query) {
      setPermission('prompt');
      return undefined;
    }
    navigator.permissions.query({ name: 'geolocation' }).then((result) => {
      if (!active) return;
      status = result;
      setPermission(result.state);
      result.onchange = () => setPermission(result.state);
    }).catch(() => {
      if (active) setPermission('prompt');
    });
    return () => {
      active = false;
      if (status) status.onchange = null;
    };
  }, []);

  // Call getCurrentPosition only while Chrome is still willing to ask or has already allowed it.
  // Calling it after a block opens the "Location access denied" bubble instead of Allow / Deny.
  // The position is used for this search only and is never stored.
  const nearMe = () => {
    if (coords) {
      setCoords(null);
      return;
    }
    if (!navigator.geolocation) {
      toast.error('Location is not available in this browser.', { id: 'near-me' });
      return;
    }
    if (permission === 'denied') {
      toast.error('Location is blocked for this site. Set Location to Ask in the address bar, then press Near me again.', { id: 'near-me' });
      return;
    }
    const started = performance.now();
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPermission('granted');
        setCoords({ lat: Number(pos.coords.latitude.toFixed(3)), lng: Number(pos.coords.longitude.toFixed(3)) });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code !== err.PERMISSION_DENIED) return;
        setPermission('denied');
        if (performance.now() - started > 500) {
          toast.error('Location permission was denied. You can still filter by city.', { id: 'near-me' });
        }
      },
    );
  };

  const toggleFacility = (f) => setFacilities((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));

  return (
    <>
      <div className="mb-3 space-y-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search gyms by name" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Select className="min-w-0" value={city} onChange={(e) => setCity(e.target.value)} options={(filters.data?.cities || []).map((c) => ({ value: c.city, label: `${c.city} (${c.count})` }))} placeholder="All cities" aria-label="City" />
          <Select className="min-w-0" value={planType} onChange={(e) => setPlanType(e.target.value)} options={PLAN_TYPES} placeholder="Any plan" aria-label="Plan type" />
          <Input className="min-w-0" type="number" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Max price" aria-label="Maximum price" />
          <Button variant={coords ? 'default' : 'secondary'} onClick={nearMe} loading={locating} disabled={permission === 'unknown'}>
            {!locating && <LocateFixed />} {coords ? 'Near me · on' : 'Near me'}
          </Button>
        </div>
      </div>
      {filters.data?.facilities?.length > 0 && (
        <div className="scrollbar-thin mb-5 flex gap-2 overflow-x-auto pb-1">
          {filters.data.facilities.map((f) => (
            <button key={f} type="button" aria-pressed={facilities.includes(f)} onClick={() => toggleFacility(f)} className={cn('shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors', facilities.includes(f) ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted-foreground hover:text-foreground')}>
              {f}
            </button>
          ))}
          {facilities.length > 0 && (
            <button type="button" onClick={() => setFacilities([])} className="inline-flex shrink-0 cursor-pointer items-center gap-1 px-2 text-xs text-muted-foreground hover:text-foreground">
              <X className="size-3" aria-hidden /> Clear
            </button>
          )}
        </div>
      )}
      <QueryState query={query} loading={<LoadingCards count={6} />} empty={<EmptyState icon={Building2} title="No gyms match your filters" description={coords ? 'No verified gyms within 15 km. Try turning off "Near me" or searching by city.' : 'Try a different search or clear some filters.'} />}>
        {({ items, meta }) => (
          <>
            <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((g) => (
                <div key={g._id} className="relative flex h-full flex-col">
                <SaveToggle kind="gym" target={g._id} className="absolute right-3 top-3 z-10 bg-card/90" />
                <Link to={`/app/discover/gyms/${g._id}`} className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/50">
                  <div className="relative h-32 shrink-0 bg-elevated">
                    {g.coverImage?.url ? <img src={g.coverImage.url} alt="" className="size-full object-cover" loading="lazy" /> : <div className="flex size-full items-center justify-center bg-gradient-to-br from-primary/15 to-transparent"><Building2 className="size-8 text-primary/60" aria-hidden /></div>}
                    <Avatar src={g.logo?.url} name={g.name} className="absolute -bottom-5 left-4 size-12 rounded-lg border-2 border-card" />
                  </div>
                  <div className="flex flex-1 flex-col p-4 pt-7">
                    <h3 className="line-clamp-1 font-semibold group-hover:text-primary">{g.name}</h3>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">{g.address?.city}{g.address?.state ? `, ${g.address.state}` : ''}</span>
                    </p>
                    <div className="mt-3 flex min-h-14 flex-wrap content-start gap-1">
                      {g.facilities?.slice(0, 3).map((f) => (
                        <Badge key={f}>{f}</Badge>
                      ))}
                      {g.facilities?.length > 3 && <Badge>+{g.facilities.length - 3}</Badge>}
                    </div>
                    <p className="mt-auto flex items-center gap-1.5 pt-3 text-sm">
                      <IndianRupee className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                      {g.pricing ? <span>From <span className="font-semibold text-primary">{formatCurrency(g.pricing.minPrice, g.pricing.currency)}</span> · {g.pricing.plans} plan{g.pricing.plans === 1 ? '' : 's'}</span> : <span className="text-muted-foreground">Plans coming soon</span>}
                    </p>
                  </div>
                </Link>
                </div>
              ))}
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>
    </>
  );
}

function ProfessionalsTab({ type }) {
  const base = type === 'trainer' ? '/trainers' : '/nutritionists';
  const [q, setQ] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [city, setCity] = useState('');
  const [minExperience, setMinExperience] = useState('');
  const [mode, setMode] = useState('');
  const [sort, setSort] = useState('experience');
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q);
  const filters = useApi([type, 'filters'], `${base}/filters`, { staleTime: 10 * 60_000 });
  const query = useApi([type, 'list'], base, { params: { q: debouncedQ, specialization, city, minExperience, mode, sort, page, limit: 12 }, paged: true, placeholderData: (p) => p });
  useEffect(() => setPage(1), [debouncedQ, specialization, city, minExperience, mode, sort]);
  const Icon = type === 'trainer' ? Dumbbell : Utensils;

  return (
    <>
      <div className="mb-5 space-y-2">
        <SearchInput value={q} onChange={setQ} placeholder={`Search ${type}s by name`} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <Select className="min-w-0" value={specialization} onChange={(e) => setSpecialization(e.target.value)} options={(filters.data?.specializations || []).map((s) => ({ value: s, label: s }))} placeholder="Any specialization" aria-label="Specialization" />
          <Select className="min-w-0" value={city} onChange={(e) => setCity(e.target.value)} options={(filters.data?.cities || []).map((s) => ({ value: s, label: s }))} placeholder="Any city" aria-label="City" />
          <Select className="min-w-0" value={minExperience} onChange={(e) => setMinExperience(e.target.value)} options={[1, 3, 5, 10].map((n) => ({ value: n, label: `${n}+ years` }))} placeholder="Any experience" aria-label="Experience" />
          <Select className="min-w-0" value={mode} onChange={(e) => setMode(e.target.value)} options={[{ value: 'online', label: 'Online' }, { value: 'in_person', label: 'In person' }]} placeholder="Any mode" aria-label="Session mode" />
          <Select className="min-w-0" value={sort} onChange={(e) => setSort(e.target.value)} options={[{ value: 'experience', label: 'Most experienced' }, { value: 'fee', label: 'Lowest fee' }, { value: 'name', label: 'Name' }]} aria-label="Sort" />
        </div>
      </div>
      <QueryState query={query} loading={<LoadingCards count={6} />} empty={<EmptyState icon={Icon} title={`No ${type}s match`} description="Try widening your filters. Only verified professionals are listed." />}>
        {({ items, meta }) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((p) => (
                <div key={p._id} className="relative">
                <SaveToggle kind={type} target={p.user} className="absolute right-3 top-3 z-10" />
                <Link to={`/app/discover/${type}s/${p.user}`} className="group block rounded-lg border border-border bg-card p-5 pr-24 transition-colors hover:border-primary/50">
                  <div className="flex items-start gap-3">
                    <Avatar src={p.avatar?.url} name={p.account?.name} className="size-14" />
                    <div className="min-w-0">
                      <h3 className="font-semibold group-hover:text-primary">{p.account?.name}</h3>
                      {p.headline && <p className="line-clamp-2 text-xs text-muted-foreground">{p.headline}</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {p.specializations?.slice(0, 3).map((s) => (
                      <Badge key={s} tone="primary">
                        {s}
                      </Badge>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Briefcase className="size-3.5" aria-hidden />
                      {p.experienceYears} yrs{p.city ? ` · ${p.city}` : ''}
                    </span>
                    <span className="font-semibold">{p.fee ? `${formatCurrency(p.fee, p.currency)}/session` : 'Free consult'}</span>
                  </div>
                  <div className="mt-2 flex gap-1.5 text-[11px] text-subtle">
                    {p.offersOnline && <span>Online</span>}
                    {p.offersOnline && p.offersInPerson && <span>·</span>}
                    {p.offersInPerson && <span>In person</span>}
                  </div>
                </Link>
                </div>
              ))}
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>
    </>
  );
}

function SavedTab() {
  const { items, pending } = useSaved();
  if (pending) return <LoadingCards count={3} />;
  if (!items.length) return <EmptyState icon={Bookmark} title="Nothing saved yet" description="Save a gym, trainer or nutritionist from Discover and it will stay in this list." />;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item._id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
          <Link to={item.to} className="min-w-0">
            <p className="truncate font-semibold">{item.name}</p>
            <p className="text-xs text-muted-foreground">{item.subtitle}</p>
          </Link>
          <SaveToggle kind={item.kind} target={item.target} />
        </div>
      ))}
    </div>
  );
}

export default function DiscoverPage() {
  const [params, setParams] = useSearchParams();
  const tab = ['gyms', 'trainers', 'nutritionists', 'saved'].includes(params.get('tab')) ? params.get('tab') : 'gyms';
  return (
    <>
      <PageHeader title="Discover" description="Find verified gyms, trainers and nutritionists. Connect only when you're ready." />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="gyms">
            <Building2 /> Gyms
          </TabsTrigger>
          <TabsTrigger value="trainers">
            <Dumbbell /> Trainers
          </TabsTrigger>
          <TabsTrigger value="nutritionists">
            <Utensils /> Nutritionists
          </TabsTrigger>
          <TabsTrigger value="saved">
            <Bookmark /> Saved
          </TabsTrigger>
        </TabsList>
        <TabsContent value="gyms">
          <GymsTab />
        </TabsContent>
        <TabsContent value="trainers">
          <ProfessionalsTab type="trainer" />
        </TabsContent>
        <TabsContent value="nutritionists">
          <ProfessionalsTab type="nutritionist" />
        </TabsContent>
        <TabsContent value="saved">
          <SavedTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
