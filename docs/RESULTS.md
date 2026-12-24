# Benchmark results

> Generated 2026-12-24T11:15:56.550Z on `Linux 7.3.8-proton x86_64`, PHP 8.3.38.
> Regenerate with `bench/benchmark.sh`; this file is derived and must not be edited by hand.

**What is compared.** The same three pages (home, projects index, one category),
rendering the same catalogue, served two ways on one host: **Nette** renders each
request through its presenters and Latte templates; **static** serves the identical
HTML snapshot through plain nginx. The gap between them is the cost of rendering
dynamically rather than shipping a prebuilt file.

## Runtime (concurrency 50, 15.074s each)

| Metric | Nette (dynamic) | Static (nginx) |
| --- | ---: | ---: |
| Requests served | 20139 | 112456 |
| Throughput (req/s) | **1336** | **7482** |
| Latency p50 (ms) | 36.05 | 5.71 |
| Latency p90 (ms) | 44.16 | 9.66 |
| Latency p99 (ms) | 52.4 | 29.95 |
| Mean latency (ms) | 37.3 | 6.65 |
| Failed requests | 0 | 0 |

- Static serves **5.6×** the throughput of Nette on this hardware.
- Dynamic rendering adds **30.34&nbsp;ms** at p50 over serving a prebuilt file.

## Footprint

| Metric | Value |
| --- | ---: |
| Nette resident memory (all container processes) | 87.2&nbsp;MB |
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

This is not "Nette is slow". A per-request framework will always serve fewer
requests than a web server handing back a file — that is arithmetic, not a verdict.
What the numbers bound is the *price* of dynamic rendering for this content, and
whether that price buys anything the static build does not. For a catalogue that
changes a few times a week, the static build wins on every axis here. The honest
conclusion is about fit, not worth: measure, then choose per workload.
