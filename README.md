# nette-benchmark

A representative subset of [korczis.github.io](https://korczis.github.io) reimplemented
on the [Nette](https://nette.org) framework (PHP), deployed on real hardware, and measured
head-to-head against the same pages served as a modern static build.

The point is **not** to prove that Nette (or PHP) is good or bad. The point is to subject an
opinion to an experiment that can refute it — to replace a pub argument with a repository.

## What is built

Three representative pages, rendering the hub's own project catalogue:

| Page | Route | Kind |
| --- | --- | --- |
| Landing | `/` | hero + featured cards + category counts |
| Projects index | `/projects` | data-driven list grouped by category |
| Category detail | `/projects/<category>` | one entity (category) page, 11 of them |

The content is the hub's real catalogue: `bench/extract-data.py` reads
`korczis.github.io/data/projects.toml` into `data/projects.json`, which **both** sides render.
Holding the content equal is what makes the comparison about the framework, not the data.

## What is compared, and how

Both sides run on **one host**, behind the **same web server (nginx)**, serving the **same HTML**:

- **Nette (dynamic):** nginx → php-fpm (PHP 8.3, opcache + JIT) → Nette presenters + Latte.
- **Static (baseline):** the identical pages, snapshotted to HTML, served by plain nginx.

The gap between them isolates the cost of rendering each request dynamically versus handing
back a prebuilt file. `bench/run.mjs` is a dependency-free load driver (keep-alive, fixed
concurrency and duration, latency percentiles) run inside a `node:alpine` container so it
behaves identically on any host. `bench/benchmark.sh` sweeps a set of concurrency levels
(`LEVELS`, default `1 10 50 100`) against both sides, and `bench/report.mjs` writes
[`docs/RESULTS.md`](docs/RESULTS.md) with a throughput-versus-concurrency table and a derived
SVG chart (`docs/results-chart.svg`) — every figure derived, none typed.

## Run it

```bash
# 1. (Re)extract the shared dataset from the hub
python3 bench/extract-data.py ../korczis.github.io data/projects.json

# 2. Build + smoke-test locally (needs Docker)
docker build -f docker/Dockerfile -t nette-bench:local .
docker run -d --name nb -p 8081:80 nette-bench:local
tests/smoke.sh http://127.0.0.1:8081

# 3. Unit test the model (needs app/vendor; `composer install` via the composer image)
docker run --rm -v "$PWD":/w -w /w php:8.3-cli php tests/CatalogueTest.php

# 3b. Security probe (internals not served, no runtime fingerprint, debug off, 404s)
bench/security-check.sh http://127.0.0.1:8081   # -> docs/SECURITY.md

# 4. Full head-to-head benchmark across a concurrency sweep (best on the deploy host)
LEVELS="1 10 50 100" DURATION=15 bench/benchmark.sh
```

## Deploy

`HOST=<ssh-host> deploy/deploy.sh` ships the repository to a Linux host over SSH, builds the
image there (amd64, the real target), runs it under a restart policy, health-checks it, and
runs the benchmark on that hardware so the numbers in `docs/RESULTS.md` are measured where it
runs.

## Layout

```
app/        Nette application (src, config, www, composer manifest)
data/       projects.json — the shared catalogue both sides render
docker/     Dockerfile (nette), Dockerfile.static (baseline), nginx configs
bench/      extract-data.py, run.mjs (load driver), benchmark.sh, report.mjs
tests/      CatalogueTest.php (model), smoke.sh (HTTP end-to-end)
deploy/     deploy.sh
docs/       RESULTS.md, SECURITY.md, results-chart.svg (all derived)
```

## Honesty notes

- A per-request framework will always serve fewer requests than nginx returning a file. That
  is arithmetic. What the benchmark bounds is the *price* of dynamic rendering and whether it
  buys anything this content needs.
- The UI is an adaptation, not the hub's licensed Flowbite Pro shell; the stylesheet is
  hand-written and self-contained so first-load bytes and latency reflect the backend.
- This is a personal experiment on the author's own infrastructure. It deploys nothing to
  anyone else's server.
