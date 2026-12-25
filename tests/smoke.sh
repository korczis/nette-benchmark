#!/usr/bin/env bash
# End-to-end HTTP smoke test: exercises every route of the running app and asserts
# status codes and rendered content, so routing, presenters and every Latte template
# are run. Pass the base URL (default http://127.0.0.1:8081).
#   tests/smoke.sh http://127.0.0.1:8081
set -euo pipefail
BASE="${1:-http://127.0.0.1:8081}"
fail=0
check() { # name, expected substring, actual
  if [[ "$3" == *"$2"* ]]; then echo "  ok   $1"; else echo "  FAIL $1 (missing: $2)"; fail=1; fi
}
status() { curl -s -o /dev/null -w '%{http_code}' "$1"; }

echo "Smoke test against $BASE"
check "home 200"            "200" "$(status "$BASE/")"
check "home has featured"   "Featured work" "$(curl -s "$BASE/")"
check "home renders count"  "shows 21 projects" "$(curl -s "$BASE/")"
check "home canonical"      'rel="canonical"' "$(curl -s "$BASE/")"
check "home og:image"       'property="og:image"' "$(curl -s "$BASE/")"
check "home json-ld"        "BreadcrumbList" "$(curl -s "$BASE/")"
check "projects 200"        "200" "$(status "$BASE/projects")"
check "projects h1"         ">Projects</h1>" "$(curl -s "$BASE/projects")"
check "category ai 200"     "200" "$(status "$BASE/projects/ai")"
check "category ai h1"      "AI engineering" "$(curl -s "$BASE/projects/ai")"
check "category science"    "200" "$(status "$BASE/projects/science")"
check "unknown cat 404"     "404" "$(status "$BASE/projects/nope")"
check "404 styled"          "Page not found" "$(curl -s "$BASE/projects/nope")"
check "healthz json"        "\"framework\":\"nette\"" "$(curl -s "$BASE/healthz")"
check "css 200"             "200" "$(status "$BASE/assets/app.css")"
check "css flowbite token"  ".bg-brand{" "$(curl -s "$BASE/assets/app.css")"
check "flowbite js 200"     "200" "$(status "$BASE/assets/flowbite.min.js")"
check "alpine js 200"       "200" "$(status "$BASE/assets/alpine.min.js")"
check "sitemap 200"         "200" "$(status "$BASE/sitemap.xml")"
check "sitemap has urls"    "/projects/ai" "$(curl -s "$BASE/sitemap.xml")"
check "robots 200"          "200" "$(status "$BASE/robots.txt")"
check "robots sitemap"      "Sitemap:" "$(curl -s "$BASE/robots.txt")"
check "llms 200"            "200" "$(status "$BASE/llms.txt")"
check "llms names results"  "[Results](https://" "$(curl -s "$BASE/llms.txt")"
check "results 200"         "200" "$(status "$BASE/results")"
check "results h1"          ">Benchmark results</h1>" "$(curl -s "$BASE/results")"
check "results table"       'id="capacity-title"' "$(curl -s "$BASE/results")"
check "results chart data"  'id="bench-data">{"lang":"en"' "$(curl -s "$BASE/results")"
check "paper 200"           "200" "$(status "$BASE/paper")"
check "paper references"    'id="ref-6"' "$(curl -s "$BASE/paper")"
check "sitemap paper"       "/paper<" "$(curl -s "$BASE/sitemap.xml")"
check "theme js 200"        "200" "$(status "$BASE/assets/theme.js")"
check "no generic routes"   "404" "$(status "$BASE/api/catalogue")"
check "assets are versioned" '/assets/app.css?v=' "$(curl -s "$BASE/")"
check "error page versioned" '/assets/app.css?v=' "$(curl -s "$BASE/projects/nope")"
check "p5 js 200"           "200" "$(status "$BASE/assets/p5.min.js")"
check "simulator js 200"    "200" "$(status "$BASE/assets/results-simulator.js")"
check "Czech home"          '<html lang="cs"' "$(curl -s "$BASE/cs")"
check "Czech 404"           "Stránka nenalezena" "$(curl -s "$BASE/cs/nope")"
check "hreflang"            'hreflang="cs" href="' "$(curl -s "$BASE/results")"
check "citation tags"       'name="citation_title"' "$(curl -s "$BASE/paper")"
check "dataset described"   '"@type":"Dataset"' "$(curl -s "$BASE/results")"
check "data licence"        "creativecommons.org/licenses/by/4.0" "$(curl -s "$BASE/results")"
check "every run as CSV"    "machine,kind,round,arm" "$(curl -s "$BASE/api/rounds.csv")"
check "echarts js 200"      "200" "$(status "$BASE/assets/echarts.min.js")"
check "chart js 200"        "200" "$(status "$BASE/assets/results-chart.js")"
check "sitemap results"     "/results<" "$(curl -s "$BASE/sitemap.xml")"
check "api json type"       "application/json" "$(curl -sI "$BASE/api/catalogue.json")"
check "api cors"            "Access-Control-Allow-Origin: *" "$(curl -sI "$BASE/api/catalogue.json")"
check "api catalogue"       '"projects": 21' "$(curl -s "$BASE/api/catalogue.json")"
check "api results"         '"generatedAt"' "$(curl -s "$BASE/api/results.json")"
check "api openapi"         '"openapi": "3.1.0"' "$(curl -s "$BASE/api/openapi.json")"
check "frame header"        "DENY" "$(curl -sI "$BASE/")"
check "nosniff header"      "nosniff" "$(curl -sI "$BASE/")"
check "nosniff on assets"   "nosniff" "$(curl -sI "$BASE/assets/app.css")"

if [ "$fail" -ne 0 ]; then echo "Smoke checks FAILED."; exit 1; fi
echo "All smoke checks passed."
