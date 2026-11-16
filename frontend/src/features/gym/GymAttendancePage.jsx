import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Camera, CameraOff, CheckCircle2, ClipboardCheck, Clock, Keyboard, LogIn, LogOut, ScanLine, XCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api, apiError, unwrap } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { cn, formatDate, formatStay, formatTime } from '@/lib/utils';
import { GymSelector, NoGym, useSelectedGym } from './useSelectedGym';

const scannerSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window && Boolean(navigator.mediaDevices?.getUserMedia);

/** Camera QR scanner using the native BarcodeDetector API (Chrome, Edge, Android). */
function QrScanner({ onScan, paused }) {
  const videoRef = useRef(null);
  const [error, setError] = useState(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    let stream;
    let timer;
    let cancelled = false;
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (cancelled) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        timer = setInterval(async () => {
          if (pausedRef.current || !videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const value = codes[0]?.rawValue;
            if (value) onScanRef.current(value);
          } catch {
            // transient decode failure; keep scanning
          }
        }, 400);
      } catch (err) {
        const message = err?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access or enter the code manually.' : 'Could not start the camera.';
        setError(message);
        toast.error(message, { id: 'camera' });
      }
    })();
    return () => {
      cancelled = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (error) return <p className="rounded-md bg-danger/10 p-4 text-sm text-danger">{error}</p>;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-lg bg-black">
      <video ref={videoRef} className="size-full object-cover" muted playsInline />
      <div className="pointer-events-none absolute inset-10 rounded-lg border-2 border-primary/80" />
    </div>
  );
}

function ResultPanel({ result, timezone }) {
  if (!result) return null;
  const ok = result.kind === 'success';
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <div role="status" className={cn('flex items-start gap-3 rounded-lg border p-4', ok ? 'border-primary/40 bg-primary/10' : result.kind === 'duplicate' ? 'border-warning/40 bg-warning/10' : 'border-danger/40 bg-danger/10')}>
      <Icon aria-hidden className={cn('mt-0.5 size-6 shrink-0', ok ? 'text-primary' : result.kind === 'duplicate' ? 'text-warning' : 'text-danger')} />
      <div className="text-sm">
        {ok ? (
          <>
            <p className="font-semibold">
              {result.kind === 'out' ? `${result.data.member.name} checked out` : result.data.sameVisit ? `${result.data.member.name} can enter` : `${result.data.member.name} checked in`}
            </p>
            <p className="text-muted-foreground">
              {result.kind === 'out'
                ? formatStay(result.data.attendance.checkedInAt, result.data.attendance.checkedOutAt)
                : result.data.sameVisit
                  ? 'Same visit. This entry is not recorded again.'
                  : `${result.data.membership.planName} · valid until ${formatDate(result.data.membership.endDate, timezone)}`}
            </p>
          </>
        ) : (
          <>
            <p className="font-semibold">{result.kind === 'duplicate' ? 'Already checked in' : 'Check-in refused'}</p>
            <p className="text-muted-foreground">{result.message}</p>
          </>
        )}
      </div>
    </div>
  );
}

export default function GymAttendancePage() {
  const { timezone } = useAuth();
  const qc = useQueryClient();
  const { gyms, gym, gymId, setGymId } = useSelectedGym();
  const [page, setPage] = useState(1);
  const [cameraOn, setCameraOn] = useState(false);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [mode, setMode] = useState('in');
  const seen = useRef({ value: null, at: 0 });
  const history = useApi(['gym-attendance', gymId], gymId ? `/gyms/${gymId}/attendance` : null, { params: { page, limit: 20 }, paged: true, placeholderData: (prev) => prev });
  const inside = useApi(['gym-inside', gymId], gymId ? `/gyms/${gymId}/attendance` : null, { params: { open: '1', limit: 20 }, paged: true });

  const checkIn = useCallback(
    async (token) => {
      const value = token.trim();
      if (!value || busy) return;
      setBusy(true);
      try {
        const data = unwrap(await api.post('/attendance/check-in', { gymId, token: value }));
        setResult({ kind: 'success', data });
        if (data.sameVisit) toast.success(`${data.member.name} can enter`, { description: 'Same visit. This entry is not recorded again.' });
        else toast.success(`${data.member.name} checked in`, { description: `${data.membership.planName} · valid until ${formatDate(data.membership.endDate, timezone)}` });
        setManual('');
        if (!data.sameVisit) {
          qc.invalidateQueries({ queryKey: ['gym-attendance', gymId] });
          qc.invalidateQueries({ queryKey: ['gym-inside', gymId] });
          qc.invalidateQueries({ queryKey: ['gym-dashboard', gymId] });
        }
      } catch (err) {
        const { message, status } = apiError(err);
        const duplicate = status === 409;
        setResult({ kind: duplicate ? 'duplicate' : 'error', message });
        if (duplicate) toast.warning(message || 'Already checked in');
        else toast.error(message || 'Check-in refused');
      } finally {
        setBusy(false);
      }
    },
    [busy, gymId, qc, timezone],
  );

  const checkOut = useCallback(
    async (token) => {
      const value = token.trim();
      if (!value || busy) return;
      setBusy(true);
      try {
        const data = unwrap(await api.post('/attendance/check-out', { gymId, token: value }));
        setResult({ kind: 'out', data });
        toast.success(`${data.member.name} checked out`, { description: formatStay(data.attendance.checkedInAt, data.attendance.checkedOutAt) });
        setManual('');
        qc.invalidateQueries({ queryKey: ['gym-attendance', gymId] });
        qc.invalidateQueries({ queryKey: ['gym-inside', gymId] });
        qc.invalidateQueries({ queryKey: ['gym-dashboard', gymId] });
      } catch (err) {
        const { message } = apiError(err);
        setResult({ kind: 'error', message });
        toast.error(message || 'Checkout refused');
      } finally {
        setBusy(false);
      }
    },
    [busy, gymId, qc],
  );

  const checkOutRow = useCallback(
    async (attendanceId) => {
      if (busy) return;
      setBusy(true);
      try {
        const data = unwrap(await api.post('/attendance/check-out', { gymId, attendanceId }));
        setResult({ kind: 'out', data });
        toast.success(`${data.member.name} checked out`, { description: formatStay(data.attendance.checkedInAt, data.attendance.checkedOutAt) });
        qc.invalidateQueries({ queryKey: ['gym-attendance', gymId] });
        qc.invalidateQueries({ queryKey: ['gym-inside', gymId] });
      } catch (err) {
        toast.error(apiError(err).message || 'Checkout refused');
      } finally {
        setBusy(false);
      }
    },
    [busy, gymId, qc],
  );

  const onScan = useCallback(
    (value) => {
      // While the same code stays in front of the camera, scan it once. Coming back later scans again.
      const now = Date.now();
      const heldInFrame = seen.current.value === value && now - seen.current.at < 2500;
      seen.current = { value, at: now };
      if (heldInFrame) return;
      if (mode === 'out') checkOut(value);
      else checkIn(value);
    },
    [checkIn, checkOut, mode],
  );

  if (!gymId) return <NoGym />;
  const approved = gym?.status === 'approved';

  return (
    <>
      <PageHeader title="Attendance" description="Scan a pass to check a member in or out. A visit with no checkout closes automatically after their limit, 6 hours unless they chose 12 or 24." actions={<GymSelector gyms={gyms} gymId={gymId} setGymId={setGymId} />} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <Card>
          <CardHeader>
            <CardTitle icon={ScanLine}>{mode === 'out' ? 'Check out' : 'Check in'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!approved ? (
              <p className="text-sm text-muted-foreground">Check-ins are available once your gym has been approved by WellStreak.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant={mode === 'in' ? 'default' : 'secondary'} onClick={() => setMode('in')}>
                    <LogIn /> Check in
                  </Button>
                  <Button variant={mode === 'out' ? 'default' : 'secondary'} onClick={() => setMode('out')}>
                    <LogOut /> Check out
                  </Button>
                </div>
                {scannerSupported ? (
                  <>
                    {cameraOn && <QrScanner onScan={onScan} paused={busy} />}
                    <Button variant={cameraOn ? 'secondary' : 'default'} className="w-full" onClick={() => setCameraOn((v) => !v)}>
                      {cameraOn ? <CameraOff /> : <Camera />} {cameraOn ? 'Stop camera' : 'Start camera scanner'}
                    </Button>
                  </>
                ) : (
                  <p className="rounded-md bg-background p-3 text-xs text-muted-foreground">This browser cannot scan QR codes with the camera. Use a recent Chrome/Edge or Android device, or paste the pass code below (shown under the member's QR code).</p>
                )}
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (mode === 'out') checkOut(manual);
                    else checkIn(manual);
                  }}
                >
                  <label htmlFor="manual-token" className="flex items-center gap-2 text-sm font-medium">
                    <Keyboard className="size-4" aria-hidden /> Enter pass code manually
                  </label>
                  <div className="flex gap-2">
                    <Input id="manual-token" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="FS1.…" autoComplete="off" />
                    <Button type="submit" loading={busy} disabled={!manual.trim()}>
                      {mode === 'out' ? <LogOut /> : <LogIn />} {mode === 'out' ? 'Check out' : 'Check in'}
                    </Button>
                  </div>
                </form>
                <ResultPanel result={result} timezone={timezone} />
              </>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          {inside.data?.items?.length > 0 && (
            <div>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <LogIn className="size-4" aria-hidden /> Inside now
              </h2>
              <Card className="divide-y divide-border">
                {inside.data.items.map((a) => (
                  <div key={a._id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span>
                      <span className="block font-medium">{a.member?.name || 'Former member'}</span>
                      <span className="text-xs text-muted-foreground">
                        Since {formatTime(a.checkedInAt, timezone)} · {formatStay(a.checkedInAt)}
                      </span>
                    </span>
                    <Button size="sm" variant="secondary" loading={busy} onClick={() => checkOutRow(a._id)}>
                      {!busy && <LogOut />} Check out
                    </Button>
                  </div>
                ))}
              </Card>
            </div>
          )}
          <div>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <Clock className="size-4" aria-hidden /> Recent visits
            </h2>
            <QueryState query={history} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={ClipboardCheck} title="No visits yet" description="Check-ins and checkouts appear here as members scan." />}>
              {({ items, meta }) => (
                <>
                  <Card className="divide-y divide-border">
                    {items.map((a) => (
                      <div key={a._id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span className="font-medium">{a.member?.name || 'Former member'}</span>
                        <span className="text-right text-muted-foreground">
                          <span className="block">
                            {formatTime(a.checkedInAt, timezone)}
                            {a.checkedOutAt ? ` – ${formatTime(a.checkedOutAt, timezone)}` : ' · Inside'}
                          </span>
                          <span className="block text-xs">
                            {a.checkedOutAt ? formatStay(a.checkedInAt, a.checkedOutAt) : formatStay(a.checkedInAt)}
                            {a.checkOutMethod === 'auto' ? ' · Closed automatically' : ''}
                          </span>
                        </span>
                      </div>
                    ))}
                  </Card>
                  <Pagination meta={meta} onPage={setPage} />
                </>
              )}
            </QueryState>
          </div>
        </div>
      </div>
    </>
  );
}
