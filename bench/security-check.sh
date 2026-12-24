#!/usr/bin/env bash
# Measured security probe of the running app: asserts that app internals are not served,
# the framework is not fingerprintable, the debug bar is off, and the security headers are
# present. Writes a derived docs/SECURITY.md and exits non-zero on any failure.
#   bench/security-check.sh http://127.0.0.1:8081
set -uo pipefail
BASE="${1:-http://127.0.0.1:8081}"
pass=0; fail=0
rows=""

status() { curl -s -o /dev/null -w '%{http_code}' "$1"; }
# probe: name, test-expression already evaluated to "PASS"/"FAIL", detail
record() {
  if [ "$2" = PASS ]; then pass=$((pass+1)); mark="PASS"; else fail=$((fail+1)); mark="FAIL"; fi
  rows="${rows}| ${1} | ${mark} | ${3} |\n"
  printf '  %s %s — %s\n' "$mark" "$1" "$3"
}
blocked() { # a path that must NOT be served (expect 403/404)
  local code; code="$(status "$BASE$1")"
  if [ "$code" = 403 ] || [ "$code" = 404 ]; then record "$2" PASS "HTTP $code"; else record "$2" FAIL "HTTP $code (served!)"; fi
}
header_absent() { # header that must NOT be present
  if curl -sI "$BASE/" | grep -qi "^$1:"; then record "no $1 header" FAIL "present"; else record "no $1 header" PASS "absent"; fi
}
header_present() {
  if curl -sI "$BASE/" | grep -qi "^$1:"; then record "$1 header" PASS "present"; else record "$1 header" FAIL "missing"; fi
}
body_absent() { # substring that must NOT appear in a page body
  if curl -s "$BASE/" | grep -qi -- "$1"; then record "$2" FAIL "found in body"; else record "$2" PASS "not exposed"; fi
}

echo "Security probe against $BASE"
blocked "/src/Bootstrap.php"    "app source (src) not served"
blocked "/config/common.neon"  "config not served"
blocked "/vendor/autoload.php"  "vendor not served"
blocked "/.git/config"          ".git not served"
blocked "/temp/cache"           "temp not served"
blocked "/log/exception.log"    "log not served"
header_absent "X-Powered-By"    # expose_php=0 + Nette
header_absent "Server-Timing"
header_present "X-Frame-Options"
header_present "X-Content-Type-Options"
header_present "Referrer-Policy"
body_absent "tracy-debug"       "Tracy debug bar off in production"
body_absent "Tracy\\Debugger"   "no Tracy stack in output"
# a bogus path returns a real 404, not a 200 soft error
code404="$(status "$BASE/this-does-not-exist-xyz")"
[ "$code404" = 404 ] && record "unknown path returns 404" PASS "HTTP 404" || record "unknown path returns 404" FAIL "HTTP $code404"

mkdir -p docs
{
  echo "# Security probe"
  echo
  echo "> Derived by \`bench/security-check.sh\`. Do not edit by hand."
  echo
  echo "Result: **$pass passed, $fail failed**."
  echo
  echo "| Check | Result | Detail |"
  echo "| --- | --- | --- |"
  printf '%b' "$rows"
} > docs/SECURITY.md

echo
echo "Summary: $pass passed, $fail failed -> docs/SECURITY.md"
[ "$fail" -eq 0 ]
