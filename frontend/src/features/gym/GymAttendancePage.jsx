import { useQueryClient } from '@tanstack/react-query';
import { Camera, CameraOff, CheckCircle2, ClipboardCheck, Clock, Keyboard, LogIn, ScanLine, XCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { EmptyState, PageHeader, Pagination, QueryState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api, apiError, unwrap } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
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
        setError(err?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access or enter the code manually.' : 'Could not start the camera.');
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
            <p className="font-semibold">{result.data.member.name} checked in</p>
            <p className="text-muted-foreground">
              {result.data.membership.planName} · valid until {formatDate(result.data.membership.endDate, timezone)}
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
  const lastScan = useRef({ value: null, at: 0 });
  const history = useApi(['gym-attendance', gymId], gymId ? `/gyms/${gymId}/attendance` : null, { params: { page, limit: 20 }, paged: true, placeholderData: (prev) => prev });

  const checkIn = useCallback(
    async (token) => {
      const value = token.trim();
      if (!value || busy) return;
      setBusy(true);
      try {
        const data = unwrap(await api.post('/attendance/check-in', { gymId, token: value }));
        setResult({ kind: 'success', data });
        setManual('');
        qc.invalidateQueries({ queryKey: ['gym-attendance', gymId] });
        qc.invalidateQueries({ queryKey: ['gym-dashboard', gymId] });
      } catch (err) {
        const { message, status } = apiError(err);
        setResult({ kind: status === 409 ? 'duplicate' : 'error', message });
      } finally {
        setBusy(false);
      }
    },
    [busy, gymId, qc],
  );

  const onScan = useCallback(
    (value) => {
      // The same QR stays in frame for a while; ignore repeats for a few seconds.
      const now = Date.now();
      if (lastScan.current.value === value && now - lastScan.current.at < 5000) return;
      lastScan.current = { value, at: now };
      checkIn(value);
    },
    [checkIn],
  );

  if (!gymId) return <NoGym />;
  const approved = gym?.status === 'approved';

  return (
    <>
      <PageHeader title="Attendance" description="Scan a member's digital pass to check them in. Passes are verified on the server." actions={<GymSelector gyms={gyms} gymId={gymId} setGymId={setGymId} />} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <Card>
          <CardHeader>
            <CardTitle icon={ScanLine}>Check in</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!approved ? (
              <p className="text-sm text-muted-foreground">Check-ins are available once your gym has been approved by WellSphere.</p>
            ) : (
              <>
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
                    checkIn(manual);
                  }}
                >
                  <label htmlFor="manual-token" className="flex items-center gap-2 text-sm font-medium">
                    <Keyboard className="size-4" aria-hidden /> Enter pass code manually
                  </label>
                  <div className="flex gap-2">
                    <Input id="manual-token" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="FS1.…" autoComplete="off" />
                    <Button type="submit" loading={busy} disabled={!manual.trim()}>
                      {!busy && <LogIn />} Check in
                    </Button>
                  </div>
                </form>
                <ResultPanel result={result} timezone={timezone} />
              </>
            )}
          </CardContent>
        </Card>

        <div>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Clock className="size-4" aria-hidden /> Recent check-ins
          </h2>
          <QueryState query={history} isEmpty={(d) => !d.items.length} empty={<EmptyState icon={ClipboardCheck} title="No check-ins yet" description="Check-ins appear here as members scan in." />}>
            {({ items, meta }) => (
              <>
                <Card className="divide-y divide-border">
                  {items.map((a) => (
                    <div key={a._id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <span className="font-medium">{a.member?.name || 'Former member'}</span>
                      <span className="text-muted-foreground">{formatDateTime(a.checkedInAt, timezone)}</span>
                    </div>
                  ))}
                </Card>
                <Pagination meta={meta} onPage={setPage} />
              </>
            )}
          </QueryState>
        </div>
      </div>
    </>
  );
}
