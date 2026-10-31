import { CalendarClock, CalendarOff, CalendarPlus, Save, Timer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Select } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { DAYS, TIMEZONES } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { browserTimeZone, todayKey } from '@/lib/utils';
import { proKey } from './shared';

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function toForm(a, fallbackTz) {
  return {
    timezone: a.timezone && a.timezone !== 'UTC' ? a.timezone : fallbackTz,
    sessionDurationMinutes: String(a.sessionDurationMinutes ?? 60),
    bufferMinutes: String(a.bufferMinutes ?? 0),
    weekly: (a.weekly || []).map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end })),
    blockedDates: (a.blockedDates || []).map(({ date, reason }) => ({ date, reason: reason || '' })),
  };
}

function overlapError(weekly) {
  for (const d of WEEK_ORDER) {
    const list = weekly.filter((w) => w.dayOfWeek === d);
    for (const w of list) if (w.start >= w.end) return `${DAYS[d]}: each window must end after it starts`;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i].start < list[j].end && list[j].start < list[i].end) return `${DAYS[d]}: windows overlap`;
  }
  return null;
}

function ScheduleForm({ type, initial }) {
  const [form, setForm] = useState(initial);
  const [blocked, setBlocked] = useState({ date: '', reason: '' });
  const save = useAction((body) => api.put('/availability/me', body), { invalidate: [proKey(type, 'availability')], success: 'Availability saved' });
  const error = overlapError(form.weekly);

  const addWindow = (dayOfWeek) => setForm((f) => ({ ...f, weekly: [...f.weekly, { dayOfWeek, start: '09:00', end: '17:00' }] }));
  const updateWindow = (idx, patch) => setForm((f) => ({ ...f, weekly: f.weekly.map((w, i) => (i === idx ? { ...w, ...patch } : w)) }));
  const removeWindow = (idx) => setForm((f) => ({ ...f, weekly: f.weekly.filter((_, i) => i !== idx) }));

  const submit = (e) => {
    e.preventDefault();
    if (error) return;
    save.mutate({
      type,
      timezone: form.timezone,
      sessionDurationMinutes: Number(form.sessionDurationMinutes),
      bufferMinutes: Number(form.bufferMinutes) || 0,
      weekly: form.weekly,
      blockedDates: form.blockedDates.map((b) => ({ date: b.date, ...(b.reason.trim() ? { reason: b.reason.trim() } : {}) })),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle icon={Timer}>Session settings</CardTitle>
          <CardDescription>Clients see bookable slots generated from your weekly hours in this timezone.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Timezone</span>
            <Select value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} options={TIMEZONES.map((t) => ({ value: t, label: t }))} />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Session length (minutes)</span>
            <Input type="number" min="15" max="240" step="5" value={form.sessionDurationMinutes} onChange={(e) => setForm({ ...form, sessionDurationMinutes: e.target.value })} required />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Buffer between sessions</span>
            <Input type="number" min="0" max="120" step="5" value={form.bufferMinutes} onChange={(e) => setForm({ ...form, bufferMinutes: e.target.value })} />
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle icon={CalendarClock}>Weekly hours</CardTitle>
          <CardDescription>Add one or more windows per day. Days without windows are unavailable.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {WEEK_ORDER.map((d) => {
            const windows = form.weekly.map((w, idx) => ({ ...w, idx })).filter((w) => w.dayOfWeek === d);
            return (
              <div key={d} className="flex flex-col gap-2 border-b border-border/60 pb-3 last:border-0 sm:flex-row sm:items-start">
                <p className="w-28 shrink-0 pt-2 text-sm font-medium">{DAYS[d]}</p>
                <div className="flex-1 space-y-2">
                  {windows.length === 0 && <p className="pt-2 text-sm text-subtle">Unavailable</p>}
                  {windows.map((w) => (
                    <div key={w.idx} className="flex items-center gap-2">
                      <Input type="time" className="w-32" value={w.start} onChange={(e) => updateWindow(w.idx, { start: e.target.value })} aria-label={`${DAYS[d]} start`} required />
                      <span className="text-muted-foreground">–</span>
                      <Input type="time" className="w-32" value={w.end} onChange={(e) => updateWindow(w.idx, { end: e.target.value })} aria-label={`${DAYS[d]} end`} required />
                      <Button size="icon-sm" variant="ghost" aria-label="Remove window" onClick={() => removeWindow(w.idx)}>
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                </div>
                <Button size="sm" variant="ghost" onClick={() => addWindow(d)}>
                  <CalendarPlus /> Add hours
                </Button>
              </div>
            );
          })}
          {error && <p className="text-sm text-danger">{error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle icon={CalendarOff}>Blocked dates</CardTitle>
          <CardDescription>Holidays or days off. Existing bookings on these dates are not cancelled automatically.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input type="date" min={todayKey(form.timezone)} className="sm:w-44" value={blocked.date} onChange={(e) => setBlocked({ ...blocked, date: e.target.value })} aria-label="Blocked date" />
            <Input placeholder="Reason (optional, private)" maxLength={200} value={blocked.reason} onChange={(e) => setBlocked({ ...blocked, reason: e.target.value })} aria-label="Reason" />
            <Button
              variant="secondary"
              disabled={!blocked.date || form.blockedDates.some((b) => b.date === blocked.date)}
              onClick={() => {
                setForm((f) => ({ ...f, blockedDates: [...f.blockedDates, blocked].sort((a, b) => a.date.localeCompare(b.date)) }));
                setBlocked({ date: '', reason: '' });
              }}
            >
              <CalendarOff /> Block
            </Button>
          </div>
          {form.blockedDates.length ? (
            <ul className="divide-y divide-border text-sm">
              {form.blockedDates.map((b) => (
                <li key={b.date} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {b.date}
                    {b.reason && <span className="text-muted-foreground"> · {b.reason}</span>}
                  </span>
                  <Button size="icon-sm" variant="ghost" aria-label={`Unblock ${b.date}`} onClick={() => setForm((f) => ({ ...f, blockedDates: f.blockedDates.filter((x) => x.date !== b.date) }))}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No blocked dates.</p>
          )}
        </CardContent>
      </Card>

      <div className="sticky bottom-20 flex justify-end md:bottom-4">
        <Button type="submit" size="lg" loading={save.isPending} disabled={Boolean(error)}>
          {!save.isPending && <Save />} Save availability
        </Button>
      </div>
    </form>
  );
}

export default function ProSchedulePage({ type }) {
  const { timezone } = useAuth();
  // No background refetch: it would remount the form and discard unsaved edits.
  const query = useApi(proKey(type, 'availability'), '/availability/me', { params: { type }, refetchOnWindowFocus: false, staleTime: Infinity });
  return (
    <>
      <PageHeader title="Schedule" description="Set when clients can book sessions with you. Bookings are conflict-checked on the server." />
      <QueryState query={query} loading={<LoadingCards count={3} />}>
        {(a) => <ScheduleForm key={query.dataUpdatedAt} type={type} initial={toForm(a, timezone || browserTimeZone())} />}
      </QueryState>
    </>
  );
}
