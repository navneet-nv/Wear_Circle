import { Button } from '@/components/ui/button';

export function ErrorFallback() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">This page stopped working</h1>
      <p className="text-muted-foreground">Your wardrobe is safe. Reloading usually fixes this.</p>
      <Button size="lg" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </main>
  );
}
