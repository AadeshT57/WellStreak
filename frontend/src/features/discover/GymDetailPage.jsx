import { ArrowLeft, Building2, CalendarDays, Check, CheckCircle2, ClipboardList, Clock, Contact, CreditCard, Dumbbell, ImageIcon, Mail, MapPin, Phone, Send, Ticket, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { CopyEmail } from '@/components/CopyEmail';
import { ReportButton } from '@/components/ReportButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Avatar, Badge, Card, CardContent, CardHeader, CardTitle, Textarea } from '@/components/ui/primitives';
import { LoadingCards, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { DAYS } from '@/lib/constants';
import { useAction, useApi } from '@/lib/hooks';
import { cn, formatCurrency, formatDate, titleCase } from '@/lib/utils';
import { SaveToggle } from '../member/daily';

function RequestDialog({ gym, plans, plan, onOpenChange }) {
  const [planId, setPlanId] = useState(plan?._id || '');
  const [message, setMessage] = useState('');
  const request = useAction((body) => api.post(`/gyms/${gym._id}/membership-requests`, body), {
    invalidate: [['gym', gym._id], ['memberships']],
    success: 'Request sent! The gym will review it and arrange payment with you.',
    onSuccess: () => onOpenChange(false),
  });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title={`Join ${gym.name}`}
        description="Your request is sent to the gym. Memberships activate only after the gym approves them; payment is arranged directly with the gym."
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button type="submit" form="join-gym-form" loading={request.isPending}>
              {!request.isPending && <Send />} Send request
            </Button>
          </>
        }
      >
        <form
          id="join-gym-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            request.mutate({ ...(planId ? { planId } : {}), ...(message.trim() ? { message: message.trim() } : {}) });
          }}
        >
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">Preferred plan</legend>
            {plans.map((p) => (
              <label key={p._id} className={cn('flex cursor-pointer items-center justify-between gap-3 rounded-md border p-3 text-sm', planId === p._id ? 'border-primary bg-primary-soft' : 'border-border')}>
                <span className="flex items-center gap-2">
                  <input type="radio" name="plan" value={p._id} checked={planId === p._id} onChange={() => setPlanId(p._id)} className="accent-primary" />
                  {p.name} <span className="text-muted-foreground">· {p.durationDays} days</span>
                </span>
                <span className="font-semibold">{formatCurrency(p.price, p.currency)}</span>
              </label>
            ))}
            <label className={cn('flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm', !planId ? 'border-primary bg-primary-soft' : 'border-border')}>
              <input type="radio" name="plan" checked={!planId} onChange={() => setPlanId('')} className="accent-primary" />
              Not sure yet — let the gym suggest one
            </label>
          </fieldset>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Message (optional)</span>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} placeholder="e.g. Preferred start date or questions" />
          </label>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function GymDetailPage() {
  const { id } = useParams();
  const { user, timezone } = useAuth();
  const query = useApi(['gym', id], `/gyms/${id}`);
  const [requesting, setRequesting] = useState(null);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-3">
        <Link to="/app/discover">
          <ArrowLeft /> Back to discover
        </Link>
      </Button>
      <QueryState query={query} loading={<LoadingCards count={3} />}>
        {({ gym, plans, trainers, nutritionists, myMembership, viewerIsOwner }) => {
          const canRequest = !viewerIsOwner && !myMembership && gym.status === 'approved';
          return (
            <>
              <div className="relative mb-16 h-44 overflow-hidden rounded-xl bg-elevated sm:h-60">
                {gym.coverImage?.url ? <img src={gym.coverImage.url} alt="" className="size-full object-cover" /> : <div className="size-full bg-gradient-to-br from-primary/20 via-primary/5 to-transparent" />}
              </div>
              <div className="-mt-28 mb-6 flex flex-col gap-4 px-2 sm:-mt-24 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-end gap-4">
                  <Avatar src={gym.logo?.url} name={gym.name} className="size-20 rounded-xl border-4 border-background sm:size-24" />
                  <div className="pb-1">
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{gym.name}</h1>
                    <p className="flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                      {gym.address.line1}, {gym.address.city}, {gym.address.state} {gym.address.postalCode}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <SaveToggle kind="gym" target={gym._id} />
                  {myMembership && (
                    <Button asChild variant="secondary">
                      <Link to="/app/memberships">
                        Membership: <StatusBadge status={myMembership.status} />
                      </Link>
                    </Button>
                  )}
                  {canRequest && (
                    <Button onClick={() => setRequesting({ plan: null })}>
                      <CreditCard /> Request membership
                    </Button>
                  )}
                  {!viewerIsOwner && <ReportButton targetType="gym" targetId={gym._id} />}
                </div>
              </div>
              {canRequest && !user?.emailVerified && <p className="mb-4 rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">Verify your email address before requesting a membership.</p>}

              <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                  {gym.description && (
                    <Card className="p-5">
                      <p className="whitespace-pre-line text-sm text-muted-foreground">{gym.description}</p>
                    </Card>
                  )}

                  <Card>
                    <CardHeader>
                      <CardTitle icon={ClipboardList}>Membership plans</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {plans.length ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {plans.map((p) => (
                            <div key={p._id} className="flex flex-col rounded-lg border border-border p-4">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-semibold">{p.name}</p>
                                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                                    {titleCase(p.planType)} · {p.durationDays} days
                                  </p>
                                </div>
                                <p className="text-lg font-bold text-primary">{formatCurrency(p.price, p.currency)}</p>
                              </div>
                              {p.description && <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>}
                              {p.benefits?.length > 0 && (
                                <ul className="mt-3 space-y-1 text-sm">
                                  {p.benefits.map((b) => (
                                    <li key={b} className="flex items-start gap-2">
                                      <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                                      {b}
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {p.terms && (
                                <details className="mt-3 text-xs text-muted-foreground">
                                  <summary className="cursor-pointer">Terms & conditions</summary>
                                  <p className="mt-1 whitespace-pre-line">{p.terms}</p>
                                </details>
                              )}
                              {canRequest && (
                                <Button size="sm" variant="secondary" className="mt-4" onClick={() => setRequesting({ plan: p })}>
                                  <Ticket /> Choose this plan
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">This gym hasn't published plans yet. You can still send a request.</p>
                      )}
                    </CardContent>
                  </Card>

                  {gym.gallery?.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle icon={ImageIcon}>Gallery</CardTitle>
                      </CardHeader>
                      <CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {gym.gallery.map((img) => (
                          <a key={img.publicId} href={img.url} target="_blank" rel="noreferrer" className="aspect-[4/3] overflow-hidden rounded-md">
                            <img src={img.url} alt={`${gym.name} gallery`} loading="lazy" className="size-full object-cover transition-transform hover:scale-105" />
                          </a>
                        ))}
                      </CardContent>
                    </Card>
                  )}

                  {(trainers.length > 0 || nutritionists.length > 0) && (
                    <Card>
                      <CardHeader>
                        <CardTitle icon={Users}>Professionals at this gym</CardTitle>
                      </CardHeader>
                      <CardContent className="grid gap-3 sm:grid-cols-2">
                        {[...trainers.map((t) => ({ ...t, kind: 'trainers' })), ...nutritionists.map((n) => ({ ...n, kind: 'nutritionists' }))].map((p) => (
                          <Link key={p._id} to={`/app/discover/${p.kind}/${p.user}`} className="flex items-center gap-3 rounded-md border border-border p-3 hover:border-primary/50">
                            <Avatar src={p.avatar?.url} name={p.name} />
                            <div className="min-w-0">
                              <p className="truncate font-medium">{p.name}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                {p.kind === 'trainers' ? 'Trainer' : 'Nutritionist'} · {p.experienceYears} yrs
                              </p>
                            </div>
                          </Link>
                        ))}
                      </CardContent>
                    </Card>
                  )}
                </div>

                <div className="space-y-6">
                  <Card>
                    <CardHeader>
                      <CardTitle icon={Clock}>Opening hours</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {gym.operatingHours?.length ? (
                        <ul className="space-y-1.5 text-sm">
                          {[...gym.operatingHours]
                            .sort((a, b) => a.day - b.day)
                            .map((h) => (
                              <li key={h.day} className="flex justify-between">
                                <span className="text-muted-foreground">{DAYS[h.day]}</span>
                                <span>{h.closed ? 'Closed' : `${h.open} – ${h.close}`}</span>
                              </li>
                            ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">Contact the gym for hours.</p>
                      )}
                      {gym.timezone && <p className="mt-3 text-xs text-subtle">Local time ({gym.timezone})</p>}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle icon={Contact}>Contact</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <a href={`tel:${gym.contactPhone}`} className="flex items-center gap-2 hover:text-primary">
                        <Phone className="size-4 text-muted-foreground" aria-hidden /> {gym.contactPhone}
                      </a>
                      <div className="flex items-center gap-2">
                        <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden /> <CopyEmail email={gym.email} className="font-normal text-foreground hover:text-primary" />
                      </div>
                    </CardContent>
                  </Card>
                  {gym.facilities?.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle icon={CheckCircle2}>Facilities</CardTitle>
                      </CardHeader>
                      <CardContent className="flex flex-wrap gap-1.5">
                        {gym.facilities.map((f) => (
                          <Badge key={f}>{f}</Badge>
                        ))}
                      </CardContent>
                    </Card>
                  )}
                  {gym.workoutCategories?.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle icon={Dumbbell}>Workout types</CardTitle>
                      </CardHeader>
                      <CardContent className="flex flex-wrap gap-1.5">
                        {gym.workoutCategories.map((f) => (
                          <Badge key={f} tone="primary">
                            {f}
                          </Badge>
                        ))}
                      </CardContent>
                    </Card>
                  )}
                  {myMembership?.endDate && (
                    <Card className="p-4 text-sm">
                      <Building2 className="mb-2 size-4 text-primary" aria-hidden />
                      Your {myMembership.planSnapshot?.name} membership runs until {formatDate(myMembership.endDate, timezone)}.
                    </Card>
                  )}
                </div>
              </div>
              {requesting && <RequestDialog gym={gym} plans={plans} plan={requesting.plan} onOpenChange={() => setRequesting(null)} />}
            </>
          );
        }}
      </QueryState>
    </>
  );
}
