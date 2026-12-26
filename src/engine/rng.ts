/** A seeded source of numbers in [0, 1). */
export type Rng = () => number;

/** sfc32, seeded from a string by an FNV-1a style hash. */
export function makeRng(seed: string): Rng {
  let h = 0x811c9dc5;
  const next = (salt: number) => {
    h = Math.imul(h ^ salt, 0x01000193);
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    return h >>> 0;
  };
  let a = next(1);
  let b = next(2);
  let c = next(3);
  let d = 1;
  const rng = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 15; i++) rng();
  return rng;
}

export const randomInt = (rng: Rng, below: number): number => Math.floor(rng() * below);

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('Cannot pick from an empty list');
  return items[randomInt(rng, items.length)] as T;
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
