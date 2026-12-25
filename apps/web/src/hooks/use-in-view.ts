import { useEffect, useState, type RefObject } from 'react';

/** Whether any part of the element is on screen. Used to stop animations nobody can see. */
export function useInView(ref: RefObject<Element | null>, atFirst = false): boolean {
  const [inView, setInView] = useState(atFirst);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry?.isIntersecting ?? false);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return inView;
}
