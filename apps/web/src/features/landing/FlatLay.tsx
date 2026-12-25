import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react';
import { Garment } from '@/garments/Garment';
import type { Occasion } from './occasions';

const FALL_GAP_MS = 130;
const FALL_MS = 620;
/** The point in the fall animation where the garment touches the cloth. */
const LANDS_AT = 0.55;

type Props = {
  occasion: Occasion;
  /** Called with the centre of each garment at the moment it lands. */
  onLand?: (clientX: number, clientY: number) => void;
};

/** An outfit laid out on the cloth. Changing the occasion drops the new one in, piece by piece. */
export function FlatLay({ occasion, onLand }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!onLand) return;
    const pieces = [...(stageRef.current?.children ?? [])];
    const timers = pieces.map((piece, index) =>
      window.setTimeout(
        () => {
          const box = piece.getBoundingClientRect();
          onLand(box.left + box.width / 2, box.top + box.height / 2);
        },
        index * FALL_GAP_MS + FALL_MS * LANDS_AT,
      ),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [occasion, onLand]);

  const lean = (event: PointerEvent<HTMLDivElement>) => {
    const stage = event.currentTarget;
    const box = stage.getBoundingClientRect();
    stage.style.setProperty('--lean-x', String((event.clientX - box.left) / box.width - 0.5));
    stage.style.setProperty('--lean-y', String((event.clientY - box.top) / box.height - 0.5));
  };

  return (
    <div ref={stageRef} className="flat-lay" onPointerMove={lean} aria-hidden>
      {occasion.pieces.map((piece, index) => {
        const style = {
          left: `${piece.left}%`,
          top: `${piece.top}%`,
          width: `${piece.width}%`,
          '--turn': `${piece.turn}deg`,
          '--depth': `${(index + 1) * 7}px`,
          '--delay': `${index * FALL_GAP_MS}ms`,
        } as CSSProperties;
        return (
          <div key={`${occasion.cloth}-${piece.garment}`} className="flat-lay-piece" style={style}>
            <Garment
              name={piece.garment}
              color={piece.color}
              {...(piece.trim && { trim: piece.trim })}
            />
          </div>
        );
      })}
    </div>
  );
}
