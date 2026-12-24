import { SignIn } from '@clerk/react';
import { AuthPage } from './AuthPage';

export function SignInPage() {
  return (
    <AuthPage cloth="college" title="Good to see you again">
      <SignIn routing="path" path="/sign-in" />
    </AuthPage>
  );
}
