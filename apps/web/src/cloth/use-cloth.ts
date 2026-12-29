import { useEffect, useRef, type RefObject } from 'react';
import type { ClothRenderer } from './cloth-renderer';
import { CLOTHS, type ClothName } from './cloths';

const RIPPLE_EVERY_PX = 90;

/**
 * Draws a live cloth on the canvas and lets the pointer press and stroke it. The renderer loads
 * after the first paint, so text is never held up. The pattern stays clear of any element next to
 * the canvas that is marked with `data-calm`. Until then, and on devices without WebGL, the
 * canvas's plain background colour shows. When `name` changes, the new cloth soaks in from the text,
 * whose colour changes at the same moment.
 */
export function useCloth(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  name: ClothName,
  running: boolean,
): RefObject<ClothRenderer | null> {
  const rendererRef = useRef<ClothRenderer | null>(null);
  const nameRef = useRef(name);
  const runningRef = useRef(running);

  useEffect(() => {
    runningRef.current = running;
    rendererRef.current?.setRunning(running && !document.hidden);
  }, [running]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (nameRef.current === name || !canvas) return;
    nameRef.current = name;
    const text = canvas.parentElement?.querySelector('[data-calm]') ?? canvas;
    const { left, top, width, height } = text.getBoundingClientRect();
    rendererRef.current?.dyeTo(CLOTHS[name], left + width / 2, top + height / 2);
  }, [canvasRef, name]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let lastRipple = { x: 0, y: 0 };

    void import('./cloth-renderer').then(({ createClothRenderer }) => {
      if (cancelled) return;
      const calm = canvas.parentElement?.querySelectorAll('[data-calm]') ?? [];
      rendererRef.current = createClothRenderer(canvas, CLOTHS[nameRef.current], [...calm]);
      rendererRef.current?.setRunning(runningRef.current && !document.hidden);
    });

    const onMove = ({ clientX, clientY }: PointerEvent) => {
      rendererRef.current?.movePointer(clientX, clientY);
      const distance = Math.hypot(clientX - lastRipple.x, clientY - lastRipple.y);
      if (distance < RIPPLE_EVERY_PX) return;
      lastRipple = { x: clientX, y: clientY };
      rendererRef.current?.ripple(clientX, clientY, 0.32);
    };
    const onDown = ({ clientX, clientY }: PointerEvent) => {
      rendererRef.current?.ripple(clientX, clientY, 1.1);
    };
    const onRelease = () => rendererRef.current?.releasePointer();
    const onVisibility = () => {
      rendererRef.current?.setRunning(runningRef.current && !document.hidden);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointercancel', onRelease);
    document.documentElement.addEventListener('pointerleave', onRelease);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      rendererRef.current?.destroy();
      rendererRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointercancel', onRelease);
      document.documentElement.removeEventListener('pointerleave', onRelease);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [canvasRef]);

  return rendererRef;
}
