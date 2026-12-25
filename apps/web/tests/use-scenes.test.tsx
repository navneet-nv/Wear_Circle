import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScenes } from '../src/features/landing/use-scenes';

const LENGTHS_MS = [1000, 2000, 0] as const;

function Story({ moving }: { moving: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const begun = useScenes(ref, LENGTHS_MS, moving);
  return (
    <div ref={ref}>
      {begun.map((has, index) => (
        <p key={index} data-scene data-testid={`scene-${index}`}>
          {has ? 'begun' : 'waiting'}
        </p>
      ))}
    </div>
  );
}

let arrive: (...scenes: number[]) => void;
beforeEach(() => {
  vi.useFakeTimers();
  arrive = () => undefined;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: object[]) => void) {
        arrive = (...scenes) => {
          act(() => {
            callback(
              scenes.map((index) => ({
                isIntersecting: true,
                target: screen.getByTestId(`scene-${index}`),
              })),
            );
          });
        };
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
});

/** jsdom has no layout, so the tests say where each scene is. */
function layOut(sideBySide: boolean) {
  [0, 1, 2].forEach((index) => {
    const top = sideBySide ? 0 : index * 600;
    const box = new DOMRect(0, top, 300, 500);
    vi.spyOn(screen.getByTestId(`scene-${index}`), 'getBoundingClientRect').mockReturnValue(box);
  });
}

const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const states = () => [0, 1, 2].map((index) => screen.getByTestId(`scene-${index}`).textContent);

describe('scenes', () => {
  it('play in order when they are side by side, whichever arrives first', () => {
    render(<Story moving />);
    layOut(true);
    expect(states()).toEqual(['waiting', 'waiting', 'waiting']);
    arrive(2);
    wait(0);
    expect(states()).toEqual(['begun', 'waiting', 'waiting']);
    wait(1000);
    expect(states()).toEqual(['begun', 'begun', 'waiting']);
    wait(2000);
    expect(states()).toEqual(['begun', 'begun', 'begun']);
  });

  it('do not wait for each other when they are below each other', () => {
    render(<Story moving />);
    layOut(false);
    arrive(1);
    wait(0);
    expect(states()).toEqual(['waiting', 'begun', 'waiting']);
    arrive(2);
    wait(0);
    expect(states()).toEqual(['waiting', 'begun', 'begun']);
  });

  it('do not start while motion is off', () => {
    render(<Story moving={false} />);
    arrive(0, 1, 2);
    wait(5000);
    expect(states()).toEqual(['waiting', 'waiting', 'waiting']);
  });
});
