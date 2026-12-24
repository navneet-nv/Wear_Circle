/** Each cloth is a real textile with its own dye, weave and text colour. */
export const CLOTHS = {
  /** Turmeric cotton with bandhani (tie-dye) dots */
  haldi: {
    weave: 0,
    base: '#f0a30a',
    deep: '#a95400',
    light: '#ffc648',
    motif: '#fff4d6',
    ink: '#1d1006',
  },
  /** Henna green with leheriya (wave-dyed) stripes */
  mehndi: {
    weave: 1,
    base: '#14693f',
    deep: '#052a19',
    light: '#4fae73',
    motif: '#c9dc57',
    ink: '#ffffff',
  },
  /** Wine silk with gold zari motifs */
  reception: {
    weave: 2,
    base: '#85102f',
    deep: '#2b0213',
    light: '#d8486c',
    motif: '#eab84f',
    ink: '#fff5ea',
  },
  /** Indigo denim twill with orange topstitching */
  college: {
    weave: 3,
    base: '#2d4c84',
    deep: '#0c1936',
    light: '#86a7dc',
    motif: '#f08a3c',
    ink: '#ffffff',
  },
  /** Pale blue striped shirting */
  interview: {
    weave: 4,
    base: '#c9ddf2',
    deep: '#7d9fc6',
    light: '#eef6ff',
    motif: '#3f6fa8',
    ink: '#0d1a2b',
  },
} as const;

export type ClothName = keyof typeof CLOTHS;
export type Cloth = (typeof CLOTHS)[ClothName];
