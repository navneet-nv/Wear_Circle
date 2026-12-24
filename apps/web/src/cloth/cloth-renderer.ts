import type { Cloth } from './cloths';
import {
  FRAGMENT_SHADER,
  MAX_CALM_AREAS,
  MAX_RIPPLES,
  UNIT_PX,
  VERTEX_SHADER,
} from './cloth-shader';

const DYE_SECONDS = 1.9;
// From the shader: how far ahead of its average position the dye front runs
const FRONT_SPEED = 1.42;
const AVERAGE_GRAIN = 0.17;
const MAX_PIXEL_RATIO = 1.5;
const MIN_PIXEL_RATIO = 0.5;
const SLOW_FRAME_MS = 24;
const FRAMES_PER_CHECK = 30;

export type ClothRenderer = {
  /**
   * Soaks a new cloth outwards from a point on the screen. Returns a function that tells in how
   * many milliseconds the dye reaches another point, so text can change colour with it.
   */
  dyeTo(cloth: Cloth, clientX: number, clientY: number): (x: number, y: number) => number;
  /** Drops something on the cloth. Strength 1 is a light garment. */
  ripple(clientX: number, clientY: number, strength: number): void;
  movePointer(clientX: number, clientY: number): void;
  releasePointer(): void;
  /** Animating costs battery, so callers stop it when the cloth is hidden or paused. */
  setRunning(running: boolean): void;
  destroy(): void;
};

type Ripple = { x: number; y: number; startedAt: number; strength: number };
type Dye = { cloth: Cloth; clientX: number; clientY: number };

function toRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function link(gl: WebGLRenderingContext): WebGLProgram | null {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Returns null when the device cannot draw it; the plain dye colour behind the canvas remains. */
export function createClothRenderer(
  canvas: HTMLCanvasElement,
  first: Cloth,
  /** The pattern fades out behind these, so text on them stays readable. */
  calmElements: Element[] = [],
): ClothRenderer | null {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
  });
  const program = gl && link(gl);
  if (!gl || !program) return null;

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const locations = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
    return locations.get(name) ?? null;
  };

  const setCloth = (side: 'Old' | 'New', cloth: Cloth) => {
    gl.uniform3fv(at(`u${side}Base`), toRgb(cloth.base));
    gl.uniform3fv(at(`u${side}Deep`), toRgb(cloth.deep));
    gl.uniform3fv(at(`u${side}Light`), toRgb(cloth.light));
    gl.uniform3fv(at(`u${side}Motif`), toRgb(cloth.motif));
    gl.uniform1f(at(`u${side}Weave`), cloth.weave);
  };

  let pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  let running = false;
  let destroyed = false;
  let frame = 0;
  let lastTime = 0;
  // Starts part-way in, because the folds line up too neatly at zero
  let clothTime = 20;
  let current: Cloth = first;
  let spread = 1;
  let waiting: Dye | null = null;
  let ripples: Ripple[] = [];
  const pointer = { x: 0, y: 0, pressure: 0, target: 0 };
  const timing = { frames: 0, total: 0 };

  const toCloth = (clientX: number, clientY: number) => {
    const box = canvas.getBoundingClientRect();
    return {
      x: (clientX - box.left - box.width / 2) / UNIT_PX,
      y: -(clientY - box.top - box.height / 2) / UNIT_PX,
    };
  };

  const resize = () => {
    const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  };

  /** The distance from a point to the farthest corner. */
  const reachFrom = (origin: { x: number; y: number }) =>
    Math.hypot(
      Math.abs(origin.x) + canvas.clientWidth / 2 / UNIT_PX,
      Math.abs(origin.y) + canvas.clientHeight / 2 / UNIT_PX,
    );

  const startDye = ({ cloth, clientX, clientY }: Dye) => {
    const origin = toCloth(clientX, clientY);
    setCloth('Old', current);
    setCloth('New', cloth);
    gl.uniform2f(at('uOrigin'), origin.x, origin.y);
    gl.uniform1f(at('uReach'), reachFrom(origin));
    current = cloth;
    spread = 0;
  };

  const calmAreas = () => {
    const areas = new Float32Array(MAX_CALM_AREAS * 4);
    calmElements.slice(0, MAX_CALM_AREAS).forEach((element, index) => {
      const box = element.getBoundingClientRect();
      const centre = toCloth(box.left + box.width / 2, box.top + box.height / 2);
      const size = [box.width / 2 / UNIT_PX, box.height / 2 / UNIT_PX];
      areas.set([centre.x, centre.y, ...size], index * 4);
    });
    return areas;
  };

  const draw = () => {
    resize();
    gl.uniform2f(at('uResolution'), canvas.width, canvas.height);
    gl.uniform1f(at('uPixelRatio'), pixelRatio);
    gl.uniform1f(at('uTime'), clothTime);
    gl.uniform1f(at('uSpread'), spread);
    gl.uniform3f(at('uPointer'), pointer.x, pointer.y, pointer.pressure);
    const data = new Float32Array(MAX_RIPPLES * 4);
    ripples.forEach((ripple, index) => {
      data.set([ripple.x, ripple.y, clothTime - ripple.startedAt, ripple.strength], index * 4);
    });
    gl.uniform4fv(at('uRipples'), data);
    gl.uniform4fv(at('uCalm'), calmAreas());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /** Slow phones get a softer picture instead of a stuttering one. */
  const adaptResolution = (elapsedMs: number) => {
    // A long gap means the tab was in the background, which says nothing about speed
    if (elapsedMs > 250) return;
    timing.frames += 1;
    timing.total += elapsedMs;
    if (timing.frames < FRAMES_PER_CHECK) return;
    const average = timing.total / timing.frames;
    if (average > SLOW_FRAME_MS) pixelRatio = Math.max(MIN_PIXEL_RATIO, pixelRatio * 0.8);
    timing.frames = 0;
    timing.total = 0;
  };

  const step = (now: number) => {
    if (!running || destroyed) return;
    const elapsedMs = now - lastTime;
    lastTime = now;
    adaptResolution(elapsedMs);
    const seconds = Math.min(elapsedMs / 1000, 0.05);
    clothTime += seconds;

    if (spread < 1) {
      // Someone tapping quickly should not have to wait for the earlier dye
      spread = Math.min(1, spread + (seconds / DYE_SECONDS) * (waiting ? 4 : 1));
      if (spread === 1 && waiting) {
        const next = waiting;
        waiting = null;
        startDye(next);
      }
    }
    pointer.pressure += (pointer.target - pointer.pressure) * Math.min(1, seconds * 7);
    ripples = ripples.filter((ripple) => clothTime - ripple.startedAt < 2.6);
    draw();
    frame = requestAnimationFrame(step);
  };

  const onLost = (event: Event) => {
    event.preventDefault();
    running = false;
    canvas.hidden = true;
  };
  const resizeObserver = new ResizeObserver(() => {
    if (!running && !destroyed) draw();
  });

  canvas.addEventListener('webglcontextlost', onLost);
  setCloth('Old', first);
  setCloth('New', first);
  draw();
  resizeObserver.observe(canvas);

  return {
    dyeTo(cloth, clientX, clientY) {
      if (!running) {
        // Paused or reduced motion: change at once
        current = cloth;
        spread = 1;
        waiting = null;
        setCloth('New', cloth);
        draw();
        return () => 0;
      }
      // An earlier dye finishes first, at four times the speed
      const headStart = spread < 1 ? ((1 - spread) * DYE_SECONDS) / 4 : 0;
      if (spread < 1) waiting = { cloth, clientX, clientY };
      else startDye({ cloth, clientX, clientY });

      const origin = toCloth(clientX, clientY);
      const reach = reachFrom(origin);
      return (x, y) => {
        const point = toCloth(x, y);
        const distance = Math.hypot(point.x - origin.x, point.y - origin.y) / reach;
        const share = Math.min(1, (distance + AVERAGE_GRAIN) / FRONT_SPEED);
        return (headStart + share * DYE_SECONDS) * 1000;
      };
    },
    ripple(clientX, clientY, strength) {
      if (!running) return;
      const point = toCloth(clientX, clientY);
      ripples = [...ripples, { ...point, startedAt: clothTime, strength: strength * 0.022 }];
      ripples = ripples.slice(-MAX_RIPPLES);
    },
    movePointer(clientX, clientY) {
      const point = toCloth(clientX, clientY);
      pointer.x = point.x;
      pointer.y = point.y;
      pointer.target = 1;
    },
    releasePointer() {
      pointer.target = 0;
    },
    setRunning(next) {
      if (next === running || destroyed) return;
      running = next;
      if (!running) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(step);
    },
    destroy() {
      destroyed = true;
      running = false;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
    },
  };
}
