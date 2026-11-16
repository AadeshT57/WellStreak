import { Check, Plus, RefreshCw, RotateCcw, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlays';
import { Checkbox, Input, Select, Textarea } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { PAYMENT_METHODS, PAYMENT_STATUS } from '@/lib/constants';
import { dayToISO, useAction, useApi } from '@/lib/hooks';
import { formatCurrency, formatDate, formatDateTime, titleCase, todayKey } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/states';

export const MEMBERSHIP_INVALIDATE = (gymId) => [['gym-members', gymId], ['gym-dashboard', gymId]];

function usePlans(gymId) {
  const query = useApi(['gym-plans', gymId], `/gyms/${gymId}/plans`);
  return (query.data || []).filter((p) => p.isActive);
}

const planOptions = (plans) => plans.map((p) => ({ value: p._id, label: `${p.name} · ${p.durationDays} days · ${formatCurrency(p.price, p.currency)}` }));

/** Approve a pending request or reactivate a membership — both require a plan. */
export function ActivateDialog({ membership, gymId, action, onOpenChange }) {
  const plans = usePlans(gymId);
  const [planId, setPlanId] = useState(membership.plan || '');
  const [startDate, setStartDate] = useState(todayKey());
  const [note, setNote] = useState('');
  const run = useAction((body) => api.patch(`/memberships/${membership._id}/status`, body), { invalidate: MEMBERSHIP_INVALIDATE(gymId), onSuccess: () => onOpenChange(false) });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title={action === 'approve' ? `Approve ${membership.member?.name}` : `Reactivate ${membership.member?.name}`}
        description="Choose the plan and start date. The member gets a digital pass immediately."
        footer={
          <Button type="submit" form="activate-membership-form" disabled={!planId} loading={run.isPending}>
            {!run.isPending && (action === 'approve' ? <Check /> : <RotateCcw />)} {action === 'approve' ? 'Approve & activate' : 'Reactivate'}
          </Button>
        }
      >
        <form
          id="activate-membership-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run.mutate({ action, planId, startDate: dayToISO(startDate), ...(note.trim() ? { note: note.trim() } : {}) });
          }}
        >
          {membership.requestMessage && <p className="rounded-md bg-background p-3 text-sm text-muted-foreground">“{membership.requestMessage}”</p>}
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Plan</span>
            <Select value={planId} onChange={(e) => setPlanId(e.target.value)} options={planOptions(plans)} placeholder="Select a plan" required />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Start date</span>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Note to member (optional)</span>
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </label>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaymentFields({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block space-y-1.5 text-sm">
        <span className="font-medium">Amount</span>
        <Input type="number" min="0" value={value.amount} onChange={set('amount')} required />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className="font-medium">Method</span>
        <Select value={value.method} onChange={set('method')} options={PAYMENT_METHODS} />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className="font-medium">Status</span>
        <Select value={value.status} onChange={set('status')} options={PAYMENT_STATUS} />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className="font-medium">Reference (optional)</span>
        <Input value={value.reference} onChange={set('reference')} maxLength={120} placeholder="Receipt / UPI ref" />
      </label>
    </div>
  );
}

const paymentPayload = (p) => ({ amount: Number(p.amount), method: p.method, status: p.status, ...(p.reference.trim() ? { reference: p.reference.trim() } : {}) });

export function RenewDialog({ membership, gymId, onOpenChange }) {
  const plans = usePlans(gymId);
  const [planId, setPlanId] = useState(membership.plan || '');
  const [withPayment, setWithPayment] = useState(true);
  const plan = plans.find((p) => p._id === planId);
  const [payment, setPayment] = useState({ amount: membership.planSnapshot?.price ?? '', method: 'cash', status: 'paid', reference: '' });
  const run = useAction((body) => api.post(`/memberships/${membership._id}/renew`, body), { invalidate: MEMBERSHIP_INVALIDATE(gymId), onSuccess: () => onOpenChange(false) });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title={`Renew ${membership.member?.name}`}
        description={membership.endDate ? `Current end date: ${formatDate(membership.endDate)}. Renewal extends from that date if still active.` : undefined}
        footer={
          <Button type="submit" form="renew-membership-form" disabled={!planId} loading={run.isPending}>
            {!run.isPending && <RefreshCw />} Renew{plan ? ` for ${plan.durationDays} days` : ''}
          </Button>
        }
      >
        <form
          id="renew-membership-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run.mutate({ ...(planId ? { planId } : {}), ...(withPayment && payment.amount !== '' ? { payment: paymentPayload(payment) } : {}) });
          }}
        >
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Plan</span>
            <Select
              value={planId}
              onChange={(e) => {
                setPlanId(e.target.value);
                const p = plans.find((x) => x._id === e.target.value);
                if (p) setPayment((cur) => ({ ...cur, amount: p.price }));
              }}
              options={planOptions(plans)}
              placeholder="Select a plan"
              required
            />
          </label>
          <Checkbox id="renew-pay" label="Record a payment" checked={withPayment} onChange={(e) => setWithPayment(e.target.checked)} />
          {withPayment && <PaymentFields value={payment} onChange={setPayment} />}
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentsDialog({ membership, gymId, onOpenChange }) {
  const { timezone } = useAuth();
  const [payment, setPayment] = useState({ amount: '', method: 'cash', status: 'paid', reference: '' });
  const [current, setCurrent] = useState(membership);
  const add = useAction((body) => api.post(`/memberships/${membership._id}/payments`, body), {
    invalidate: MEMBERSHIP_INVALIDATE(gymId),
    success: 'Payment recorded',
    onSuccess: (m) => {
      setCurrent((c) => ({ ...c, payments: m.payments, history: m.history }));
      setPayment({ amount: '', method: 'cash', status: 'paid', reference: '' });
    },
  });
  const update = useAction(({ paymentId, status }) => api.patch(`/memberships/${membership._id}/payments/${paymentId}`, { status }), {
    invalidate: MEMBERSHIP_INVALIDATE(gymId),
    success: 'Payment updated',
    onSuccess: (m) => setCurrent((c) => ({ ...c, payments: m.payments })),
  });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent wide title={`Payments · ${membership.member?.name}`} description="WellStreak records payments you collect manually; it does not process card payments.">
        <div className="space-y-5">
          {current.payments?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 font-medium">Date</th>
                    <th className="py-2 font-medium">Amount</th>
                    <th className="py-2 font-medium">Method</th>
                    <th className="py-2 font-medium">Reference</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {current.payments.map((p) => (
                    <tr key={p._id || p.id} className="border-b border-border/60">
                      <td className="py-2">{formatDate(p.paidAt, timezone)}</td>
                      <td className="py-2">{formatCurrency(p.amount, membership.planSnapshot?.currency)}</td>
                      <td className="py-2">{titleCase(p.method)}</td>
                      <td className="py-2 text-muted-foreground">{p.reference || '—'}</td>
                      <td className="py-2">
                        <Select className="h-8 w-32 text-xs" value={p.status} onChange={(e) => update.mutate({ paymentId: p._id || p.id, status: e.target.value })} options={PAYMENT_STATUS} aria-label="Payment status" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
          )}
          <form
            className="space-y-3 rounded-md border border-border p-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (payment.amount !== '') add.mutate(paymentPayload(payment));
            }}
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Wallet className="size-4 text-muted-foreground" aria-hidden /> Record a payment
            </p>
            <PaymentFields value={payment} onChange={setPayment} />
            <div className="flex justify-end">
              <Button type="submit" loading={add.isPending}>
                {!add.isPending && <Plus />} Add payment
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function HistoryDialog({ membership, onOpenChange }) {
  const { timezone } = useAuth();
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent title={`History · ${membership.member?.name}`}>
        <ol className="space-y-3 border-l border-border pl-4">
          {[...(membership.history || [])].reverse().map((h, i) => (
            <li key={i} className="text-sm">
              <p className="flex items-center gap-2 font-medium">
                {titleCase(h.action)} {h.status && <StatusBadge status={h.status} />}
              </p>
              {h.note && <p className="text-muted-foreground">{h.note}</p>}
              <p className="text-xs text-subtle">{formatDateTime(h.at, timezone)}</p>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}

export function NoteDialog({ title, confirmLabel, confirmIcon: ConfirmIcon, onConfirm, onOpenChange, destructive }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title={title}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              <X /> Cancel
            </Button>
            <Button
              variant={destructive ? 'destructive' : 'default'}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm(note.trim() || undefined);
                  onOpenChange(false);
                } catch {
                  // toast shown by caller
                } finally {
                  setBusy(false);
                }
              }}
            >
              {!busy && ConfirmIcon && <ConfirmIcon />} {confirmLabel}
            </Button>
          </>
        }
      >
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium">Note to member (optional)</span>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </label>
      </DialogContent>
    </Dialog>
  );
}
