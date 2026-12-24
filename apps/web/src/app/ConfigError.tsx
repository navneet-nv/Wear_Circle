/** Shown instead of a blank page when the build is missing required settings. */
export function ConfigError({ invalidKeys }: { invalidKeys: string[] }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">WearWise is not set up yet</h1>
      <p>These settings are missing or invalid:</p>
      <ul className="list-disc pl-5 font-mono text-sm">
        {invalidKeys.map((key) => (
          <li key={key}>{key}</li>
        ))}
      </ul>
      <p className="text-muted-foreground">
        For local development, copy apps/web/.env.example to apps/web/.env, fill it in and restart.
      </p>
    </main>
  );
}
