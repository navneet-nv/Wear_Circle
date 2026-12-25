import { useCallback, useEffect, useRef, type RefObject } from 'react';

const STIFFNESS = 46;
const DAMPING = 2.4;
const MAX_DEGREES = 24;
const STILL = 0.02;

/**
 * Hangs the children like clothes on a rail: moving the rail, or scrolling the page, swings them.
 * Each garment is a damped spring, and heavier ones (later in the pattern) react more slowly.
 * Returns a function that gives them all a push.
 */
export function useRailSwing(
  railRef: RefObject<HTMLElement | null>,
  active: boolean,
): (amount: number) => void {
  const pushRef = useRef<((amount: number) => void) | null>(null);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail || !active) return;

    const hangers = [...rail.querySelectorAll<HTMLElement>('[data-hanger]')];
    const swings = hangers.map((_, index) => ({
      angle: 0,
      speed: 0,
      weight: 1 + (index % 4) * 0.16,
    }));
    let frame = 0;
    let lastTime = 0;
    let lastRailX = rail.scrollLeft;
    let lastPageY = window.scrollY;

    const step = (now: number) => {
      const seconds = Math.min((now - lastTime) / 1000, 0.032);
      lastTime = now;
      let moving = false;
      swings.forEach((swing, index) => {
        const pull = (-STIFFNESS * swing.angle) / swing.weight - DAMPING * swing.speed;
        swing.speed += pull * seconds;
        swing.angle += swing.speed * seconds;
        const still = Math.abs(swing.angle) < STILL && Math.abs(swing.speed) < STILL;
        if (still) swing.angle = swing.speed = 0;
        else moving = true;
        hangers[index]?.style.setProperty('rotate', `${swing.angle.toFixed(2)}deg`);
      });
      frame = moving ? requestAnimationFrame(step) : 0;
    };

    const push = (amount: (index: number) => number) => {
      swings.forEach((swing, index) => {
        const speed = swing.speed + amount(index) / swing.weight;
        const limit = MAX_DEGREES * Math.sqrt(STIFFNESS);
        swing.speed = Math.max(-limit, Math.min(limit, speed));
      });
      if (frame) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(step);
    };

    const onRailScroll = () => {
      const moved = rail.scrollLeft - lastRailX;
      lastRailX = rail.scrollLeft;
      push(() => moved * 0.9);
    };
    const onPageScroll = () => {
      const moved = window.scrollY - lastPageY;
      lastPageY = window.scrollY;
      push((index) => moved * 0.16 * (index % 2 ? 1 : -1));
    };
    const onHover = (event: PointerEvent) => {
      const hanger = (event.target as Element).closest('[data-hanger]');
      const index = hangers.indexOf(hanger as HTMLElement);
      if (index < 0) return;
      push((other) => (other === index ? 46 : Math.abs(other - index) === 1 ? 14 : 0));
    };

    pushRef.current = (amount) => push((index) => amount * (index % 2 ? 1 : -1));
    rail.addEventListener('scroll', onRailScroll, { passive: true });
    rail.addEventListener('pointerover', onHover);
    window.addEventListener('scroll', onPageScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      pushRef.current = null;
      rail.removeEventListener('scroll', onRailScroll);
      rail.removeEventListener('pointerover', onHover);
      window.removeEventListener('scroll', onPageScroll);
    };
  }, [railRef, active]);

  return useCallback((amount: number) => pushRef.current?.(amount), []);
}
