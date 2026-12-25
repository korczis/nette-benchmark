# nette-benchmark

What does rendering a page on every request cost, and does an ordinary cache remove that cost?
This repository answers that for a subset of [korczis.github.io](https://korczis.github.io)
reimplemented in the [Nette](https://nette.org) framework. It exists to replace an argument
about PHP with a measurement that could have proved its author wrong.

**[Paper](https://korczis.github.io/nette-benchmark/paper)** ·
**[Results](https://korczis.github.io/nette-benchmark/results)** ·
**[Site](https://korczis.github.io/nette-benchmark/)** (a static snapshot of the Nette app) ·
**[Česky](https://korczis.github.io/nette-benchmark/cs)**

## Results

<!-- results:begin -->
Static served **53.7 times** as many requests per second as Nette rendering every request (45 to 103 times, depending on the machine).
Behind nginx's response cache, Nette reached **90.4 %** of static throughput.

| Arm | Requests/s at 64 connections | CPU ms per request | p99 ms at half of Nette's capacity |
| --- | ---: | ---: | ---: |
| **Static**: nginx sends a prebuilt file | 61,200 (43,300–140,000) | 0.0328 (0.0143–0.0462) | 0.171 (0.119–0.377) |
| **Nette, cached**: Nette behind nginx fastcgi_cache, always a hit | 55,200 (38,400–130,000) | 0.0362 (0.0153–0.0523) | 0.178 (0.123–0.396) |
| **PHP floor**: PHP-FPM sends the prebuilt file, no framework | 6,040 (4,550–10,000) | 0.329 (0.199–0.436) | 0.568 (0.415–0.698) |
| **Nette**: Nette renders every request | 1,140 (969–1,350) | 1.78 (1.49–2.09) | 2.86 (2.47–3.03) |

Medians with 95 % bootstrap intervals over 5 GitHub-hosted runners, 5 capacity and 3 latency rounds each, measured at commit `c64f038`.

![Requests per second and CPU time per request for the four arms, on logarithmic axes](docs/results.svg)
<!-- results:end -->

Until December 2026 this page claimed that static files were 3 to 5 times faster. That number
was wrong: the load generator was the bottleneck. The paper explains
[what went wrong](https://korczis.github.io/nette-benchmark/paper#correction) and
[what these numbers do not show](https://korczis.github.io/nette-benchmark/paper#limits).

## Reproduce it

You need Docker, Node 22 and at least four CPUs.

```bash
node bench/benchmark.mjs --quick --out /tmp/quick.json  # under a minute, checks the setup only
node bench/benchmark.mjs                                # about 12 minutes, one machine
gh workflow run benchmark.yml                           # five machines; download the artifact
npm ci --prefix app/assets && node bench/report.mjs     # derive every published number
```

A run stops without writing anything if a page differs between arms, a request fails, an arm
cannot keep up, or the hypervisor takes CPU time away.

## Run the app

```bash
docker build -f docker/Dockerfile -t nette-bench:local .
docker run --rm -p 127.0.0.1:8081:80 nette-bench:local
```

| Address | What it is |
| --- | --- |
| `/`, `/projects`, `/projects/<category>` | the measured pages, rendered from `data/projects.json` |
| `/results`, `/paper` | the measurements and the write-up, rendered from `bench/results/results.json` |
| `/cs`, `/cs/results`, … | every page in Czech |
| `/api/rounds.csv` | every single measured run, [described here](docs/DATA.md) |
| `/api/catalogue.json`, `/api/results.json`, `/api/openapi.json` | the same data as JSON, open to any origin |
| `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/healthz` | derived from the routes and the catalogue |

Agents can read the same data through a [local MCP server](mcp/README.md).

## Test it

```bash
node --test tests/*.test.mjs                          # statistics, report, translations, MCP server
tests/smoke.sh http://127.0.0.1:8081                  # every route and header
bench/security-check.sh http://127.0.0.1:8081         # writes docs/SECURITY.md
docker run --rm --network host -v "$PWD:/repo" -w /repo/tests/browser \
  mcr.microsoft.com/playwright:v1.66.1-noble sh -c "npm ci && node check.mjs http://127.0.0.1:8081"
```

CI runs all of these, plus PHPStan, dependency audits and a short run of the harness. The site is
deployed only when they pass, and is then tested again in a browser at its public address.

## Layout

```
app/      the Nette application; app/assets builds the CSS and vendor scripts
bench/    benchmark.mjs (protocol), stats.mjs, report.mjs, server/ (the arms), driver/ (load generators)
data/     projects.json, extracted from the hub by bench/extract-data.py
deploy/   deploy.sh, for the live app on a private host
docker/   the application image
docs/     DECISIONS.md, DATA.md, SECURITY.md, screenshots
mcp/      the MCP server
scripts/  build-pages.mjs, which snapshots the app for GitHub Pages
tests/    unit, HTTP and browser tests
```

The interface uses Tailwind 4, Flowbite 4 and Alpine.js. The results page adds an ECharts chart and
a p5.js load simulator, loaded only when they come into view. Everything is self-hosted.

## Licence

The code is under the [MIT licence](LICENSE). The paper and the measurements are under
[CC BY 4.0](LICENSE-DATA.md): use them for anything, and name the source.
