# Decisions

Decisions made for this experiment, recorded with their reasons.

## Scope and host

- **Not a deployment onto someone else's infrastructure.** The experiment is a Nette
  reimplementation of a subset of the author's own hub, deployed on the author's own
  infrastructure. Deploying onto a third party's servers was declined — that needs their
  explicit permission.
- **Scope: representative subset.** Landing + projects index + one category-detail page
  (11 category pages), rendering the hub's real catalogue. Fair, fast, measurable.
- **Host: a private Linux node (amd64) with free disk and Docker.** A first-choice node
  was skipped because it was below its disk-free floor while running CI at the time; the
  benchmark host is chosen for free capacity, never by starving a host that is busy.

## Verification

- Deployed and served on the host; `/healthz` answers from the host itself.
- Model unit test (`tests/CatalogueTest.php`) and HTTP end-to-end smoke test
  (`tests/smoke.sh`) pass.
- Real-browser check with Playwright/Chromium at 390&nbsp;px and 1280&nbsp;px: all pages
  HTTP 200, expected content present, clean console. Screenshots in `bench/shots/`.
- Benchmark measured on the host (amd64, 8 vCPU); figures in [`RESULTS.md`](RESULTS.md).
