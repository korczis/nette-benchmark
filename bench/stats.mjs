// The statistics of the report. Pure functions; tests/bench.test.mjs covers them.

/** A seeded generator (mulberry32), so an order or an interval can be reproduced. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * The median of per-runner medians, with a 95 % percentile interval from a two-level
 * bootstrap: resample the runners, then the rounds within each. Rounds on one VM are not
 * independent, so pooling them would give an interval that is too narrow.
 */
export function estimate(groups, { seed = 1, resamples = 5000 } = {}) {
  const random = rng(seed);
  const draw = (xs) => xs.map(() => xs[Math.floor(random() * xs.length)]);
  const boot = Array.from({ length: resamples }, () => median(draw(groups).map((g) => median(draw(g)))));
  boot.sort((a, b) => a - b);
  return {
    value: median(groups.map(median)),
    low: boot[Math.floor(0.025 * resamples)],
    high: boot[Math.ceil(0.975 * resamples) - 1],
  };
}
