import { ExternalLink, ImageIcon, Info, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ImageUpload } from '@/components/ImageUpload';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState, StatusBadge } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { formatDateTime, titleCase } from '@/lib/utils';
import { GymForm } from './GymForm';
import { VerificationBanner } from './GymOverviewPage';
import { GymSelector, NoGym, useSelectedGym } from './useSelectedGym';

function Resubmit({ gym }) {
  const [response, setResponse] = useState('');
  const send = useAction((body) => api.post(`/gyms/${gym._id}/resubmit`, body), { invalidate: [['gym', gym._id], ['gym-dashboard']], success: 'Resubmitted for review', onSuccess: () => setResponse('') });
  return (
    <div className="space-y-2">
      <Textarea value={response} onChange={(e) => setResponse(e.target.value)} placeholder="Explain what you changed or provide the requested information" maxLength={2000} />
      <Button onClick={() => send.mutate({ response })} disabled={response.trim().length < 5} loading={send.isPending}>
        {!send.isPending && <Send />} Resubmit for verification
      </Button>
    </div>
  );
}

export default function GymProfilePage() {
  const { timezone, refreshMe } = useAuth();
  const { gyms, gymId, setGymId } = useSelectedGym();
  const query = useApi(['gym', gymId], gymId ? `/gyms/${gymId}` : null);
  const removeImage = useAction((publicId) => api.post('/uploads/gym-gallery/remove', { gymId, publicId }), { invalidate: [['gym', gymId]] });
  if (!gymId) return <NoGym />;

  const refresh = () => query.refetch();

  return (
    <QueryState query={query} loading={<LoadingCards count={3} />}>
      {({ gym }) => {
        const v = gym.verification || {};
        const canResubmit = gym.status === 'rejected' || (gym.status === 'pending' && v.infoRequest);
        return (
          <>
            <PageHeader
              title="Gym profile"
              description="Keep your public listing accurate and appealing."
              actions={
                <>
                  <GymSelector gyms={gyms} gymId={gymId} setGymId={setGymId} />
                  {gym.status === 'approved' && (
                    <Button asChild variant="secondary">
                      <Link to={`/app/discover/gyms/${gym._id}`}>
                        <ExternalLink /> View public page
                      </Link>
                    </Button>
                  )}
                </>
              }
            />
            <VerificationBanner gym={gym} />

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <Card>
                  <CardHeader>
                    <CardTitle icon={ImageIcon}>Images</CardTitle>
                    <CardDescription>JPG, PNG or WebP up to 5 MB.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
                      <div>
                        <p className="mb-2 text-sm font-medium">Logo</p>
                        <ImageUpload purpose="gym_logo" gymId={gym._id} currentUrl={gym.logo?.url} onUploaded={() => (refresh(), refreshMe())} />
                      </div>
                      <div>
                        <p className="mb-2 text-sm font-medium">Cover image</p>
                        <ImageUpload purpose="gym_cover" gymId={gym._id} shape="wide" currentUrl={gym.coverImage?.url} onUploaded={refresh} />
                      </div>
                    </div>
                    <div>
                      <p className="mb-2 text-sm font-medium">Gallery ({gym.gallery?.length || 0})</p>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {gym.gallery?.map((img) => (
                          <div key={img.publicId} className="group relative aspect-square overflow-hidden rounded-lg">
                            <img src={img.url} alt="Gallery" className="size-full object-cover" />
                            <Button size="icon-sm" variant="destructive" className="absolute right-1 top-1 bg-black/70 opacity-100 sm:opacity-0 sm:group-hover:opacity-100" onClick={() => removeImage.mutate(img.publicId)} aria-label="Remove image">
                              <Trash2 />
                            </Button>
                          </div>
                        ))}
                        <ImageUpload purpose="gym_gallery" gymId={gym._id} className="aspect-square size-auto" onUploaded={refresh} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <GymForm
                  key={gym.updatedAt}
                  gym={gym}
                  submitLabel="Save changes"
                  onSubmit={async (payload) => {
                    await api.patch(`/gyms/${gym._id}`, payload);
                    toast.success('Gym profile saved');
                    await Promise.all([refresh(), refreshMe()]);
                  }}
                />
              </div>

              <div className="space-y-6">
                <Card>
                  <CardHeader className="flex-row items-center justify-between">
                    <CardTitle icon={ShieldCheck}>Verification</CardTitle>
                    <StatusBadge status={gym.status} />
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    {v.infoRequest && (
                      <div className="rounded-md bg-warning/10 p-3">
                        <p className="flex items-center gap-1.5 font-medium text-warning">
                          <Info className="size-4 shrink-0" aria-hidden /> Information requested
                        </p>
                        <p className="mt-1 text-muted-foreground">{v.infoRequest}</p>
                      </div>
                    )}
                    {v.reviewNote && (
                      <div className="rounded-md bg-background p-3">
                        <p className="font-medium">Reviewer note</p>
                        <p className="mt-1 text-muted-foreground">{v.reviewNote}</p>
                      </div>
                    )}
                    {canResubmit && <Resubmit gym={gym} />}
                    {v.history?.length > 0 && (
                      <ol className="space-y-2 border-l border-border pl-4">
                        {[...v.history].reverse().map((h, i) => (
                          <li key={i}>
                            <p className="font-medium">{titleCase(h.action)}</p>
                            {h.note && <p className="text-muted-foreground">{h.note}</p>}
                            <p className="text-xs text-subtle">{formatDateTime(h.at, timezone)}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        );
      }}
    </QueryState>
  );
}
