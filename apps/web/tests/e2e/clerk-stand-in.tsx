import { useSyncExternalStore, type FormEvent, type ReactNode } from 'react';

// Takes the place of @clerk/react in the browser tests, through an alias in vite.config.ts next to
// this file. It signs anybody in by their email address. The API of the tests believes it, the real
// one does not.
const KEY = 'e2e-user';
const listeners = new Set<() => void>();
let goTo: (to: string) => void = (to) => window.location.assign(to);

function setUser(email: string | null) {
  if (email) localStorage.setItem(KEY, email);
  else localStorage.removeItem(KEY);
  listeners.forEach((listener) => listener());
}

const useUser = () =>
  useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => localStorage.getItem(KEY),
  );

type ProviderProps = { children: ReactNode; routerPush: (to: string) => void };

export function ClerkProvider({ children, routerPush }: ProviderProps) {
  goTo = routerPush;
  return children;
}

export const ClerkFailed = () => null;

const signOut = ({ redirectUrl }: { redirectUrl: string }) => {
  setUser(null);
  goTo(redirectUrl);
  return Promise.resolve();
};

const getToken = () => {
  const user = localStorage.getItem(KEY);
  return Promise.resolve(user && `e2e:${user}`);
};

export function useAuth() {
  const userId = useUser();
  return { isLoaded: true, isSignedIn: userId !== null, userId, getToken, signOut };
}

function EmailForm({ label }: { label: string }) {
  const enter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email');
    if (typeof email !== 'string') return;
    setUser(email);
    goTo(new URLSearchParams(window.location.search).get('redirect_url') ?? '/app');
  };
  return (
    <form onSubmit={enter}>
      <label>
        Email address <input name="email" type="email" required />
      </label>
      <button type="submit">{label}</button>
    </form>
  );
}

export const SignIn = () => <EmailForm label="Sign in" />;
export const SignUp = () => <EmailForm label="Create account" />;

export const UserButton = () => (
  <button type="button" onClick={() => void signOut({ redirectUrl: '/' })}>
    Sign out
  </button>
);
