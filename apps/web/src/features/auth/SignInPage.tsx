import { SignIn } from '@clerk/react';

export function SignInPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <SignIn routing="path" path="/sign-in" />
    </main>
  );
}
