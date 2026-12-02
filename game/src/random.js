// A small seeded random number generator (mulberry32): the same seed gives the
// same board, which is what makes the screenshot scenes repeatable, and lets a
// player replay a seed. Extra helpers deal letters and shuffle tiles.

export function createRandom(seed) {
  let a = seed | 0;
  function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** An integer from 0 (inclusive) to max (exclusive). */
  random.int = (max) => Math.floor(random() * max);
  /** One entry of an array, uniformly. */
  random.pick = (items) => items[random.int(items.length)];
  /** One key of a weights object, in proportion to its weight. */
  random.weighted = (weights) => {
    const keys = Object.keys(weights);
    let total = 0;
    for (const key of keys) total += weights[key];
    let roll = random() * total;
    for (const key of keys) {
      roll -= weights[key];
      if (roll <= 0) return key;
    }
    return keys[keys.length - 1];
  };
  /** A shuffled copy of an array (Fisher-Yates). */
  random.shuffle = (items) => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = random.int(i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };
  return random;
}
