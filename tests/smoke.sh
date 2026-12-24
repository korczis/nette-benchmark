#!/usr/bin/env bash
# End-to-end HTTP smoke test: exercises every route of the running app and asserts
# status codes and rendered content, so routing, presenters and every Latte template
# are run. Pass the base URL (default http://127.0.0.1:8081).
#   tests/smoke.sh http://127.0.0.1:8081
set -euo pipefail
BASE="${1:-http://127.0.0.1:8081}"
fail=0
check() { # name, expected-substr-or-status, actual
  if printf '%s' "$3" | grep -q -- "$2"; then echo "  ok   $1"; else echo "  FAIL $1 (missing: $2)"; fail=1; fi
}
status() { curl -s -o /dev/null -w '%{http_code}' "$1"; }

echo "Smoke test against $BASE"
check "home 200"            "200" "$(status "$BASE/")"
check "home has featured"   "Featured work" "$(curl -s "$BASE/")"
check "home renders count"  "21 projects"   "$(curl -s "$BASE/")"
check "projects 200"        "200" "$(status "$BASE/projects")"
check "projects h1"         "<h1>Projects</h1>" "$(curl -s "$BASE/projects")"
check "category ai 200"     "200" "$(status "$BASE/projects/ai")"
check "category ai h1"      "AI engineering" "$(curl -s "$BASE/projects/ai")"
check "category science"    "200" "$(status "$BASE/projects/science")"
check "unknown cat 404"     "404" "$(status "$BASE/projects/nope")"
check "healthz json"        "\"framework\":\"nette\"" "$(curl -s "$BASE/healthz")"
check "css 200"             "200" "$(status "$BASE/assets/app.css")"
check "frame header"        "DENY" "$(curl -sI "$BASE/")"
check "nosniff header"      "nosniff" "$(curl -sI "$BASE/")"

[ "$fail" -eq 0 ] && echo "All smoke checks passed." || { echo "Smoke checks FAILED."; exit 1; }
