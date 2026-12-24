import { SignUp } from '@clerk/react';
import { AuthPage } from './AuthPage';

export function SignUpPage() {
  return (
    <AuthPage cloth="reception" title="Start your wardrobe">
      <SignUp routing="path" path="/sign-up" />
    </AuthPage>
  );
}
