import { ArrowLeft, Award, Briefcase, Building2, CalendarDays, CalendarPlus, Globe, GraduationCap, IndianRupee, Languages, Link2, MapPin, Send, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { ReportButton } from '@/components/ReportButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Avatar, Badge, Card, CardContent, CardHeader, CardTitle, Checkbox, Select, Textarea } from '@/components/ui/primitives';
import { LoadingCards, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { DAYS, DEFAULT_SCOPES, SCOPES } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { SlotPicker } from '../shared/SlotPicker';
import { SaveToggle } from '../member/daily';

function ConnectDialog({ proType, professionalId, name, onOpenChange }) {
  const [scopes, setScopes] = useState(DEFAULT_SCOPES[proType]);
  const [message, setMessage] = useState('');
  const connect = useAction((body) => api.post('/connections', body), {
    invalidate: [[proType, 'public', professionalId], ['connections']],
    success: `Request sent to ${name}`,
    onSuccess: () => onOpenChange(false),
  });
  const toggle = (s) => setScopes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title={`Connect with ${name}`}
        description="Choose what they may see once they accept. You can change or revoke this at any time from My Connections."
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button type="submit" form="connect-form" loading={connect.isPending}>
              {!connect.isPending && <Send />} Send request
            </Button>
          </>
        }
      >
        <form
          id="connect-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            connect.mutate({ type: `member_${proType}`, professionalId, permissions: scopes, ...(message.trim() ? { message: message.trim() } : {}) });
          }}
        >
          <div className="space-y-3 rounded-md border border-border p-4">
            {SCOPES.map(({ scope, label }) => (
              <Checkbox key={scope} id={`c-${scope}`} label={label} checked={scopes.includes(scope)} onChange={() => toggle(scope)} />
            ))}
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Introduce yourself (optional)</span>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} placeholder="Your goals, experience, availability…" />
          </label>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BookDialog({ proType, professionalId, name, profile, onOpenChange }) {
  const { timezone } = useAuth();
  const modes = [profile.offersInPerson && { value: 'in_person', label: 'In person' }, profile.offersOnline && { value: 'online', label: 'Online' }].filter(Boolean);
  const [slot, setSlot] = useState(null);
  const [mode, setMode] = useState(modes[0]?.value || 'online');
  const [note, setNote] = useState('');
  const book = useAction((body) => api.post('/bookings', body), {
    invalidate: [['bookings'], ['slots'], ['fitness', 'dashboard']],
    success: (_d, v) => `Requested ${formatDateTime(v.startAt, timezone)}. You'll be notified when ${name} confirms.`,
    onSuccess: () => onOpenChange(false),
  });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title={`Book with ${name}`}
        description={profile.fee ? `${formatCurrency(profile.fee, profile.currency)} per session, paid directly to the professional.` : 'Session fee to be agreed with the professional.'}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button disabled={!slot} loading={book.isPending} onClick={() => book.mutate({ professionalId, professionalType: proType, startAt: slot, mode, ...(note.trim() ? { memberNote: note.trim() } : {}) })}>
              {!book.isPending && <CalendarPlus />} Request booking
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <SlotPicker professionalId={professionalId} type={proType} value={slot} onChange={setSlot} />
          {modes.length > 1 && (
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Session type</span>
              <Select value={mode} onChange={(e) => setMode(e.target.value)} options={modes} />
            </label>
          )}
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Note (optional)</span>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="What would you like to focus on?" />
          </label>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function ProfessionalDetailPage() {
  const { type, id } = useParams();
  const { user } = useAuth();
  const proType = type === 'trainers' ? 'trainer' : type === 'nutritionists' ? 'nutritionist' : null;
  const query = useApi([proType, 'public', id], proType ? `/${type}/${id}` : null);
  const [dialog, setDialog] = useState(null);

  if (!proType) return <Navigate to="/app/discover" replace />;
  const isSelf = user?._id === id;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to={`/app/discover?tab=${type}`}>
          <ArrowLeft /> Back to {type}
        </Link>
      </Button>
      <QueryState query={query} loading={<LoadingCards count={2} />}>
        {({ profile, name, gyms, availability, myConnection }) => (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <Avatar src={profile.avatar?.url} name={name} className="size-24" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-2xl font-bold tracking-tight">{name}</h1>
                      {!isSelf && <SaveToggle kind={proType} target={id} />}
                      <Badge tone="success">
                        <ShieldCheck className="size-3" aria-hidden /> Verified
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{profile.headline || (proType === 'trainer' ? 'Personal trainer' : 'Nutritionist')}</p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="size-4" aria-hidden />
                        {profile.experienceYears} years experience
                      </span>
                      {profile.city && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-4" aria-hidden />
                          {profile.city}
                          {profile.state ? `, ${profile.state}` : ''}
                        </span>
                      )}
                      {profile.languages?.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Languages className="size-4" aria-hidden />
                          {profile.languages.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {profile.bio && <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{profile.bio}</p>}
                {profile.specializations?.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {profile.specializations.map((s) => (
                      <Badge key={s} tone="primary">
                        {s}
                      </Badge>
                    ))}
                  </div>
                )}
              </Card>

              {(profile.qualifications?.length > 0 || profile.certifications?.length > 0) && (
                <Card>
                  <CardHeader>
                    <CardTitle icon={Award}>Qualifications & certifications</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {profile.qualifications?.map((q) => (
                      <p key={q} className="flex items-start gap-2">
                        <GraduationCap className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        {q}
                      </p>
                    ))}
                    {profile.certifications?.map((c, i) => (
                      <p key={i} className="flex items-start gap-2">
                        <Award className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        <span>
                          {c.name}
                          {(c.issuer || c.year) && <span className="text-muted-foreground"> · {[c.issuer, c.year].filter(Boolean).join(', ')}</span>}
                        </span>
                      </p>
                    ))}
                  </CardContent>
                </Card>
              )}

              {gyms.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle icon={Building2}>Works at</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-3 sm:grid-cols-2">
                    {gyms.map((g) => (
                      <Link key={g._id} to={`/app/discover/gyms/${g._id}`} className="flex items-center gap-3 rounded-md border border-border p-3 hover:border-primary/50">
                        <Avatar src={g.logo?.url} name={g.name} className="rounded-lg" />
                        <div>
                          <p className="font-medium">{g.name}</p>
                          <p className="text-xs text-muted-foreground">{g.address?.city}</p>
                        </div>
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>

            <div className="space-y-6">
              <Card className="p-5">
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <IndianRupee className="size-3.5" aria-hidden /> Session fee
                </p>
                <p className="text-3xl font-bold">{profile.fee ? formatCurrency(profile.fee, profile.currency) : 'On request'}</p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  {profile.offersInPerson && (
                    <Badge>
                      <MapPin className="size-3" aria-hidden /> In person
                    </Badge>
                  )}
                  {profile.offersOnline && (
                    <Badge>
                      <Globe className="size-3" aria-hidden /> Online
                    </Badge>
                  )}
                </div>
                {!isSelf && (
                  <div className="mt-5 space-y-2">
                    <Button className="w-full" onClick={() => setDialog('book')} disabled={!availability?.weekly?.length}>
                      <CalendarPlus /> Book a session
                    </Button>
                    {myConnection ? (
                      <Button asChild variant="secondary" className="w-full">
                        <Link to="/app/connections">
                          Connection: <StatusBadge status={myConnection.status} />
                        </Link>
                      </Button>
                    ) : (
                      <Button variant="secondary" className="w-full" onClick={() => setDialog('connect')}>
                        <Link2 /> Request to connect
                      </Button>
                    )}
                    {!user?.emailVerified && <p className="text-xs text-warning">Verify your email to book or connect.</p>}
                  </div>
                )}
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle icon={CalendarDays}>Weekly availability</CardTitle>
                </CardHeader>
                <CardContent>
                  {availability?.weekly?.length ? (
                    <>
                      <ul className="space-y-2.5 text-sm">
                        {Object.entries(
                          [...availability.weekly]
                            .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start))
                            .reduce((groups, w) => {
                              (groups[w.dayOfWeek] ??= []).push(w);
                              return groups;
                            }, {}),
                        ).map(([day, slots]) => (
                          <li key={day} className="flex items-start justify-between gap-4">
                            <span className="text-muted-foreground">{DAYS[day]}</span>
                            <span className="text-right leading-5 tabular-nums">
                              {slots.map((w) => (
                                <span key={`${w.start}-${w.end}`} className="block">
                                  {w.start} – {w.end}
                                </span>
                              ))}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 text-xs text-subtle">
                        {availability.sessionDurationMinutes}-minute sessions · {availability.timezone}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">No availability published yet.</p>
                  )}
                </CardContent>
              </Card>
              {!isSelf && (
                <div className="flex justify-center">
                  <ReportButton targetType={proType} targetId={id} label="Report profile" />
                </div>
              )}
            </div>

            {dialog === 'connect' && <ConnectDialog proType={proType} professionalId={id} name={name} onOpenChange={() => setDialog(null)} />}
            {dialog === 'book' && <BookDialog proType={proType} professionalId={id} name={name} profile={profile} onOpenChange={() => setDialog(null)} />}
          </div>
        )}
      </QueryState>
    </>
  );
}
