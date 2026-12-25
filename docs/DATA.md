# The data

`bench/results/raw/runner-<n>.json` is what one machine wrote: its processor, software versions, the
plan and every run in the order it was measured. `node bench/report.mjs` derives everything else, and
CI refuses a derived file that no longer matches.

| File | What it is |
| --- | --- |
| `bench/results/raw/*.json` | the raw measurements |
| `bench/results/rounds.csv` | the same runs as one table, also at `/api/rounds.csv` |
| `bench/results/results.json` | medians, intervals and verdicts, also at `/api/results.json` |

A machine that failed a validity check leaves a file with only the reason in `invalid`. It is counted in
`rejected` of `results.json` and has no rows in the table.

## Columns of `rounds.csv`

| Column | Meaning |
| --- | --- |
| `machine` | number of the machine, as in the file name; also the seed of its order of runs |
| `kind` | `capacity` (wrk, closed loop) or `latency` (oha, fixed rate) |
| `round` | round on that machine, from 0; the order of the arms is new in each |
| `arm` | `static`, `static-aa` (the same again, a control), `cached`, `floor`, `nette`, `rust`, `elixir`, or one of the last two with `-reload`: the catalogue is read for every request |
| `connections` | open connections; capacity runs only |
| `load` | offered rate as a share of Nette's capacity; latency runs only |
| `offered_rps` | offered requests per second; latency runs only |
| `requests` | requests answered |
| `rps` | requests answered per second: the capacity in capacity runs, close to the offered rate in latency runs |
| `p50_ms`, `p99_ms` | latency percentiles; use those of latency runs, a closed loop hides queueing |
| `cpu_ms_per_request` | CPU time of the server container per request |
| `server_cpu_percent`, `driver_cpu_percent` | how busy the CPUs of the server and of the load generator were |

An empty cell means that the column does not apply to that kind of run.
