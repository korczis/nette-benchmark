// The load simulator on /results, drawn with p5.js. Requests arrive at the rate the reader sets
// and each arm serves them at its measured capacity; what it cannot serve queues up in front.
// Arrivals are evenly spaced, so this shows capacity, not latency.
(() => {
  const { data, text, colours, reads, ink, line, num, onTheme, loadOnView, setParam, reduced } = window.viz;
  const el = document.getElementById('simulator');
  const slider = document.getElementById('sim-rate');
  const output = document.getElementById('sim-rate-value');
  const scale = document.getElementById('sim-scale');
  const pause = document.getElementById('sim-pause');
  const states = [...document.querySelectorAll('[data-sim-arm]')];
  const DOTS_PER_SECOND = 8; // arriving in each lane, whatever the rate
  const TRAVEL = 2.5; // seconds from the left edge to the server, and from it to the right edge
  const QUEUE_ROOM = 60; // dots drawn in a queue; more are only counted

  const top = Math.max(...data.capacity.map((c) => c.concurrency));
  const capacity = data.arms.map(({ id }) => data.capacity.find((c) => c.arm === id && c.concurrency === top).rps.value);
  // The slider is logarithmic: the arms are two orders of magnitude apart.
  const rate = () => Number((10 ** Number(slider.value)).toPrecision(2));

  let lanes = [];
  let paused = reduced;
  let sketch = null;
  const reset = () => { lanes = capacity.map(() => ({ arriving: [], queue: 0, leaving: [], credit: 0, due: 1 })); };

  function step(seconds) {
    const perDot = rate() / DOTS_PER_SECOND;
    lanes.forEach((lane, i) => {
      lane.arriving = lane.arriving.map((t) => t + seconds);
      // Carrying the fraction over keeps the rate exact at any frame rate.
      for (lane.due += seconds * DOTS_PER_SECOND; lane.due >= 1; lane.due--) lane.arriving.push(0);
      while (lane.arriving[0] >= TRAVEL) { lane.arriving.shift(); lane.queue++; }
      // Unused capacity is lost, not saved up.
      lane.credit = Math.min(lane.credit + (capacity[i] / perDot) * seconds, Math.max(1, lane.queue));
      while (lane.credit >= 1 && lane.queue > 0) { lane.credit--; lane.queue--; lane.leaving.push(0); }
      lane.leaving = lane.leaving.map((t) => t + seconds).filter((t) => t < TRAVEL);
    });
  }

  function describe() {
    const r = rate();
    slider.setAttribute('aria-valuetext', text('rate', num(r)));
    output.textContent = text('rate', num(r));
    scale.textContent = num(r / DOTS_PER_SECOND);
    states.forEach((node, i) => {
      node.textContent = r <= capacity[i]
        ? text('keepsUp', num((r / capacity[i]) * 100))
        : text('fallsBehind', num(r - capacity[i]));
    });
  }

  function start() {
    reset();
    sketch = new window.p5((p) => {
      p.setup = () => {
        p.createCanvas(el.clientWidth, el.clientHeight);
        p.noStroke();
        for (let i = 0; i < 300; i++) step(1 / 60); // begin with the lanes filled
        if (paused) p.noLoop();
      };
      p.draw = () => {
        if (!paused) step(Math.min(p.deltaTime / 1000, 0.05));
        p.clear();
        const height = p.height / lanes.length;
        const server = p.width * 0.62;
        const size = Math.min(8, height / 8);
        const palette = colours();
        lanes.forEach((lane, i) => {
          const y = height * (i + 0.62);
          p.fill(line());
          p.rect(0, y + size, p.width, 1);
          p.fill(ink());
          p.textSize(height < 60 ? 12 : 14);
          p.text(data.arms[i].name, 4, height * i + (height < 60 ? 12 : 18));
          p.fill(palette[i]);
          // The queue: columns of dots that grow to the left of the server; arrivals join its end.
          const rows = Math.max(1, Math.floor((height * 0.4) / size));
          const waiting = Math.min(lane.queue, QUEUE_ROOM);
          const end = server - 16 - Math.ceil(waiting / rows) * size;
          for (const t of lane.arriving) {
            const x = (t / TRAVEL) * (server - 14);
            if (x < end) p.circle(x, y, size);
          }
          for (const t of lane.leaving) p.circle(server + 14 + (t / TRAVEL) * (p.width - server), y, size);
          for (let q = 0; q < waiting; q++) {
            p.circle(server - 16 - Math.floor(q / rows) * size, y - (q % rows) * size, size - 1);
          }
          if (reads(data.arms[i].id)) { p.noFill(); p.stroke(palette[i]); p.strokeWeight(2); }
          p.rect(server - 8, y - height * 0.32, 16, height * 0.42, 4);
          p.noStroke();
        });
      };
    }, el);
    new ResizeObserver(() => {
      sketch.resizeCanvas(el.clientWidth, el.clientHeight);
      sketch.redraw();
    }).observe(el);
    // No work while it is out of sight.
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !paused) sketch.loop(); else sketch.noLoop();
    }).observe(el);
  }

  function fromAddress() {
    const load = Number(new URLSearchParams(location.search).get('load'));
    if (load > 0) slider.value = String(Math.log10(load)); // the range input clamps it
    describe();
  }

  function label() {
    pause.textContent = text(paused ? 'play' : 'pause');
  }
  slider.addEventListener('input', () => {
    describe();
    if (!sketch) return;
    reset();
    for (let i = 0; i < 300; i++) step(1 / 60);
    sketch.redraw();
  });
  slider.addEventListener('change', () => setParam('load', String(rate()), { push: false }));
  pause.addEventListener('click', () => {
    paused = !paused;
    label();
    if (sketch) { if (paused) sketch.noLoop(); else sketch.loop(); }
  });
  window.addEventListener('popstate', fromAddress);
  onTheme(() => sketch?.redraw());
  label();
  fromAddress();
  loadOnView(el, start);
})();
