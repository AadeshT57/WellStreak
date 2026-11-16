import { Apple, Copy, Dumbbell, Plus, Repeat } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { PageHeader } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { titleCase } from '@/lib/utils';
import { TodaySession, WaterCounter } from './daily';

export default function LogPage() {
  const navigate = useNavigate();
  const dashboard = useApi(['fitness', 'dashboard'], '/fitness/dashboard');
  const routines = useApi(['fitness', 'routines'], '/fitness/routines');
  const copy = useAction(() => api.post('/fitness/nutrition-logs/copy-yesterday'), {
    invalidate: [['fitness']],
    onSuccess: () => navigate('/app/nutrition'),
  });
  const data = dashboard.data;

  return (
    <>
      <PageHeader
        title="Record"
        description="Write down today’s workout, meals and water."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link to="/app/workouts?repeat=1">
                <Repeat /> Repeat last
              </Link>
            </Button>
            <Button asChild>
              <Link to="/app/workouts?new=1">
                <Plus /> Workout
              </Link>
            </Button>
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <TodaySession session={data?.todaySession} meals={data?.todayMeals} />
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle icon={Dumbbell}>Your routines</CardTitle>
            </CardHeader>
            <CardContent>
              {routines.data?.length ? (
                <ul className="space-y-2">
                  {routines.data.map((routine) => (
                    <li key={routine._id} className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{routine.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {titleCase(routine.category)} · {routine.exercises?.length || 0} exercises
                        </p>
                      </div>
                      <Button asChild size="sm" variant="secondary">
                        <Link to={`/app/workouts?routine=${routine._id}`}>Start</Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Save a workout as a routine and it will show up here for one-tap logging.</p>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          <WaterCounter />
          <Card>
            <CardHeader>
              <CardTitle icon={Apple}>Meals</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Button asChild>
                <Link to="/app/nutrition?new=1">
                  <Plus /> Log a meal
                </Link>
              </Button>
              <Button variant="secondary" onClick={() => copy.mutate()} loading={copy.isPending}>
                {!copy.isPending && <Copy />} Same as yesterday
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
