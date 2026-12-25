# Decisions

Decisions made for this experiment, recorded with their reasons.

## Scope and host

- **Not a deployment onto someone else's infrastructure.** The experiment is a Nette
  reimplementation of a subset of the author's own hub, deployed on the author's own
  infrastructure. Deploying onto a third party's servers was declined — that needs their
  explicit permission.
- **Scope: representative subset.** Landing + projects index + one category-detail page
  (11 category pages), rendering the hub's real catalogue. Fair, fast, measurable.
- **The app and the benchmark have different hosts.** The live app runs on a private Linux node
  that carries other work. The measurements run on GitHub-hosted virtual machines.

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
- **A strict content security policy, in a `<meta>` tag.** It has to hold on GitHub Pages too, which
  sends no custom headers. Scripts come only from the site itself, so the theme script is a file and
  Alpine is its CSP build. Inline style attributes stay allowed because ECharts writes them.

- **Asset addresses carry a version.** nginx allows a week of browser caching, and without a version a
  browser combined new pages with an old stylesheet after a deployment (seen on 2026-12-25).
- **p5.js stays on 1.x.** Version 2 fetches translations from a public CDN at run time, which the content
  security policy blocks.

- **A missing translation is an error, not a fallback.** Every page exists in English and Czech.
  `tests/i18n.test.mjs` refuses a text outside the dictionary, an unused entry, and two versions of the
  paper that differ in sections, sources or numbers.

## Benchmark

The method is described in the [paper](https://korczis.github.io/nette-benchmark/paper); these are
the choices behind it.

- **2026-12-25: the load generator was replaced and the first results withdrawn.** The Node driver
  stopped at about 7,900 requests/s on a server where wrk reached about 69,000, so the published
  3 to 5 times was the limit of the driver. Every number was measured again.
- **Two arms were added.** Comparing a framework only with a file proves that work takes time. The
  PHP floor shows how much belongs to the framework, and the cached arm shows what a site owner
  would do about it.
- **The method was reviewed before the run** by two language models and one other agent session.
  Adopted from them: fixed-rate latency with correction for coordinated omission, CPU time per
  request, the A/A control, keeping sibling threads on one side, several machines, a cached arm and
  a PHP floor. Rejected after checking the code: claims that the bootstrap mixes up its levels, that
  the arms get different request rates, and that the cache is cold at the start.
- **An invalid run measures nothing.** A warning next to a number is read as a number, so the file of a
  rejected machine holds only the reason, and the report counts it.
- **Rust and Elixir render the same page, each twice.** Another language alone would mix two things: the
  runtime, and that a long-running server keeps its data while PHP starts empty. So each has a second arm that
  reads the catalogue for every request, as PHP does.
- **Their templates are generated from the Latte ones** by `bench/arms/port.mjs`. An expression it does not
  know is an error. The harness compares every page of the catalogue in both languages, byte for byte, before
  it measures.
- **Hypotheses H5 to H8 were fixed on 2026-12-25, before any run of the harness with these arms.** A first try
  with `ab` on a busy workstation had shown the order of magnitude, so they are not blind.
- **Every arm is written as someone who knows its runtime would.** The first Elixir version escaped text with a
  pattern compiled anew for each value and asked one process for every file; that was our mistake and not a
  property of Elixir, and fixing it made the page several times faster. Rust uses mimalloc because the
  allocator of musl is slow, and the schedulers of the BEAM do not spin because they share the CPUs with nginx.
- **PHP-FPM gets a new connection for each request, on purpose.** Rust and Elixir are reached over kept
  connections, which looked unfair to PHP. A pilot on 2026-12-25 (two pinned CPUs of a busy machine, three
  rounds of 2 s) compared both ways: with `fastcgi_keep_conn on` Nette fell from about 750 to about 180
  requests/s, with a median near 44 ms, which looks like delayed acknowledgements; the PHP floor did not change
  consistently. So Nette keeps the faster way. What the connections cost is part of the PHP floor arm.
- **The other arms idle beside the measured one.** In the same pilot the whole container used about 4 ms of CPU
  per second with no load, 0.2 % of its two CPUs.
- **The driver's limit counts in the verdicts.** A reviewer noticed that a ratio could be called refuted although
  the driver had limited its numerator. Such a verdict is now undecided. The rule was added on 2026-12-25, before
  any result with the Rust and Elixir arms existed, and changes no earlier verdict.
- **Ten machines instead of five, decided after the first results.** A review asked for more machines when H2 was
  already known to be undecided. The second measurement supports H2; the paper says that it was the second attempt.
- **The front page is not measured.** It shows the results, so it would change with each measurement. The replica
  of the hub moved to `/hub` and is measured there.
- **Two steps of the argument are proved in Lean**: that a slow generator can only shrink a ratio, and how often
  the range of n machines covers the true median. The rest rests on measurement and says so.

## Academy and documentation

- **The lessons quote the running code.** The page reads a method's source by reflection, so a quote cannot
  go out of date.
- **A published command is a tested command.** `data/commands.json` feeds the README and the tutorial, and CI runs
  the commands marked for it exactly as written.

## Continuous integration and deployment

- **CI runs once per change** and gates the deployment: on `main` the Pages workflow calls it.
- **Base images and actions are pinned** by digest and commit, and lockfiles are installed strictly.
- **Known vulnerabilities stop a change in every language.** npm and Composer audit their own
  lockfiles; `bench/osv-check.mjs` asks the OSV database about the Rust and Elixir ones. A failed
  or incomplete answer fails the check, because an unanswered question is not a pass.
- **GitHub Pages** publishes a static snapshot of the Nette output (links rewritten for the
  repository subpath). The dynamic app runs only on the author's own hardware.
- **Lockfile hygiene (NDA).** `app/assets/package-lock.json` must resolve every package from
  the public npm registry; `bench/lockfile-check.mjs` refuses any other host without printing
  it, so a private mirror cannot leak through the published lockfile.
