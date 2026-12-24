# Benchmark results

> Generated 2026-12-24T20:02:20.036Z on `Linux x86_64, 4 vCPU`, PHP 8.3.38.
> Regenerate with `bench/benchmark.sh`; this file is derived and must not be edited by hand.

**What is compared.** The same three pages (home, projects index, one category),
rendering the same catalogue, served two ways on one host: **Nette** renders each
request through its presenters and Latte templates; **static** serves the identical
HTML snapshot through plain nginx. The gap between them is the cost of rendering
dynamically rather than shipping a prebuilt file.

![Throughput versus concurrency](results-chart.svg)

## Throughput and latency across concurrency (1–100, 15.002s each)

| Concurrency | Nette req/s | Static req/s | Static ÷ Nette | Nette p50 (ms) | Static p50 (ms) | Nette p99 (ms) | Static p99 (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 331.4 | 1494.1 | 4.51× | 2.62 | 0.46 | 6.62 | 3.06 |
| 10 | 548.4 | 3779.7 | 6.89× | 17.78 | 2.05 | 34.74 | 11.94 |
| 50 | 906.3 | 4456.8 | 4.92× | 52.7 | 9.6 | 83.73 | 26.68 |
| 100 | 1177.8 | 4710.6 | 4× | 81.19 | 18.13 | 128.9 | 64.64 |

- At the highest level measured (concurrency 100), static serves **4×**
  the throughput of Nette and dynamic rendering adds **63.06&nbsp;ms** at p50.
- No failed requests at any level on either side.

## Footprint

| Metric | Value |
| --- | ---: |
| Nette resident memory (all container processes) | 62.1&nbsp;MB |
| Nette image size | 34&nbsp;MB |
| Static image size | 27.5&nbsp;MB |

## Complexity (representative subset)

| Metric | Value |
| --- | ---: |
| Application code (PHP + Latte) | 681 lines |
| PHP only | 403 lines |
| Composer dependencies (no-dev, locked) | 13 |
| Home HTML | 25.3&nbsp;KB |
| CSS | 35.8&nbsp;KB |
| First-load bytes (HTML + CSS) | 61.2&nbsp;KB |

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
