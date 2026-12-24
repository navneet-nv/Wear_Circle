import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { GARMENT_SHAPES, type GarmentName, type GarmentShape } from './garment-shapes';
import './garment.css';

type Props = {
  name: GarmentName;
  color: string;
  trim?: string;
  className?: string;
};

function Layers({ shape }: { shape: GarmentShape }) {
  return (
    <>
      <path className="garment-body" d={shape.body} />
      {shape.shade && <path className="garment-shade" d={shape.shade} />}
      {shape.inside && <path className="garment-inside" d={shape.inside} />}
      {shape.trim && <path className="garment-trim" d={shape.trim} />}
      {shape.seams && <path className="garment-seams" d={shape.seams} />}
      {shape.stitching && <path className="garment-stitching" d={shape.stitching} />}
      {shape.buttons?.map(([x, y]) => (
        <circle key={`${x}-${y}`} className="garment-button" cx={x} cy={y} r={2.6} />
      ))}
    </>
  );
}

/** A decorative drawing. The text next to it names the garment, so it is hidden from readers. */
export function Garment({ name, color, trim = color, className }: Props) {
  const shape: GarmentShape = GARMENT_SHAPES[name];
  const gap = 12;
  const width = shape.pair ? shape.width * 2 + gap : shape.width;
  const style = { '--garment': color, '--garment-trim': trim } as CSSProperties;

  return (
    <svg
      aria-hidden
      preserveAspectRatio="xMidYMin meet"
      viewBox={`-6 -6 ${width + 18} ${shape.height + 20}`}
      className={cn('garment', className)}
      style={style}
    >
      <g className="garment-shadow" transform="translate(7 9)">
        <path d={shape.body} />
        {shape.pair && <path d={shape.body} transform={`translate(${width} 0) scale(-1 1)`} />}
      </g>
      <Layers shape={shape} />
      {shape.pair && (
        <g transform={`translate(${width} 0) scale(-1 1)`}>
          <Layers shape={shape} />
        </g>
      )}
    </svg>
  );
}
