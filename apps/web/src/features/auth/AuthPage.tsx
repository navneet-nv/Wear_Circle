import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { ClothName } from '@/cloth/cloths';
import { ClothPanel } from '@/cloth/ClothPanel';

type Props = { cloth: ClothName; title: string; children: ReactNode };

export function AuthPage({ cloth, title, children }: Props) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
      <header className="grid">
        <ClothPanel cloth={cloth} className="flex flex-col justify-between gap-6 p-5 sm:p-10">
          <Link to="/" className="display self-start py-2 text-3xl">
            WearCircle
          </Link>
          <h1
            data-calm
            className="display max-w-[9ch] text-5xl sm:text-7xl lg:text-[clamp(5rem,9vw,10rem)]"
          >
            {title}
          </h1>
        </ClothPanel>
      </header>
      <main className="flex items-center justify-center p-4 py-8">{children}</main>
    </div>
  );
}
