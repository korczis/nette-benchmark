#!/usr/bin/env bash
# Probes the running app from outside: internals are not served, versions are not announced,
# debug output is off, and the security headers and the content security policy are present.
# Writes docs/SECURITY.md and exits non-zero on any failure.
#   bench/security-check.sh http://127.0.0.1:8081
set -euo pipefail
BASE="${1:-http://127.0.0.1:8081}"
cd "$(dirname "$0")/.."
fail=0; pass=0; rows=""

record() { # name, PASS or FAIL, detail
  if [ "$2" = PASS ]; then pass=$((pass + 1)); else fail=$((fail + 1)); fi
  rows+="| $1 | $2 | $3 |"$'\n'
  echo "  $2 $1 ($3)"
}
expect_status() { # path, wanted status, name
  local code; code="$(curl -s -o /dev/null -w '%{http_code}' "$BASE$1")"
  if [ "$code" = "$2" ]; then record "$3" PASS "HTTP $code"; else record "$3" FAIL "HTTP $code"; fi
}
has() { # name, haystack, needle
  if [[ "${2,,}" == *"${3,,}"* ]]; then record "$1" PASS present; else record "$1" FAIL missing; fi
}
lacks() {
  if [[ "${2,,}" == *"${3,,}"* ]]; then record "$1" FAIL present; else record "$1" PASS absent; fi
}

# Read once, and stop when the app does not answer: an empty reply would pass every "absent" check.
page="$(curl -fsS "$BASE/")"
page_headers="$(curl -fsSI "$BASE/")"
asset_headers="$(curl -fsSI "$BASE/assets/app.css")"
health="$(curl -fsS "$BASE/healthz")"
missing="$(curl -sS "$BASE/this-does-not-exist")"

echo "Security probe against $BASE"
for path in src/Bootstrap.php config/common.neon vendor/autoload.php .git/config temp/cache log/error.log composer.json; do
  expect_status "/$path" 404 "\`/$path\` is not served"
done
expect_status "/index.php" 404 "the front controller has no address of its own"
expect_status "/assets/app.css/x.php" 404 "a path ending in .php does not reach PHP"
expect_status "/this-does-not-exist" 404 "an unknown path is a 404"
lacks "no X-Powered-By" "$page_headers" "x-powered-by:"
lacks "no web server version" "$page_headers" "server: nginx/"
lacks "no PHP version in the health check" "$health" '"php"'
lacks "no cookie on a page" "$page_headers" "set-cookie:"
lacks "no Tracy output" "$page$missing" "tracy"
has "X-Frame-Options" "$page_headers" "x-frame-options: deny"
has "X-Content-Type-Options on a page" "$page_headers" "x-content-type-options: nosniff"
has "X-Content-Type-Options on an asset" "$asset_headers" "x-content-type-options: nosniff"
has "Referrer-Policy" "$page_headers" "referrer-policy:"
has "content security policy on a page" "$page" "content=\"default-src 'none'; script-src 'self'"
has "content security policy on an error page" "$missing" "content=\"default-src 'none'; script-src 'self'"
lacks "no inline event handler" "$page" " onclick="

{
  echo "# Security probe"
  echo
  echo "> Written by \`bench/security-check.sh\`; do not edit. CI runs it on every change."
  echo
  echo "Result: **$pass passed, $fail failed**."
  echo
  echo "| Check | Result | Detail |"
  echo "| --- | --- | --- |"
  printf '%s' "$rows"
  echo
  echo "This is a check of the configuration, not a penetration test. The app has no login, no form,"
  echo "no database and no user input beyond the path of a category."
} > docs/SECURITY.md
echo "$pass passed, $fail failed -> docs/SECURITY.md"
[ "$fail" -eq 0 ]
