export const MAX_RIPPLES = 6;
/** Areas behind text where the pattern fades out, like the plain field of a sari. */
export const MAX_CALM_AREAS = 3;
/** One shader unit in CSS pixels, so motifs have the same size on every screen. */
export const UNIT_PX = 700;

export const VERTEX_SHADER = `
attribute vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

/**
 * Folds are a sum of warped sine waves, which costs far less than noise textures on phones. The
 * slope of that height gives the light, and also bends the woven pattern so it follows the folds.
 */
export const FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uResolution;
uniform float uPixelRatio;
uniform float uTime;
uniform vec3 uPointer;                  // x, y, pressure
uniform vec4 uRipples[${MAX_RIPPLES}];  // x, y, age, strength
uniform vec4 uCalm[${MAX_CALM_AREAS}];     // centre x, y, half width, half height
uniform float uSpread;                  // 0 = old dye everywhere, 1 = new dye everywhere
uniform vec2 uOrigin;
uniform float uReach;
uniform vec3 uOldBase, uOldDeep, uOldLight, uOldMotif;
uniform vec3 uNewBase, uNewDeep, uNewLight, uNewMotif;
uniform float uOldWeave, uNewWeave;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Each layer is turned, so the grid behind the noise never shows as squares
const mat2 TURN = mat2(0.80, 0.60, -0.60, 0.80);

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float foldHeight(vec2 p) {
  float t = uTime;
  vec2 q = p + 0.34 * vec2(sin(p.y * 1.9 + t * 0.31), cos(p.x * 1.5 - t * 0.23));
  float a = dot(q, vec2(0.86, 0.52)) * 4.6 + t * 0.34 + 1.35 * sin(q.x * 1.1 + q.y * 1.5 - t * 0.21);
  float b = dot(q, vec2(-0.42, 0.91)) * 7.4 - t * 0.27 + 1.10 * sin(q.y * 2.4 + t * 0.19);
  float c = dot(q, vec2(0.97, -0.24)) * 13.5 + 2.4 * sin(q.x * 2.2 - t * 0.16);
  // Rounding one side of the wave and tightening the other makes a fold rather than a bump
  float fold = sin(a + 0.72 * sin(a));
  float h = fold * 0.108 + sin(b + 0.5 * fold) * 0.040 + sin(c + fold) * 0.0105;

  float away = distance(p, uPointer.xy);
  h -= uPointer.z * 0.055 * exp(-away * away * 26.0);
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRipples[i];
    if (r.w > 0.0) {
      float d = distance(p, r.xy) - r.z * 0.85;
      h += r.w * sin(d * 30.0) * exp(-abs(d) * 9.0) * exp(-r.z * 2.1);
    }
  }
  return h;
}

// x = how much motif colour, y = how metallic it is
vec2 bandhani(vec2 uv) {
  vec2 g = uv * 29.0;
  vec2 cell = floor(g);
  vec2 jitter = vec2(hash(cell), hash(cell + 7.7)) - 0.5;
  float d = length(fract(g) - 0.5 - jitter * 0.16);
  vec2 block = abs(mod(cell, 12.0) - 5.5);
  float diamond = block.x + block.y;
  float shown = max(step(diamond, 2.5), step(abs(diamond - 6.0), 0.6));
  shown = max(shown, step(9.5, diamond));
  float ring = smoothstep(0.36, 0.29, d) * smoothstep(0.08, 0.14, d);
  return vec2(ring * shown * 0.92, 0.0);
}

vec2 leheriya(vec2 uv) {
  float s = (uv.x + uv.y) * 7.0 + 0.42 * sin((uv.x - uv.y) * 9.0);
  float band = floor(s);
  float f = fract(s);
  float width = 0.16 + 0.22 * hash(vec2(band, 3.0));
  float edge = 0.03;
  float line = smoothstep(0.0, edge, f) * smoothstep(width + edge, width, f);
  float thin = smoothstep(0.62, 0.64, f) * smoothstep(0.69, 0.67, f);
  return vec2(max(line * 0.78, thin * 0.5), 0.0);
}

vec2 zari(vec2 uv) {
  vec2 g = uv * vec2(7.2, 6.0);
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 c = fract(g) - 0.5;
  c.x *= 0.84;
  float r = length(c);
  float angle = atan(c.y, c.x);
  float petals = 0.115 + 0.062 * cos(angle * 6.0);
  float flower = smoothstep(petals + 0.012, petals - 0.012, r) * smoothstep(0.030, 0.045, r);
  float heart = smoothstep(0.024, 0.014, r);
  float halo = smoothstep(0.014, 0.004, abs(r - 0.235)) * step(0.0, cos(angle * 12.0));
  return vec2(max(max(flower, heart), halo * 0.8), 1.0);
}

vec2 denim(vec2 uv, vec2 pixel) {
  // One flat-felled seam with its two rows of topstitching
  float seam = uv.x * 0.94 - uv.y * 0.34 - 0.42;
  float along = uv.x * 0.34 + uv.y * 0.94;
  float dash = smoothstep(0.18, 0.24, fract(along * 34.0));
  float rows = smoothstep(0.0032, 0.0018, abs(abs(seam) - 0.017));
  return vec2(rows * dash, 0.0);
}

vec2 shirting(vec2 uv) {
  float f = abs(fract(uv.x * 25.0) - 0.5);
  float g = abs(fract(uv.x * 25.0 + 0.32) - 0.5);
  return vec2(max(smoothstep(0.075, 0.045, f) * 0.72, smoothstep(0.03, 0.01, g) * 0.4), 0.0);
}

float threads(float weave, vec2 pixel) {
  if (weave > 2.5 && weave < 3.5) {
    float twill = sin((pixel.x + pixel.y) * 1.25);
    float slub = noise(vec2(pixel.x * 0.9, pixel.y * 0.05)) - 0.5;
    return twill * 0.085 + slub * 0.26;
  }
  return (sin(pixel.x * 2.1) + sin(pixel.y * 2.1)) * 0.018;
}

float calmAt(vec2 p) {
  float calm = 0.0;
  for (int i = 0; i < ${MAX_CALM_AREAS}; i++) {
    vec4 area = uCalm[i];
    vec2 outside = max(abs(p - area.xy) - area.zw, 0.0);
    if (area.z > 0.0) calm = max(calm, 1.0 - smoothstep(0.0, 0.16, length(outside)));
  }
  return calm;
}

vec3 weaveColor(float weave, vec2 uv, vec2 pixel, float shade, float shine, float calm,
                vec3 base, vec3 deep, vec3 light, vec3 motif) {
  vec2 pattern;
  if (weave < 0.5) pattern = bandhani(uv);
  else if (weave < 1.5) pattern = leheriya(uv);
  else if (weave < 2.5) pattern = zari(uv);
  else if (weave < 3.5) pattern = denim(uv, pixel);
  else pattern = shirting(uv);

  pattern.x *= 1.0 - calm * 0.93;
  float gloss = (weave > 2.5 && weave < 3.5) ? 0.16 : 1.0;
  vec3 ground = mix(deep, base, smoothstep(0.02, 0.68, shade));
  ground += (light - base) * smoothstep(0.62, 1.0, shade) * 0.42;
  vec3 thread = motif * (0.52 + 0.62 * shade + pattern.y * shine * 1.5);
  vec3 color = mix(ground, thread, pattern.x);
  color *= 1.0 + threads(weave, pixel);
  return color + light * shine * 0.24 * gloss * (1.0 - pattern.x * 0.6);
}

void main() {
  vec2 pixel = gl_FragCoord.xy / uPixelRatio;
  vec2 p = (pixel - 0.5 * uResolution / uPixelRatio) / ${UNIT_PX.toFixed(1)};

  const float e = 0.0035;
  float h = foldHeight(p);
  vec2 slope = vec2(foldHeight(p + vec2(e, 0.0)) - h, foldHeight(p + vec2(0.0, e)) - h) / e;
  vec3 normal = normalize(vec3(-slope * 1.55, 1.0));

  vec3 toLight = normalize(vec3(-0.55, 0.62, 0.56));
  float shade = clamp(dot(normal, toLight) * 0.72 + 0.17 + h * 1.15, 0.0, 1.0);
  // Satin shines in long streaks along the threads instead of round highlights
  vec3 along = normalize(vec3(0.30, 1.0, 0.0) - normal * dot(vec3(0.30, 1.0, 0.0), normal));
  float across = dot(along, normalize(toLight + vec3(0.0, 0.0, 1.0)));
  float shine = pow(sqrt(max(0.0, 1.0 - across * across)), 46.0) * smoothstep(0.25, 0.8, shade);

  vec2 uv = p + slope * 0.022;
  float calm = calmAt(p);
  // Gentler folds behind text keep it readable in every light
  shade = mix(shade, 0.42 + shade * 0.24, calm * 0.85);
  shine *= 1.0 - calm * 0.8;
  vec3 color;
  if (uSpread >= 1.0) {
    color = weaveColor(uNewWeave, uv, pixel, shade, shine, calm, uNewBase, uNewDeep, uNewLight, uNewMotif);
  } else {
    // Dye soaks outwards unevenly, faster along the folds, with a dark wet edge
    vec2 g1 = p * 4.2;
    vec2 g2 = TURN * g1 * 2.3 + 3.1;
    vec2 g3 = TURN * g2 * 2.6 + 8.4;
    float grain = noise(g1) * 0.60 + noise(g2) * 0.27 + noise(g3) * 0.13;
    float lead = uSpread * 1.42 - distance(p, uOrigin) / uReach - grain * 0.36 + h * 0.35;
    float dyed = smoothstep(0.0, 0.022, lead);
    vec3 before = weaveColor(uOldWeave, uv, pixel, shade, shine, calm, uOldBase, uOldDeep, uOldLight, uOldMotif);
    vec3 after = weaveColor(uNewWeave, uv, pixel, shade, shine, calm, uNewBase, uNewDeep, uNewLight, uNewMotif);
    float wet = smoothstep(0.0, 0.03, lead) * smoothstep(0.24, 0.02, lead);
    color = mix(before, mix(after, after * uNewBase * 0.95, wet * 0.75), dyed);
  }
  gl_FragColor = vec4(color, 1.0);
}
`;
