type Props = { title: string; children: string };

/** Placeholder for pages that a later stage builds. */
export function ComingSoon({ title, children }: Props) {
  return (
    <div className="max-w-prose space-y-2">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{children}</p>
    </div>
  );
}
