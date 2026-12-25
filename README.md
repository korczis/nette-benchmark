# nette-benchmark

What does rendering a page on every request cost, does an ordinary cache remove that cost,
and how much would another runtime change? This repository answers that for a subset of [korczis.github.io](https://korczis.github.io)
reimplemented in the [Nette](https://nette.org) framework, with the same pages also rendered in Rust
and Elixir. It exists to replace an argument
about PHP with a measurement that could have proved its author wrong.

**[Paper](https://korczis.github.io/nette-benchmark/paper)** ·
**[Results](https://korczis.github.io/nette-benchmark/results)** ·
**[Site](https://korczis.github.io/nette-benchmark/)** (a static snapshot of the Nette app) ·
**[Česky](https://korczis.github.io/nette-benchmark/cs)**

## Results

<!-- results:begin -->
Static served **61.4 times** as many requests per second as Nette rendering every request (57.5 to 131 times, depending on the machine).
Behind nginx's response cache, Nette reached **95.1 %** of static throughput.

| Arm | Requests/s at 64 connections | CPU ms per request | p99 ms at half of Nette's capacity |
| --- | ---: | ---: | ---: |
| **Static**: nginx sends a prebuilt file | 78,200 (61,300–123,000) | 0.0256 (0.0163–0.035) | 0.195 (0.105–0.36) |
| **Nette, cached**: Nette behind nginx fastcgi_cache, always a hit | 77,000 (57,100–116,000) | 0.026 (0.0172–0.0387) | 0.173 (0.109–0.321) |
| **PHP floor**: PHP-FPM sends the prebuilt file, no framework | 8,160 (6,310–9,240) | 0.242 (0.217–0.338) | 0.48 (0.437–0.598) |
| **Nette**: Nette renders every request | 1,160 (936–1,280) | 1.75 (1.57–2.23) | 2.89 (2.66–3.14) |
| **Rust**: axum and askama render every request, with the catalogue in memory | 16,300 (12,700–17,100) | 0.123 (0.116–0.171) | 0.391 (0.265–0.567) |
| **Elixir**: Bandit and EEx render every request, with the catalogue in memory | 8,270 (6,250–8,590) | 0.243 (0.233–0.353) | 1.01 (0.919–1.24) |
| **Rust, reading**: the Rust arm, which reads the catalogue file for every request as PHP does | 11,000 (8,170–12,000) | 0.182 (0.168–0.262) | 0.471 (0.342–0.573) |
| **Elixir, reading**: the Elixir arm, which reads the catalogue file for every request as PHP does | 4,810 (3,700–5,350) | 0.417 (0.375–0.587) | 1.24 (1.16–1.47) |

Medians with 95 % bootstrap intervals over 10 GitHub-hosted runners, 5 capacity and 3 latency rounds each, measured at commit `d6b7f9e`.

Compared with Nette, Rust served **13.5 times** and Elixir **6.78 times** as many requests per second; reading the catalogue for every request, as PHP does, 9.33 and 4.19 times.

![Requests per second and CPU time per request for each arm, on logarithmic axes](docs/results.svg)
<!-- results:end -->

Until December 2026 this page claimed that static files were 3 to 5 times faster. That number
was wrong: the load generator was the bottleneck. The paper explains
[what went wrong](https://korczis.github.io/nette-benchmark/paper#correction) and
[what these numbers do not show](https://korczis.github.io/nette-benchmark/paper#limits).

## Academy

Short lessons on the method, with demos that run on the measured numbers, in English and Czech.

<!-- lessons:begin -->
| Lesson | What you do in it |
| --- | --- |
| [How Nette renders a page](https://korczis.github.io/nette-benchmark/academy/nette-page) ([česky](https://korczis.github.io/nette-benchmark/cs/academy/nette-page)) | Follow one request from the address to the HTML, in the code that serves this very site. |
| [When the load generator is the limit](https://korczis.github.io/nette-benchmark/academy/busy-generator) ([česky](https://korczis.github.io/nette-benchmark/cs/academy/busy-generator)) | Turn down a load generator and watch a real difference between two servers disappear. |
| [Why a closed loop hides waiting](https://korczis.github.io/nette-benchmark/academy/open-and-closed-loop) ([česky](https://korczis.github.io/nette-benchmark/cs/academy/open-and-closed-loop)) | Stop a server for a moment and compare what two kinds of load generator report about it. |
| [What an interval from a few machines means](https://korczis.github.io/nette-benchmark/academy/few-machines) ([česky](https://korczis.github.io/nette-benchmark/cs/academy/few-machines)) | Repeat the same survey forty times and count how often its interval misses the truth. |
| [How many hits a cache needs](https://korczis.github.io/nette-benchmark/academy/cache-hits) ([česky](https://korczis.github.io/nette-benchmark/cs/academy/cache-hits)) | See why a cache that answers nine requests in ten is still far from a static file. |
| [What a server may remember](https://korczis.github.io/nette-benchmark/academy/memory-between-requests) ([česky](https://korczis.github.io/nette-benchmark/cs/academy/memory-between-requests)) | Let a Rust and an Elixir server read their data less and less often and see what that is worth. |
| [Repeat the experiment yourself](https://korczis.github.io/nette-benchmark/academy/reproduce) ([česky](https://korczis.github.io/nette-benchmark/cs/academy/reproduce)) | Check the setup, measure one machine, and derive every published number from raw data. |
<!-- lessons:end -->

## Reproduce it

You need Docker, Node 22 and at least four CPUs.

<!-- measure:begin -->
```bash
node bench/benchmark.mjs --quick --out /tmp/quick.json  # a few minutes, most of them the build; checks the setup, its numbers mean nothing
node bench/benchmark.mjs                                # about 25 minutes; measures one machine
gh workflow run benchmark.yml                           # measures all machines on GitHub; download the artifact
npm ci --prefix app/assets && node bench/report.mjs     # derives every published number from the raw files
```
<!-- measure:end -->

These commands are the ones of the [tutorial](https://korczis.github.io/nette-benchmark/academy/reproduce);
CI runs those it can with every change.

A machine is rejected, and its file holds only the reason, if a page differs between arms, a request fails, an arm
cannot keep up, or the hypervisor takes CPU time away.

## Run the app

<!-- app:begin -->
```bash
docker build -f docker/Dockerfile -t nette-bench:local .  # builds the application
docker run --rm -p 127.0.0.1:8081:80 nette-bench:local    # serves it at http://127.0.0.1:8081 until you stop it
```
<!-- app:end -->

| Address | What it is |
| --- | --- |
| `/` | the study at a glance: why, what it asks, what it found and why to believe it |
| `/hub`, `/projects`, `/projects/<category>` | the measured pages, rendered from `data/projects.json` |
| `/academy`, `/academy/<lesson>` | lessons and demos, from `data/academy.json` |
| `/results`, `/paper` | the measurements and the write-up, rendered from `bench/results/results.json` |
| `/cs`, `/cs/results`, … | every page in Czech |
| `/api/rounds.csv` | every single measured run, [described here](docs/DATA.md) |
| `/api/catalogue.json`, `/api/results.json`, `/api/academy.json`, `/api/openapi.json` | the same data as JSON, open to any origin |
| `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/healthz` | derived from the routes and the catalogue |

Agents can read the same data through a [local MCP server](mcp/README.md).

## Test it

```bash
node --test tests/*.test.mjs                          # statistics, report, arms, demos, translations, MCP server
(cd bench/arms/rust && cargo test)                    # the Rust arm
(cd bench/arms/elixir && APP_DIR=../../../app DATA_DIR=../../../data mix test)  # the Elixir arm; build app/assets first
lean proofs/Method.lean                               # silent when the proofs hold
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
bench/    benchmark.mjs (protocol), stats.mjs, report.mjs, server/ (nginx and the image), driver/ (load generators),
          arms/ (the Rust and Elixir arms, and port.mjs, which writes their templates from the Latte ones)
data/     projects.json (extracted from the hub by bench/extract-data.mjs), academy.json, commands.json
deploy/   deploy.sh, for the live app on a private host
docker/   the application image
docs/     DECISIONS.md, DATA.md, SECURITY.md, screenshots
mcp/      the MCP server
proofs/   Method.lean: a slow generator cannot invent a difference, and what the intervals cover
scripts/  build-pages.mjs snapshots the app for GitHub Pages; docs.mjs keeps this page in step
tests/    unit, HTTP and browser tests
```

The interface uses Tailwind 4, Flowbite 4 and Alpine.js. The results page adds an ECharts chart and
a p5.js load simulator, and the academy its own charts, loaded only when they come into view. Everything is self-hosted.

## Licence

The code is under the [MIT licence](LICENSE). The paper and the measurements are under
[CC BY 4.0](LICENSE-DATA.md): use them for anything, and name the source.
