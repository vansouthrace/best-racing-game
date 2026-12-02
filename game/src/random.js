// A tiny seeded random generator (mulberry32), so a ?seed=N run is the same
// run every time: same grid, same rivals, same screenshots.

/** Make a generator from any integer seed. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one item from an array with the seeded generator. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
