import { useRef, type CSSProperties, type ReactNode } from 'react';
import { useInView } from '@/hooks/use-in-view';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { CLOTHS, type ClothName } from './cloths';
import { useCloth } from './use-cloth';

type Props = { cloth: ClothName; className?: string; children: ReactNode };

/** A panel of live cloth with content on top. Mark text blocks with `data-calm`. */
export function ClothPanel({ cloth, className, children }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inView = useInView(canvasRef);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  useCloth(canvasRef, cloth, inView && !reducedMotion);
  const { base, ink } = CLOTHS[cloth];

  return (
    <section
      className={cn('relative isolate overflow-hidden', className)}
      style={{ '--cloth': base, '--cloth-ink': ink, color: ink } as CSSProperties}
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute inset-0 -z-10 size-full bg-(--cloth)"
      />
      {children}
    </section>
  );
}
