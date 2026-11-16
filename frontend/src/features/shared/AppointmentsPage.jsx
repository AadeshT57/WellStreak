import { CalendarCheck, CalendarClock, CalendarPlus, CalendarX, Check, CheckCircle2, ChevronRight, Clock, Globe, History, Inbox, MapPin, Save, Search, Send, Users, UserX, Video, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, Tabs, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { Avatar, Badge, Card, Input, Textarea } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatCurrency, formatDate, formatTime, titleCase } from '@/lib/utils';
import { SlotPicker } from './SlotPicker';

const INVALIDATE = [['bookings'], ['slots'], ['fitness', 'dashboard'], ['pro-dashboard']];

function RescheduleDialog({ booking, onOpenChange }) {
  const [slot, setSlot] = useState(null);
  const [reason, setReason] = useState('');
  const propose = useAction((body) => api.patch(`/bookings/${booking._id}`, body), { invalidate: INVALIDATE, success: 'New time proposed', onSuccess: () => onOpenChange(false) });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title="Propose a new time"
        description="The other party must accept the new time. Until then, the original time stays reserved."
        footer={
          <Button disabled={!slot} loading={propose.isPending} onClick={() => propose.mutate({ action: 'propose_reschedule', startAt: slot, ...(reason.trim() ? { reason: reason.trim() } : {}) })}>
            {!propose.isPending && <Send />} Send proposal
          </Button>
        }
      >
        <div className="space-y-4">
          <SlotPicker professionalId={booking.professional._id} type={booking.professionalType} value={slot} onChange={setSlot} />
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Reason (optional)</span>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </label>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DetailsDialog({ booking, action, onOpenChange }) {
  const [meetingLink, setMeetingLink] = useState(booking.meetingLink || '');
  const [location, setLocation] = useState(booking.location || '');
  const [note, setNote] = useState(booking.professionalNote || '');
  const save = useAction((body) => api.patch(`/bookings/${booking._id}`, body), { invalidate: INVALIDATE, onSuccess: () => onOpenChange(false) });
  const confirming = action === 'confirm';
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title={confirming ? 'Confirm appointment' : 'Appointment details'}
        description={confirming ? 'Optionally add the location or meeting link now — you can update it later.' : undefined}
        footer={
          <Button type="submit" form="appointment-form" loading={save.isPending}>
            {!save.isPending && (confirming ? <Check /> : <Save />)}
            {confirming ? 'Confirm' : 'Save'}
          </Button>
        }
      >
        <form
          id="appointment-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ action, ...(meetingLink.trim() ? { meetingLink: meetingLink.trim() } : {}), ...(location.trim() ? { location: location.trim() } : {}), ...(!confirming && note.trim() ? { note: note.trim() } : {}) });
          }}
        >
          {booking.mode === 'online' ? (
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Meeting link</span>
              <Input type="url" value={meetingLink} onChange={(e) => setMeetingLink(e.target.value)} placeholder="https://meet.example.com/…" />
            </label>
          ) : (
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Location</span>
              <Input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={300} placeholder="Gym name, address or room" />
            </label>
          )}
          {!confirming && (
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Note for the member</span>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
            </label>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BookingCard({ b, as, onReschedule, onDetails }) {
  const { user, timezone } = useAuth();
  const isPro = as === 'professional';
  const other = isPro ? b.member : b.professional;
  const act = useAction(({ action, ...rest }) => api.patch(`/bookings/${b._id}`, { action, ...rest }), { invalidate: INVALIDATE });
  const cancel = useAction((reason) => api.post(`/bookings/${b._id}/cancel`, reason ? { reason } : {}), { invalidate: INVALIDATE });
  const started = new Date(b.startAt) <= new Date();
  const proposal = b.rescheduleProposal;
  const proposalByMe = proposal?.proposedBy === user?._id;
  const blocking = ['requested', 'confirmed', 'reschedule_requested'].includes(b.status);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex w-16 shrink-0 flex-col items-center rounded-md bg-background py-2 text-center">
          <span className="text-[11px] font-semibold uppercase text-primary">{formatDate(b.startAt, timezone, { month: 'short' })}</span>
          <span className="text-2xl font-bold leading-none">{formatDate(b.startAt, timezone, { day: 'numeric' })}</span>
          <span className="text-[11px] text-muted-foreground">{formatDate(b.startAt, timezone, { weekday: 'short' })}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Avatar name={other?.name} className="size-6 text-[10px]" />
            <p className="font-semibold">{other?.name}</p>
            <StatusBadge status={b.status} />
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-3.5 shrink-0" aria-hidden />
            {formatTime(b.startAt, timezone)} – {formatTime(b.endAt, timezone)} · {b.professionalType === 'trainer' ? 'Training session' : 'Nutrition consultation'} · {b.fee ? formatCurrency(b.fee, b.currency) : 'No fee'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            <Badge>{b.mode === 'online' ? <Globe className="size-3" aria-hidden /> : <MapPin className="size-3" aria-hidden />} {titleCase(b.mode)}</Badge>
            {b.location && <Badge>{b.location}</Badge>}
            {b.meetingLink && b.status === 'confirmed' && (
              <a href={b.meetingLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 font-medium text-primary hover:underline">
                <Video className="size-3" aria-hidden /> Join link
              </a>
            )}
          </div>
          {b.memberNote && <p className="mt-2 text-sm text-muted-foreground"><span className="text-subtle">Member note:</span> {b.memberNote}</p>}
          {b.professionalNote && <p className="mt-1 text-sm text-muted-foreground"><span className="text-subtle">Professional note:</span> {b.professionalNote}</p>}
          {b.cancellationReason && <p className="mt-1 text-sm text-muted-foreground"><span className="text-subtle">Cancellation reason:</span> {b.cancellationReason}</p>}
          {proposal?.startAt && b.status === 'reschedule_requested' && (
            <div className="mt-3 rounded-md border border-warning/30 bg-warning/5 p-3 text-sm">
              <p>
                <CalendarClock className="mr-1 inline size-4 text-warning" aria-hidden />
                {proposalByMe ? 'You proposed' : `${other?.name} proposed`} <span className="font-semibold">{formatDate(proposal.startAt, timezone, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                {proposal.reason && <span className="text-muted-foreground"> — {proposal.reason}</span>}
              </p>
              {!proposalByMe && (
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={() => act.mutate({ action: 'accept_reschedule' })} loading={act.isPending && act.variables?.action === 'accept_reschedule'}>
                    {!(act.isPending && act.variables?.action === 'accept_reschedule') && <Check />} Accept new time
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => act.mutate({ action: 'decline_reschedule' })}>
                    <XCircle /> Keep original
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2 sm:max-w-[16rem] sm:justify-end">
          {isPro && b.status === 'requested' && (
            <>
              <Button size="sm" onClick={() => onDetails(b, 'confirm')}>
                <Check /> Confirm
              </Button>
              <ConfirmButton size="sm" variant="secondary" title="Decline this request?" confirmLabel="Decline" confirmIcon={XCircle} destructive withReason onConfirm={(reason) => act.mutateAsync({ action: 'reject', ...(reason ? { reason } : {}) })}>
                <XCircle /> Decline
              </ConfirmButton>
            </>
          )}
          {isPro && b.status === 'confirmed' && started && (
            <>
              <Button size="sm" onClick={() => act.mutate({ action: 'complete' })} loading={act.isPending && act.variables?.action === 'complete'}>
                {!(act.isPending && act.variables?.action === 'complete') && <CheckCircle2 />} Mark complete
              </Button>
              <Button size="sm" variant="secondary" onClick={() => act.mutate({ action: 'no_show' })}>
                <UserX /> No-show
              </Button>
            </>
          )}
          {isPro && ['requested', 'confirmed'].includes(b.status) && !started && (
            <Button size="sm" variant="ghost" onClick={() => onDetails(b, 'update_details')}>
              Details <ChevronRight />
            </Button>
          )}
          {['requested', 'confirmed'].includes(b.status) && !started && (
            <Button size="sm" variant="ghost" onClick={() => onReschedule(b)}>
              <CalendarClock /> Reschedule
            </Button>
          )}
          {blocking && !started && (
            <ConfirmButton size="sm" variant="ghost" title="Cancel this appointment?" description="The other party will be notified by email." confirmLabel="Cancel appointment" confirmIcon={CalendarX} destructive withReason onConfirm={(reason) => cancel.mutateAsync(reason)}>
              <CalendarX /> Cancel
            </ConfirmButton>
          )}
        </div>
      </div>
    </Card>
  );
}

function BookingList({ as }) {
  const { activeRole, hasRole } = useAuth();
  const [view, setView] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [reschedule, setReschedule] = useState(null);
  const [details, setDetails] = useState(null);
  const params = view === 'upcoming' ? { as, upcoming: 'true', status: 'requested,confirmed,reschedule_requested', page, limit: 10 } : view === 'requests' ? { as, status: 'requested,reschedule_requested', page, limit: 10 } : { as, page, limit: 10 };
  const query = useApi(['bookings', as, view], '/bookings', { params, paged: true, placeholderData: (p) => p });

  return (
    <>
      <Tabs
        value={view}
        onValueChange={(v) => {
          setView(v);
          setPage(1);
        }}
        className="mb-4"
      >
        <TabsList>
          <TabsTrigger value="upcoming">
            <CalendarClock /> Upcoming
          </TabsTrigger>
          {as === 'professional' && (
            <TabsTrigger value="requests">
              <Inbox /> Needs action
            </TabsTrigger>
          )}
          <TabsTrigger value="all">
            <History /> History
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <QueryState
        query={query}
        empty={
          <EmptyState
            icon={CalendarCheck}
            title={view === 'upcoming' ? 'No upcoming appointments' : 'Nothing here yet'}
            description={as === 'member' ? 'Book sessions with verified trainers and nutritionists from Discover.' : 'Publish your availability so members can book you.'}
            action={
              <Button asChild variant="secondary">
                <Link to={as === 'member' ? '/app/discover?tab=trainers' : `/app/${activeRole === 'nutritionist' || !hasRole('trainer') ? 'nutritionist' : 'trainer'}/schedule`}>
                  {as === 'member' ? <Search /> : <CalendarPlus />}
                  {as === 'member' ? 'Find a professional' : 'Set availability'}
                </Link>
              </Button>
            }
          />
        }
      >
        {({ items, meta }) => (
          <>
            <div className="space-y-3">
              {items.map((b) => (
                <BookingCard key={b._id} b={b} as={as} onReschedule={setReschedule} onDetails={(bk, action) => setDetails({ booking: bk, action })} />
              ))}
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>
      {reschedule && <RescheduleDialog booking={reschedule} onOpenChange={() => setReschedule(null)} />}
      {details && <DetailsDialog booking={details.booking} action={details.action} onOpenChange={() => setDetails(null)} />}
    </>
  );
}

export default function AppointmentsPage() {
  const { hasRole, activeRole } = useAuth();
  const isPro = hasRole('trainer') || hasRole('nutritionist');
  const [as, setAs] = useState(activeRole === 'trainer' || activeRole === 'nutritionist' ? 'professional' : 'member');
  return (
    <>
      <PageHeader
        title="Appointments"
        description="Times are shown in your time zone."
        actions={
          isPro && (
            <Tabs value={as} onValueChange={setAs}>
              <TabsList>
                <TabsTrigger value="member">
                  <CalendarCheck /> My bookings
                </TabsTrigger>
                <TabsTrigger value="professional">
                  <Users /> My clients' bookings
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )
        }
      />
      <BookingList key={as} as={as} />
    </>
  );
}
