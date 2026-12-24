# Decisions

Owner decisions made for this experiment, recorded verbatim with their reasons.

## 2026-12-24 — Scope and host

- **Not a deployment onto someone else's infrastructure.** The experiment is a Nette
  reimplementation of a subset of the owner's own hub, deployed on the owner's own
  infrastructure. Deploying onto David Grudl's / Nette's servers was declined — it needs
  their explicit permission, which was not given.
- **Scope: representative subset.** Landing + projects index + one category-detail page
  (11 category pages), rendering the hub's real catalogue. Fair, fast, measurable.
- **Host: proton, not lundra.** lundra was the first choice, but at the time of deployment
  it sat below the owner's 35&nbsp;GiB disk floor (~34.5&nbsp;GiB free) while running CI
  runners; the owner's own rules forbid building there in that state. The owner chose
  **proton** (116&nbsp;GiB free, Docker, amd64 — the real target). Live at `proton:8088`.

## Verification (2026-12-24)

- Deployed and served on proton; `/healthz` answers from proton itself.
- Model unit test (`tests/CatalogueTest.php`) and HTTP end-to-end smoke test
  (`tests/smoke.sh`) pass.
- Real-browser check with Playwright/Chromium at 390&nbsp;px and 1280&nbsp;px: all pages
  HTTP 200, expected content present, clean console. Screenshots in `bench/shots/`.
- Benchmark measured on proton (amd64); figures in [`RESULTS.md`](RESULTS.md).
- Opened in the owner's browser (`open http://proton:8088/`).
