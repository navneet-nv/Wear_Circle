import { useEffect, useState, type RefObject } from 'react';

/** How much of a scene must be on screen before it plays. */
const VISIBLE = 0.35;

function areSideBySide(a: Element, b: Element): boolean {
  const [first, second] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
  return first.top < second.bottom && second.top < first.bottom;
}

/**
 * Plays every `[data-scene]` inside the root once, when it scrolls into view. Scenes that are side
 * by side play in order, so on a laptop they tell one story. Below each other, as on a phone, none
 * waits for another, so nobody who scrolls fast looks at an empty one. Returns which scenes have
 * begun; the CSS does the rest. Nothing is hidden while motion is off.
 */
export function useScenes(
  rootRef: RefObject<Element | null>,
  lengthsMs: readonly number[],
  moving: boolean,
): boolean[] {
  const [begun, setBegun] = useState(() => lengthsMs.map(() => false));

  useEffect(() => {
    if (!moving) return;
    const scenes = [...(rootRef.current?.querySelectorAll('[data-scene]') ?? [])];
    const waiting = new Set(scenes);
    const timers: number[] = [];

    const play = (arrived: Element) => {
      let startsIn = 0;
      scenes.forEach((scene, index) => {
        if (!waiting.has(scene)) return;
        if (scene !== arrived && !areSideBySide(scene, arrived)) return;
        waiting.delete(scene);
        const begin = () => setBegun((all) => all.with(index, true));
        timers.push(window.setTimeout(begin, startsIn));
        startsIn += lengthsMs[index] ?? 0;
      });
    };
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(({ isIntersecting, target }) => {
          if (isIntersecting && waiting.has(target)) play(target);
        });
      },
      { threshold: VISIBLE },
    );
    scenes.forEach((scene) => observer.observe(scene));
    return () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [rootRef, lengthsMs, moving]);

  return begun;
}
