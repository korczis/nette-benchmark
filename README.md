# nette-benchmark

A representative subset of [korczis.github.io](https://korczis.github.io) reimplemented
on the [Nette](https://nette.org) framework (PHP), deployed on real hardware, and measured
head-to-head against the same pages served as a modern static build.

The point is **not** to prove that Nette (or PHP) is good or bad. The point is to subject an
opinion to an experiment that can refute it — to replace a pub argument with a repository.

**Live:** the rendered pages are published to GitHub Pages at
**<https://korczis.github.io/nette-benchmark/>** (a static snapshot of the Nette output, built
and deployed by CI). The dynamic Nette app itself runs on the author's own hardware.

## What is built

Three representative pages render the hub's own project catalogue and are what the benchmark
measures. The results page, the API and the SEO files sit beside them:

| Page | Route | Kind |
| --- | --- | --- |
| Landing | `/` | hero + featured cards + category counts |
| Projects index | `/projects` | data-driven list grouped by category |
| Category detail | `/projects/<category>` | one entity (category) page, 11 of them |
| Results | `/results` | measured numbers as tables and an interactive ECharts chart |
| JSON API | `/api/catalogue.json`, `/api/results.json`, `/api/openapi.json` | read-only, CORS-open |
| SEO surfaces | `/sitemap.xml`, `/robots.txt`, `/llms.txt` | derived from the catalogue |
| Error page | 404 | styled, `noindex` |

The content is the hub's real catalogue: `bench/extract-data.py` reads
`korczis.github.io/data/projects.toml` into `data/projects.json`, which **both** sides render.
Holding the content equal is what makes the comparison about the framework, not the data.

The UI is built on the owner's **Flowbite Pro** design system (Tailwind 4 + the open-source
Flowbite 4 plugin and its semantic theme), with **Alpine.js** for the mobile nav and theme
toggle, both self-hosted (no CDN). Every page carries a canonical URL, OpenGraph/Twitter tags,
JSON-LD (`WebSite` + `BreadcrumbList`), is mobile-first with 44&nbsp;px targets, and has a
light/dark theme. CSS and the vendor JS are compiled in the Docker build (`app/assets/`), so no
Flowbite Pro source files are shipped — only compiled utility CSS.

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

## API and MCP

The site serves its data as JSON: the [catalogue](https://korczis.github.io/nette-benchmark/api/catalogue.json),
the [results](https://korczis.github.io/nette-benchmark/api/results.json) and an
[OpenAPI description](https://korczis.github.io/nette-benchmark/api/openapi.json). The same data
is available to agents through a dependency-free stdio MCP server; see [`mcp/`](mcp/README.md).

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

# 3a. MCP server test
node --test tests/mcp.test.mjs

# 3b. Security probe (internals not served, no runtime fingerprint, debug off, 404s)
bench/security-check.sh http://127.0.0.1:8081   # -> docs/SECURITY.md

# 4. Full head-to-head benchmark across a concurrency sweep (best on a dedicated host)
LEVELS="1 10 50 100" DURATION=15 bench/benchmark.sh
```

For numbers measured where the load driver is never co-located with a busy workstation, run
the same sweep on a clean GitHub-hosted runner (`Linux x86_64, 4 vCPU`) and download the
derived results to commit:

```sh
gh workflow run benchmark.yml --ref main   # or the Actions tab; inputs: levels, duration, warmup
```

## Deploy

`HOST=<ssh-host> deploy/deploy.sh` ships the repository to a Linux host over SSH, builds the
image there (amd64, the real target), runs it under a restart policy, and health-checks it. By
default it also benchmarks on that host and overwrites the committed results; set `RUN_BENCH=0`
to deploy only. The published results come from the Benchmark workflow, not from this host.

## Continuous integration and deployment

- **CI** (`.github/workflows/ci.yml`, once per change): builds the image, runs the smoke test
  (every route, headers, SEO files, API), a Playwright test of the pages and the results chart at
  phone and desktop width, the MCP server test, the model unit test, a check that the lockfile resolves
  only from the public npm registry, a generic network-identifier leak scan, and a check that
  the static baseline serves every measured page as a full `200` (benchmark fairness).
- **Pages** (`.github/workflows/pages.yml`): snapshots the running Nette app to a static site,
  rewrites links for the repository subpath, and deploys it to GitHub Pages.
- **Benchmark** (`.github/workflows/benchmark.yml`, manual dispatch): runs the full sweep on a
  dedicated `ubuntu-latest` runner (`Linux x86_64, 4 vCPU`, isolated per run) and uploads the
  derived `results.json`, `RESULTS.md`, chart and raw JSONL as an artifact to download and commit.

## Layout

```
app/        Nette application (src, config, www, composer manifest)
app/assets/ Flowbite (Tailwind 4) CSS build + self-hosted vendor JS
data/       projects.json — the shared catalogue both sides render
docker/     Dockerfile (nette), Dockerfile.static (baseline), nginx configs
bench/      extract-data.py, run.mjs (load driver), benchmark.sh, report.mjs, *-check
scripts/    build-pages.mjs — snapshot the app into the static Pages site
mcp/        server.mjs — stdio MCP server over the same data
tests/      CatalogueTest.php (model), smoke.sh (HTTP end-to-end), mcp.test.mjs
deploy/     deploy.sh
docs/       RESULTS.md, SECURITY.md, results-chart.svg (all derived)
.github/    CI, Pages and Benchmark workflows
```

## Honesty notes

- A per-request framework will always serve fewer requests than nginx returning a file. That
  is arithmetic. What the benchmark bounds is the *price* of dynamic rendering and whether it
  buys anything this content needs.
- Both sides serve the **identical** HTML and the same first-load bytes; the static baseline is
  configured to return the full page for every route (no trailing-slash redirect), so the
  comparison measures rendering, not a redirect.
- This is a personal experiment on the author's own infrastructure. It deploys nothing to
  anyone else's server.
