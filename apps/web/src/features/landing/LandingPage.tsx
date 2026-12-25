import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { CLOTHS } from '@/cloth/cloths';
import { useCloth } from '@/cloth/use-cloth';
import { useInView } from '@/hooks/use-in-view';
import { useMediaQuery } from '@/hooks/use-media-query';
import { ClosingCall } from './ClosingCall';
import { Hero } from './Hero';
import { HowItWorks } from './HowItWorks';
import './landing.css';
import { LandingHeader } from './LandingHeader';
import { OCCASIONS, type Occasion } from './occasions';
import { PrivacyPromise } from './PrivacyPromise';
import { Questions } from './Questions';
import { useThemeColor } from './use-theme-color';
import { WardrobeRail } from './WardrobeRail';

const CHANGE_EVERY_MS = 7000;
const FIRST = OCCASIONS[0] as Occasion;

/**
 * One cloth lies behind the whole page. It shows through at the top and the bottom, and it changes
 * with the occasion: once around by itself, or as soon as the visitor picks one.
 */
export function LandingPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const closingRef = useRef<HTMLElement>(null);
  const [occasion, setOccasion] = useState(FIRST);
  const [picked, setPicked] = useState(false);
  const [autoChanges, setAutoChanges] = useState(0);
  const [paused, setPaused] = useState(false);

  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const heroInView = useInView(heroRef);
  const closingInView = useInView(closingRef);
  const pastHero = !useInView(heroRef, true);
  const moving = !paused && !reducedMotion;
  const cloth = CLOTHS[occasion.cloth];

  const clothRef = useCloth(canvasRef, FIRST.cloth, moving && (heroInView || closingInView));
  useThemeColor(cloth.base);

  const change = useCallback(
    (next: Occasion, clientX: number, clientY: number) => {
      const arrivesAt = clothRef.current?.dyeTo(CLOTHS[next.cloth], clientX, clientY);
      // Each word changes colour when the dye reaches it, so it is readable on both cloths
      pageRef.current?.querySelectorAll<HTMLElement>('[data-dye]').forEach((element) => {
        const box = element.getBoundingClientRect();
        const wait = arrivesAt?.(box.left + box.width / 2, box.top + box.height / 2) ?? 0;
        element.style.setProperty('--wait', `${Math.round(wait)}ms`);
      });
      setOccasion(next);
    },
    [clothRef],
  );
  const pick = (next: Occasion, clientX: number, clientY: number) => {
    setPicked(true);
    change(next, clientX, clientY);
  };
  const land = useCallback(
    (clientX: number, clientY: number) => clothRef.current?.ripple(clientX, clientY, 1),
    [clothRef],
  );

  useEffect(() => {
    if (picked || autoChanges >= OCCASIONS.length || !moving || !heroInView) return;
    const timer = window.setTimeout(() => {
      const next = OCCASIONS[(OCCASIONS.indexOf(occasion) + 1) % OCCASIONS.length] ?? FIRST;
      change(next, window.innerWidth * 0.72, window.innerHeight * 0.5);
      setAutoChanges(autoChanges + 1);
    }, CHANGE_EVERY_MS);
    return () => window.clearTimeout(timer);
  }, [picked, autoChanges, moving, heroInView, occasion, change]);

  const style = {
    '--cloth': cloth.base,
    '--cloth-deep': cloth.deep,
    '--cloth-ink': cloth.ink,
  } as CSSProperties;

  return (
    <div ref={pageRef} className="landing" data-motion={moving ? 'on' : 'off'} style={style}>
      <canvas ref={canvasRef} className="landing-cloth" aria-hidden />
      <LandingHeader
        paused={paused}
        onTogglePause={() => setPaused(!paused)}
        following={pastHero}
      />
      <main>
        <Hero ref={heroRef} occasion={occasion} onPick={pick} onLand={land} announce={picked} />
        <HowItWorks moving={moving} />
        <WardrobeRail moving={moving} />
        <PrivacyPromise moving={moving} />
        <Questions />
      </main>
      <ClosingCall ref={closingRef} occasion={occasion} moving={moving} />
    </div>
  );
}
