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
  benchmark host is chosen for free capacity, never by starving a host that is busy. The
  measured host descriptor is recorded in [`RESULTS.md`](RESULTS.md), generically (OS, arch,
  core count); the kernel release is excluded so no machine-specific suffix is published.

## User interface

- **Flowbite Pro design system (Tailwind 4 + the open-source Flowbite 4 plugin).** The UI uses
  Flowbite's semantic theme tokens (`bg-neutral-primary`, `text-heading`, `bg-brand`, …), a
  marketing navbar and sitemap footer, a light/dark theme, and is mobile-first (44&nbsp;px
  targets). **Alpine.js** drives the mobile nav and theme toggle. Both are self-hosted (no CDN)
  and compiled in the Docker build from `app/assets/`. No Flowbite Pro source files are shipped —
  only compiled utility CSS, from the public npm registry.
- **SEO is derived, not hand-kept.** Every page has a canonical URL, OpenGraph/Twitter tags and
  JSON-LD (`WebSite` + `BreadcrumbList`); `sitemap.xml`, `robots.txt` and `llms.txt` are rendered
  by the app from the catalogue and the routes.
- **This changes the page weight, not the comparison.** The Flowbite CSS makes first-load bytes
  larger, but both sides serve the identical output, so the dynamic-vs-static measurement is
  unchanged in kind. The figures in `RESULTS.md` were regenerated for this UI.

## Benchmark fairness

- **The static baseline must return the full page for every route.** An earlier nginx config
  (`try_files $uri $uri/ …`) made the baseline answer `/projects` and `/projects/ai` with a
  301 trailing-slash redirect (~162 bytes), which the load driver counted as a success. That
  inflated the static side and understated its response size. Fixed to serve the directory's
  `index.html` directly (`try_files $uri $uri/index.html $uri.html`); a CI step now asserts the
  baseline returns a full `200` for every measured page. Results were regenerated after the fix.

## Verification

- Deployed and served on the host; `/healthz` answers from the host itself.
- Model unit test (`tests/CatalogueTest.php`) and HTTP end-to-end smoke test
  (`tests/smoke.sh`, every route + headers + SEO files) pass.
- Real-browser check with Playwright/Chromium at 390&nbsp;px and 1280&nbsp;px: all pages
  HTTP 200, expected content present, clean console. Screenshots in `bench/shots/`.
- Benchmark measured on the host; host and figures in [`RESULTS.md`](RESULTS.md).

## Continuous integration and deployment

- **CI runs once per change** (`pull_request` + `push` on `main`): build, smoke, unit test,
  a lockfile check (public registry only), a generic network-identifier leak scan, and the
  static-baseline fairness check.
- **GitHub Pages** publishes a static snapshot of the Nette output (links rewritten for the
  repository subpath). The dynamic app runs only on the author's own hardware.
- **Lockfile hygiene (NDA).** `app/assets/package-lock.json` must resolve every package from
  the public npm registry; `bench/lockfile-check.mjs` refuses any other host without printing
  it, so a private mirror cannot leak through the published lockfile.
