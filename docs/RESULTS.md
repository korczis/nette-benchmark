# Benchmark results

> Generated 2026-12-24T13:50:39.055Z on `Linux 7.3.8-proton x86_64`, PHP 8.3.38.
> Regenerate with `bench/benchmark.sh`; this file is derived and must not be edited by hand.

**What is compared.** The same three pages (home, projects index, one category),
rendering the same catalogue, served two ways on one host: **Nette** renders each
request through its presenters and Latte templates; **static** serves the identical
HTML snapshot through plain nginx. The gap between them is the cost of rendering
dynamically rather than shipping a prebuilt file.

![Throughput versus concurrency](results-chart.svg)

## Throughput and latency across concurrency (1–100, 15.003s each)

| Concurrency | Nette req/s | Static req/s | Static ÷ Nette | Nette p50 (ms) | Static p50 (ms) | Nette p99 (ms) | Static p99 (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 288.5 | 1963.8 | 6.81× | 3.08 | 0.36 | 7.07 | 2.54 |
| 10 | 990.4 | 5880.9 | 5.94× | 9.32 | 1.39 | 18.35 | 5.44 |
| 50 | 973.2 | 5883.5 | 6.05× | 49.6 | 6.94 | 74.32 | 23.42 |
| 100 | 920.9 | 6127.6 | 6.65× | 103.37 | 14.02 | 195.21 | 42.91 |

- At the highest level measured (concurrency 100), static serves **6.65×**
  the throughput of Nette and dynamic rendering adds **89.35&nbsp;ms** at p50.
- No failed requests at any level on either side.

## Footprint

| Metric | Value |
| --- | ---: |
| Nette resident memory (all container processes) | 86.3&nbsp;MB |
| Nette image size | 33.9&nbsp;MB |
| Static image size | 27.5&nbsp;MB |

## Complexity (representative subset)

| Metric | Value |
| --- | ---: |
| Application code (PHP + Latte) | 416 lines |
| PHP only | 258 lines |
| Composer dependencies (no-dev, locked) | 13 |
| Home HTML | 10.5&nbsp;KB |
| CSS | 5.9&nbsp;KB |
| First-load bytes (HTML + CSS) | 16.4&nbsp;KB |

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
