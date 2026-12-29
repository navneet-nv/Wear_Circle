import { CURRENT_POLICY } from '@wearcircle/shared';
import type { ReactNode } from 'react';
import { Link, ScrollRestoration } from 'react-router';
import { LegalLinks } from './LegalLinks';

const IS_DRAFT = CURRENT_POLICY.startsWith('draft');

type Props = {
  title: string;
  /** For the texts that people agree to. */
  isAgreement?: boolean;
  children: ReactNode;
};

/** A public page of text. Works without signing in, and loads nothing of the sign-in service. */
export function LegalPage({ title, isAgreement = false, children }: Props) {
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 text-lg leading-relaxed">
      <header className="flex h-16 items-center">
        <Link to="/" className="display py-2 text-3xl text-primary">
          WearCircle
        </Link>
      </header>
      <main className="space-y-10 pt-6 pb-14">
        <h1 className="display text-6xl sm:text-7xl">{title}</h1>
        {isAgreement && IS_DRAFT && (
          <p role="note" className="rounded-2xl bg-secondary p-4 text-base">
            This text is a draft. It is still being checked and can change before launch.
          </p>
        )}
        {children}
      </main>
      <footer className="border-t pt-4 text-base">
        <LegalLinks className="flex flex-wrap gap-x-6 [&_a]:grid [&_a]:min-h-11 [&_a]:content-center [&_a]:underline [&_a]:underline-offset-4" />
      </footer>
      <ScrollRestoration />
    </div>
  );
}
