// The models behind the demos of the academy: plain functions without a browser, so that
// tests/academy.test.mjs can check them against answers known in advance.
globalThis.academyModels = (() => {
  /** What a generator with a limit of its own sees of a server. */
  const seen = (server, generator) => Math.min(server, generator);

  const percentile = (values, share) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)];
  };

  /**
   * One server that answers in `service` ms, but stops for `stall` ms in the middle, measured for
   * `duration` ms in two ways. The closed loop sends a request when the last one is answered; the
   * fixed rate sends one every `gap` ms and counts the time from when it was due.
   */
  function loops(stall, { service = 5, gap = 10, duration = 10000 } = {}) {
    const from = duration / 2;
    const finish = (start) => {
      const begin = start >= from && start < from + stall ? from + stall : start;
      return begin + service;
    };
    const closed = [];
    for (let now = 0; now < duration;) {
      const done = finish(now);
      closed.push([now, done - now]);
      now = done;
    }
    const open = [];
    for (let due = 0, free = 0; due < duration; due += gap) {
      free = finish(Math.max(due, free));
      open.push([due, free - due]);
    }
    const p99 = (points) => percentile(points.map(([, latency]) => latency), 0.99);
    return { closed, open, closedP99: p99(closed), openP99: p99(open) };
  }

  /** The share of samples of n whose range contains the median of what they were drawn from. */
  const coverage = (n) => 1 - 2 / 2 ** n;

  /** Repeats a survey of n machines; their true median is 1. Seeded, so a link shows the same. */
  function survey(n, repeats = 40) {
    let state = 20261225 + n;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return (state + 0.5) / 2 ** 32;
    };
    return Array.from({ length: repeats }, () => {
      const factors = Array.from({ length: n }, () => Math.exp(0.35 * Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())));
      const low = Math.min(...factors);
      const high = Math.max(...factors);
      return { low, high, hit: low <= 1 && high >= 1 };
    });
  }

  /** Capacity when a share of the requests is a hit: the times add up, not the rates. */
  const mixed = (hits, cached, rendered) => 1 / (hits / cached + (1 - hits) / rendered);

  return { seen, percentile, loops, coverage, survey, mixed };
})();
