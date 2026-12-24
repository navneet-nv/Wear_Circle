import { SignUp } from '@clerk/react';

export function SignUpPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <SignUp routing="path" path="/sign-up" />
    </main>
  );
}
