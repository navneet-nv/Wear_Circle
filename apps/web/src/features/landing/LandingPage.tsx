import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

/** A minimal public page. The full landing page is task S4.1. */
export function LandingPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 p-6">
      <p className="text-lg font-semibold text-primary">WearWise</p>
      <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        Never wonder what to wear again
      </h1>
      <p className="max-w-prose text-lg text-muted-foreground">
        Photograph your clothes, say where you are going, and get complete outfits made only from
        what you already own.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link to="/sign-up">Get started</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/sign-in">Sign in</Link>
        </Button>
      </div>
    </main>
  );
}
