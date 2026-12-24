import type { ReactNode } from 'react';

type Props = { title: string; text: string; children: ReactNode };

/** Placeholder for pages that a later stage builds. The children are its picture. */
export function ComingSoon({ title, text, children }: Props) {
  return (
    <div className="grid min-h-[70dvh] content-center justify-items-center gap-6 text-center">
      <div aria-hidden className="flex items-end justify-center gap-3">
        {children}
      </div>
      <div className="max-w-md space-y-2">
        <h1 className="display text-6xl">{title}</h1>
        <p className="text-lg text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}
