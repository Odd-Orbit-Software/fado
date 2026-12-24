/**
 * The cross-section of a tree, grown ring by ring from a seed.
 * The same seed always gives the same trunk. Each ring adds a positive width at each angle,
 * so two rings cannot cross.
 */

/** One ring: its radius at equal steps of angle, from 0 and clockwise on a screen. */
export type Ring = Float64Array;

export type Trunk = {
  /** Number of rings. One ring is one year. */
  rings: number;
  /** A different seed gives a different trunk. */
  seed: number;
  /** The mean radius of the last ring. */
  radius: number;
  /** The radius of the heart. Default: 4. */
  pith?: number;
  /** 0 gives circles. 1 gives the shape of a real trunk. Default: 1. */
  wobble?: number;
  /** How much wider the first rings are than the last rings. Default: 0.3. */
  taper?: number;
  /** Number of points on each ring. Default: 240. */
  points?: number;
};

const HARMONICS = 8;

/** A small random-number generator with a seed (mulberry32). */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(next: () => number) {
  return Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
}

/** Grows a trunk. The result has one entry for each ring, from the heart to the bark. */
export function growTrunk({
  rings,
  seed,
  radius,
  pith = 4,
  wobble = 1,
  taper = 0.3,
  points = 240,
}: Trunk): Ring[] {
  if (rings < 1) {
    return [];
  }
  const next = random(seed);
  // The width of each ring: wide in the first years, with good years and bad years.
  let widths: number[] = [];
  for (let i = 0; i < rings; i++) {
    const age = rings > 1 ? i / (rings - 1) : 0;
    let width = (1 + taper * (0.75 - 1.05 * age ** 0.6)) * Math.exp(0.2 * normal(next));
    if (next() < 0.06) {
      width *= 0.7;
    }
    // No ring is much narrower than the others, so two fine lines do not become one thick line.
    widths.push(Math.max(0.62, width));
  }
  const total = widths.reduce((sum, width) => sum + width, 0);
  widths = widths.map((width) => (width * (radius - pith)) / total);

  // The shape changes slowly from one ring to the next, as in real wood.
  const size: number[] = [];
  const hold: number[] = [];
  const cos: number[] = [];
  const sin: number[] = [];
  for (let k = 0; k < HARMONICS; k++) {
    // The two longest waves make a trunk lean to one side. They get less, so no trunk is an egg.
    // A young stem is almost round: it has less of each wave, and much less of the short waves.
    const young = (0.3 + 0.7 * Math.min(1, rings / 40)) * (k < 2 ? 1 : Math.min(1, rings / 15));
    const amount = ((k < 2 ? 0.6 : 1) * 0.06 * wobble * young) / (k + 1) ** 1.15;
    size.push(amount);
    hold.push(k < 2 ? 0.985 : 0.93);
    cos.push(amount * normal(next));
    sin.push(amount * normal(next));
  }
  const reach = new Float64Array(points).fill(pith);
  const trunk: Ring[] = [];
  for (const width of widths) {
    for (let k = 0; k < HARMONICS; k++) {
      const step = (size[k] ?? 0) * Math.sqrt(1 - (hold[k] ?? 0) ** 2);
      cos[k] = (hold[k] ?? 0) * (cos[k] ?? 0) + step * normal(next);
      sin[k] = (hold[k] ?? 0) * (sin[k] ?? 0) + step * normal(next);
    }
    const ring = new Float64Array(points);
    for (let j = 0; j < points; j++) {
      const angle = (j / points) * 2 * Math.PI;
      let lean = 0;
      for (let k = 0; k < HARMONICS; k++) {
        lean +=
          (cos[k] ?? 0) * Math.cos((k + 1) * angle) + (sin[k] ?? 0) * Math.sin((k + 1) * angle);
      }
      const far = (reach[j] ?? 0) + width * (1 + 0.55 * Math.tanh(lean * 2.2));
      reach[j] = far;
      ring[j] = far;
    }
    trunk.push(ring);
  }
  // The last ring gets the mean radius that the caller asked for.
  const bark = trunk[trunk.length - 1] ?? new Float64Array(points);
  const scale = radius / (bark.reduce((sum, r) => sum + r, 0) / points);
  for (const ring of trunk) {
    for (let j = 0; j < points; j++) {
      ring[j] = (ring[j] ?? 0) * scale;
    }
  }
  return trunk;
}

/** The radius of a ring at an angle in radians. */
export function radiusAt(ring: Ring, angle: number) {
  const n = ring.length;
  const at = ((((angle / (2 * Math.PI)) % 1) + 1) % 1) * n;
  const j = Math.floor(at);
  const part = at - j;
  return (ring[j % n] ?? 0) * (1 - part) + (ring[(j + 1) % n] ?? 0) * part;
}

/** The point on a ring at an angle. `add` moves the point out from the ring, or in if negative. */
export function ringPoint(ring: Ring, angle: number, cx = 0, cy = 0, add = 0): [number, number] {
  const r = radiusAt(ring, angle) + add;
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

/** The SVG path of a ring: one closed smooth curve around the centre. */
export function ringPath(ring: Ring, cx = 0, cy = 0) {
  const n = ring.length;
  const point = (j: number): [number, number] => {
    const angle = ((j % n) / n) * 2 * Math.PI;
    const r = ring[j % n] ?? 0;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };
  const text = (value: number) => value.toFixed(1);
  const [x0, y0] = point(0);
  const [x1, y1] = point(1);
  let path = `M${text((x0 + x1) / 2)} ${text((y0 + y1) / 2)}`;
  for (let j = 1; j <= n; j++) {
    const [ax, ay] = point(j);
    const [bx, by] = point(j + 1);
    path += `Q${text(ax)} ${text(ay)} ${text((ax + bx) / 2)} ${text((ay + by) / 2)}`;
  }
  return `${path}Z`;
}

/** A seed from an id, so that a person always gets the same trunk (FNV-1a). */
export function seedOf(id: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
