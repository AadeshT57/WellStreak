import { useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Building2, Check, FileText, LogOut, Plus, Save, Search, Send, Trash2, Upload, UserRound, X, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ImageUpload } from '@/components/ImageUpload';
import { Button } from '@/components/ui/button';
import { handleFormError } from '@/components/ui/form';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Avatar, Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox, Input, Textarea } from '@/components/ui/primitives';
import { EmptyState, LoadingCards, LoadingList, PageHeader, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatDateTime, relativeTime, titleCase } from '@/lib/utils';
import { TagInput } from '../gym/GymForm';
import { apiBase, proKey, typeLabel } from './shared';

function toForm(p) {
  return {
    headline: p.headline || '',
    bio: p.bio || '',
    qualifications: p.qualifications || [],
    certifications: (p.certifications || []).map((c) => ({ name: c.name, issuer: c.issuer || '', year: c.year ? String(c.year) : '' })),
    specializations: p.specializations || [],
    experienceYears: p.experienceYears != null ? String(p.experienceYears) : '',
    languages: p.languages || [],
    fee: p.fee != null ? String(p.fee) : '',
    city: p.city || '',
    state: p.state || '',
    offersOnline: p.offersOnline ?? true,
    offersInPerson: p.offersInPerson ?? true,
  };
}

function toPayload(f) {
  return {
    headline: f.headline.trim(),
    bio: f.bio.trim(),
    qualifications: f.qualifications,
    certifications: f.certifications.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), ...(c.issuer.trim() ? { issuer: c.issuer.trim() } : {}), ...(c.year ? { year: Number(c.year) } : {}) })),
    specializations: f.specializations,
    ...(f.experienceYears !== '' ? { experienceYears: Number(f.experienceYears) } : {}),
    languages: f.languages,
    ...(f.fee !== '' ? { fee: Number(f.fee) } : {}),
    city: f.city.trim(),
    state: f.state.trim(),
    offersOnline: f.offersOnline,
    offersInPerson: f.offersInPerson,
  };
}

function ProfileForm({ type, profile }) {
  const [form, setForm] = useState(() => toForm(profile));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const save = useAction((body) => api.patch(`${apiBase(type)}/profile`, body), { invalidate: [proKey(type, 'profile')], onError: (err) => handleFormError(err) });
  const setCert = (i, patch) => setForm((f) => ({ ...f, certifications: f.certifications.map((c, idx) => (idx === i ? { ...c, ...patch } : c)) }));
  const lastCertBlank = form.certifications.length > 0 && !form.certifications.at(-1).name.trim();

  return (
    <Card>
      <CardHeader>
        <CardTitle icon={UserRound}>Professional profile</CardTitle>
        <CardDescription>Shown publicly once you are verified.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(toPayload(form));
          }}
        >
          <label className="block space-y-1.5 text-sm sm:col-span-2">
            <span className="font-medium">Headline</span>
            <Input value={form.headline} onChange={set('headline')} maxLength={140} placeholder={type === 'trainer' ? 'Strength & conditioning coach' : 'Sports nutritionist'} />
          </label>
          <label className="block space-y-1.5 text-sm sm:col-span-2">
            <span className="font-medium">Bio</span>
            <Textarea rows={5} value={form.bio} onChange={set('bio')} maxLength={3000} placeholder="Your approach, who you work with, and what clients can expect." />
          </label>
          <div className="space-y-1.5 text-sm">
            <span className="font-medium">Specializations</span>
            <TagInput value={form.specializations} onChange={(v) => setForm({ ...form, specializations: v })} placeholder={type === 'trainer' ? 'e.g. Fat loss' : 'e.g. PCOS nutrition'} />
          </div>
          <div className="space-y-1.5 text-sm">
            <span className="font-medium">Qualifications</span>
            <TagInput value={form.qualifications} onChange={(v) => setForm({ ...form, qualifications: v })} placeholder="e.g. B.Sc. Sports Science" />
          </div>
          <div className="space-y-2 text-sm sm:col-span-2">
            <span className="font-medium">Certifications</span>
            {form.certifications.map((c, i) => (
              <div key={i} className="grid grid-cols-12 gap-2">
                <Input className="col-span-12 sm:col-span-5" value={c.name} placeholder="Certification" maxLength={150} onChange={(e) => setCert(i, { name: e.target.value })} aria-label="Certification name" />
                <Input className="col-span-6 sm:col-span-4" value={c.issuer} placeholder="Issuer" maxLength={150} onChange={(e) => setCert(i, { issuer: e.target.value })} aria-label="Issuer" />
                <Input className="col-span-4 sm:col-span-2" type="number" min="1950" max="2100" value={c.year} placeholder="Year" onChange={(e) => setCert(i, { year: e.target.value })} aria-label="Year" />
                <Button className="col-span-2 sm:col-span-1" size="icon-sm" variant="ghost" aria-label="Remove certification" onClick={() => setForm((f) => ({ ...f, certifications: f.certifications.filter((_, idx) => idx !== i) }))}>
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button size="sm" variant="ghost" disabled={lastCertBlank} title={lastCertBlank ? 'Name this certification before adding another' : undefined} onClick={() => setForm((f) => ({ ...f, certifications: [...f.certifications, { name: '', issuer: '', year: '' }] }))}>
              <Plus /> Add certification
            </Button>
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Experience (years)</span>
            <Input type="number" min="0" max="60" value={form.experienceYears} onChange={set('experienceYears')} />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Session / consultation fee (INR)</span>
            <Input type="number" min="0" value={form.fee} onChange={set('fee')} />
          </label>
          <div className="space-y-1.5 text-sm sm:col-span-2">
            <span className="font-medium">Languages</span>
            <TagInput value={form.languages} onChange={(v) => setForm({ ...form, languages: v })} placeholder="e.g. English" />
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">City</span>
            <Input value={form.city} onChange={set('city')} maxLength={80} />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">State</span>
            <Input value={form.state} onChange={set('state')} maxLength={80} />
          </label>
          <Checkbox id="offers-online" label="Offers online sessions" checked={form.offersOnline} onChange={(e) => setForm({ ...form, offersOnline: e.target.checked })} />
          <Checkbox id="offers-in-person" label="Offers in-person sessions" checked={form.offersInPerson} onChange={(e) => setForm({ ...form, offersInPerson: e.target.checked })} />
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" loading={save.isPending}>
              {!save.isPending && <Save />} Save profile
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function VerificationCard({ type, profile, verification, onDocument }) {
  const { timezone } = useAuth();
  const [note, setNote] = useState('');
  const submit = useAction(() => api.post(`${apiBase(type)}/verification`, note.trim() ? { note: note.trim() } : {}), { invalidate: [proKey(type)], onSuccess: () => setNote('') });
  const status = profile.verificationStatus;
  const canSubmit = ['unverified', 'rejected', 'more_info_requested'].includes(status);
  const documents = verification?.documents || [];

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <BadgeCheck className="size-4 text-primary" /> Verification
        </CardTitle>
        <StatusBadge status={status} />
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {verification?.reviewNote && ['rejected', 'more_info_requested'].includes(status) && (
          <p className="rounded-md border border-warning/30 bg-warning/5 p-3">
            <span className="font-medium">Reviewer note: </span>
            {verification.reviewNote}
          </p>
        )}
        <p className="text-muted-foreground">
          {status === 'approved'
            ? 'Your profile is verified and visible in discovery.'
            : status === 'pending'
              ? 'Submitted. An administrator will review your profile and documents.'
              : 'Add a bio, at least one specialization and your qualifications or certifications, then submit. Supporting documents speed up review.'}
        </p>
        <div className="space-y-2">
          <p className="font-medium">Supporting documents</p>
          {documents.length ? (
            <ul className="space-y-1">
              {documents.map((d) => (
                <li key={d.publicId || d.url}>
                  <a href={d.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-primary hover:underline">
                    <FileText className="size-4" aria-hidden /> {d.label || 'Document'}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">No documents uploaded. Documents are only visible to WellStreak administrators.</p>
          )}
          {status !== 'approved' && status !== 'suspended' && (
            <ImageUpload purpose="verification_document" target={type} label="Certificate" accept="image/jpeg,image/png,image/webp,application/pdf" onUploaded={onDocument}>
              {({ open, busy, progress }) => (
                <Button size="sm" variant="secondary" onClick={open} loading={busy}>
                  {!busy && <Upload />}
                  {busy ? `Uploading ${progress}%` : 'Upload certificate (image or PDF)'}
                </Button>
              )}
            </ImageUpload>
          )}
        </div>
        {canSubmit && (
          <div className="space-y-2 border-t border-border pt-4">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Note for the reviewer (optional)" aria-label="Note for the reviewer" />
            <Button onClick={() => submit.mutate()} loading={submit.isPending}>
              {!submit.isPending && <Send />} Submit for verification
            </Button>
          </div>
        )}
        {verification?.history?.length > 0 && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">History</summary>
            <ul className="mt-2 space-y-1">
              {[...verification.history].reverse().map((h, i) => (
                <li key={i}>
                  {titleCase(h.action)} · {formatDateTime(h.at, timezone)}
                  {h.note && ` — ${h.note}`}
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

function JoinGymDialog({ type, open, onOpenChange }) {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const gyms = useApi(['gyms', 'search'], '/gyms', { params: { q: search, limit: 10 }, paged: true, enabled: open && search.length > 1 });
  const request = useAction((gymId) => api.post('/connections', { type: `${type}_gym`, gymId }), { invalidate: [['connections']], success: 'Request sent to the gym', onSuccess: () => onOpenChange(false) });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Request to join a gym" description="The gym owner reviews your request. Once accepted, the gym appears on your public profile.">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(q.trim());
          }}
        >
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search verified gyms by name" aria-label="Search gyms" />
          <Button type="submit" variant="secondary">
            <Search /> Search
          </Button>
        </form>
        <div className="mt-3">
          {search.length < 2 ? (
            <p className="text-sm text-muted-foreground">Type at least two characters.</p>
          ) : gyms.isPending ? (
            <LoadingList rows={2} />
          ) : gyms.data?.items.length ? (
            <ul className="divide-y divide-border">
              {gyms.data.items.map((g) => (
                <li key={g._id} className="flex items-center gap-3 py-2">
                  <Avatar src={g.logo?.url} name={g.name} className="size-9 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{g.name}</p>
                    <p className="text-xs text-muted-foreground">{g.address?.city}</p>
                  </div>
                  <Button size="sm" onClick={() => request.mutate(g._id)} loading={request.isPending && request.variables === g._id}>
                    {!(request.isPending && request.variables === g._id) && <Send />} Request
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No verified gyms match “{search}”.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function GymAssociations({ type }) {
  const [open, setOpen] = useState(false);
  const query = useApi(['connections', `${type}_gym`], '/connections', { params: { type: `${type}_gym`, limit: 50 }, paged: true });
  const respond = useAction(({ id, action }) => api.patch(`/connections/${id}`, { action }), { invalidate: [['connections']] });
  const leave = useAction((id) => api.delete(`/connections/${id}`), { invalidate: [['connections']] });
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Building2 className="size-4 text-primary" /> Associated gyms
        </CardTitle>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          <Plus /> Join a gym
        </Button>
      </CardHeader>
      <CardContent>
        <QueryState query={query} isEmpty={(d) => !d.items.filter((c) => ['pending', 'accepted'].includes(c.status)).length} empty={<p className="text-sm text-muted-foreground">You work independently. Gyms can invite you, or you can request to join one.</p>}>
          {({ items }) => (
            <ul className="divide-y divide-border">
              {items
                .filter((c) => ['pending', 'accepted'].includes(c.status))
                .map((c) => (
                  <li key={c._id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                    <Link to={`/app/discover/gyms/${c.gym?._id}`} className="min-w-0 flex-1 truncate font-medium hover:text-primary">
                      {c.gym?.name || 'Gym'}
                    </Link>
                    <StatusBadge status={c.status} />
                    {c.canRespond ? (
                      <>
                        <Button size="sm" onClick={() => respond.mutate({ id: c._id, action: 'accept' })}>
                          <Check /> Accept invite
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => respond.mutate({ id: c._id, action: 'reject' })}>
                          <XCircle /> Decline
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => leave.mutate(c._id)} loading={leave.isPending && leave.variables === c._id}>
                        {!(leave.isPending && leave.variables === c._id) && (c.status === 'pending' ? <X /> : <LogOut />)}
                        {c.status === 'pending' ? 'Withdraw' : 'Leave'}
                      </Button>
                    )}
                    {c.status === 'pending' && <span className="w-full text-xs text-subtle">{c.canRespond ? 'Invited' : 'Requested'} {relativeTime(c.createdAt)}</span>}
                  </li>
                ))}
            </ul>
          )}
        </QueryState>
      </CardContent>
      <JoinGymDialog type={type} open={open} onOpenChange={setOpen} />
    </Card>
  );
}

export default function ProProfilePage({ type }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  // Background refetches would remount the form and drop unsaved edits; uploads patch the cache instead.
  const query = useApi(proKey(type, 'profile'), `${apiBase(type)}/profile`, { refetchOnWindowFocus: false });
  const patchCache = (fn) => qc.setQueryData(proKey(type, 'profile'), (old) => (old ? fn(old) : old));
  const onAvatar = ({ image }) => patchCache((old) => ({ ...old, profile: { ...old.profile, avatar: image } }));
  const onDocument = ({ documents }) => patchCache((old) => ({ ...old, verification: { ...(old.verification || {}), documents } }));

  return (
    <>
      <PageHeader eyebrow={`${typeLabel(type)} profile`} title={user?.name} description="Your professional identity on WellStreak." />
      <QueryState query={query} loading={<LoadingCards count={2} />} isEmpty={(d) => !d?.profile} empty={<EmptyState icon={UserRound} title="Profile unavailable" />}>
        {({ profile, verification }) => (
          <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
            <div className="space-y-6">
              <Card className="flex items-center gap-4 p-5">
                <ImageUpload purpose="avatar" target={type} shape="circle" currentUrl={profile.avatar?.url} onUploaded={onAvatar} />
                <div className="text-sm">
                  <p className="font-medium">Professional photo</p>
                  <p className="text-muted-foreground">A clear, friendly headshot. JPG, PNG or WebP.</p>
                </div>
              </Card>
              <ProfileForm type={type} profile={profile} />
            </div>
            <div className="space-y-6">
              <VerificationCard type={type} profile={profile} verification={verification} onDocument={onDocument} />
              <GymAssociations type={type} />
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}
