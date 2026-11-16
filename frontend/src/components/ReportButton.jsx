import { Flag, Send } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Select, Textarea } from '@/components/ui/primitives';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';

const REASONS = [
  { value: 'misleading', label: 'Misleading information' },
  { value: 'fraud', label: 'Fraud or scam' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Other' },
];

export function ReportButton({ targetType, targetId, label = 'Report' }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const submit = useAction((body) => api.post('/reports', body), {
    onSuccess: () => {
      setOpen(false);
      setReason('');
      setDetails('');
    },
  });
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Flag /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="Report a problem"
          description="Reports are reviewed by the WellStreak team. The reported party is not told who reported them."
          footer={
            <Button type="submit" form="report-form" loading={submit.isPending} disabled={!reason}>
              {!submit.isPending && <Send />}
              Submit report
            </Button>
          }
        >
          <form
            id="report-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (reason) submit.mutate({ targetType, targetId, reason, ...(details.trim() ? { details: details.trim() } : {}) });
            }}
          >
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Reason</span>
              <Select value={reason} onChange={(e) => setReason(e.target.value)} options={REASONS} placeholder="Choose a reason" required />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Details (optional)</span>
              <Textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} />
            </label>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
