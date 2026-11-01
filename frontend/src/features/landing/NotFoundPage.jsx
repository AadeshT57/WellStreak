import { Home } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-5 py-28 text-center">
      <title>Page not found · WellStreak</title>
      <p className="text-6xl font-extrabold text-primary">404</p>
      <h1 className="text-xl font-semibold">This page doesn&apos;t exist</h1>
      <p className="text-sm text-muted-foreground">The link may be broken or the page may have moved.</p>
      <Button asChild className="mt-2">
        <Link to="/">
          <Home /> Back to home
        </Link>
      </Button>
    </div>
  );
}
