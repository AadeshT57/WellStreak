import { AlertTriangle, Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Textarea } from '@/components/ui/primitives';

/**
 * Controlled confirmation dialog. `onConfirm(reason)` may return a promise; if it rejects the
 * dialog stays open (the caller is responsible for surfacing the error).
 */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = 'Confirm', confirmIcon, onConfirm, withReason = false, reasonLabel = 'Reason (optional)', reasonRequired = false, destructive = false }) {
  const ConfirmIcon = confirmIcon || (destructive ? AlertTriangle : Check);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  const run = async () => {
    setBusy(true);
    try {
      await onConfirm(reason.trim() || undefined);
      onOpenChange(false);
    } catch {
      // keep open for retry
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={title}
        description={description}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button variant={destructive ? 'destructive' : 'default'} loading={busy} disabled={reasonRequired && !reason.trim()} onClick={run}>
              {!busy && <ConfirmIcon />}
              {confirmLabel}
            </Button>
          </>
        }
      >
        {withReason && (
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">{reasonLabel}</span>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </label>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Button that opens a ConfirmDialog. Do not place inside dropdown menus (they unmount on close). */
export function ConfirmButton({ title, description, confirmLabel, confirmIcon, onConfirm, withReason, reasonLabel, reasonRequired, destructive, children, ...buttonProps }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button {...buttonProps} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        {...{ title, description, confirmLabel, confirmIcon, onConfirm, withReason, reasonLabel, reasonRequired, destructive }}
      />
    </>
  );
}
