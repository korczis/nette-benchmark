# Benchmark results

> Generated 2026-12-25T01:05:13.375Z on `Linux x86_64, 4 vCPU`, PHP 8.3.38.
> Regenerate with `bench/benchmark.sh`; this file is derived and must not be edited by hand.

**What is compared.** The same three pages (home, projects index, one category),
rendering the same catalogue, served two ways on one host: **Nette** renders each
request through its presenters and Latte templates; **static** serves the identical
HTML snapshot through plain nginx. The gap between them is the cost of rendering
dynamically rather than shipping a prebuilt file.

![Throughput versus concurrency](results-chart.svg)

## Throughput and latency across concurrency (1–100, 15.001s each)

| Concurrency | Nette req/s | Static req/s | Static ÷ Nette | Nette p50 (ms) | Static p50 (ms) | Nette p99 (ms) | Static p99 (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 572 | 3219.8 | 5.63× | 1.68 | 0.29 | 2.72 | 0.45 |
| 10 | 1505.5 | 4892.8 | 3.25× | 6.48 | 1.79 | 11.15 | 3.84 |
| 50 | 1507 | 4857.8 | 3.22× | 32.78 | 9.87 | 42.32 | 20.06 |
| 100 | 1513.7 | 4808 | 3.18× | 65.71 | 20.27 | 75.01 | 39.6 |

- At the highest level measured (concurrency 100), static serves **3.18×**
  the throughput of Nette and dynamic rendering adds **45.44&nbsp;ms** at p50.
- No failed requests at any level on either side.

## Footprint

| Metric | Value |
| --- | ---: |
| Nette resident memory (all container processes) | 86.8&nbsp;MB |
| Nette image size | 34.5&nbsp;MB |
| Static image size | 27.5&nbsp;MB |

## Complexity (representative subset)

| Metric | Value |
| --- | ---: |
| Application code (PHP + Latte) | 676 lines |
| PHP only | 402 lines |
| Composer dependencies (no-dev, locked) | 13 |
| Home HTML | 26.9&nbsp;KB |
| CSS | 36.1&nbsp;KB |
| First-load bytes (HTML + CSS) | 63.0&nbsp;KB |

## Security headers (served by Nette)

- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`

## How to read this

This is not "Nette is slow". A per-request framework will always serve fewer requests
than a web server handing back a file — that is arithmetic, not a verdict. What the
numbers bound is the *price* of dynamic rendering for this content, and whether that
price buys anything the static build does not. For a catalogue that changes a few times
a week, the static build wins on every axis here. The honest conclusion is about fit,
not worth: measure, then choose per workload.
