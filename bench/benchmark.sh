#!/usr/bin/env bash
# Reproducible head-to-head benchmark: Nette (dynamic render) vs the same pages
# served statically (modern-static baseline). Builds both images, snapshots the
# pages, load-tests both across a sweep of concurrency levels, collects static
# metrics, and writes bench/results/results.json + docs/RESULTS.md. Derived output
# only; nothing typed by hand. Run from the repository root.
#
#   LEVELS="1 10 50 100" DURATION=15 WARMUP=4 bench/benchmark.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

LEVELS="${LEVELS:-1 10 50 100}"
DURATION="${DURATION:-15}"
WARMUP="${WARMUP:-4}"
NETTE_PORT="${NETTE_PORT:-8081}"
STATIC_PORT="${STATIC_PORT:-8082}"
PATHS=(/ /projects /projects/ai)

say() { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
cleanup() { docker rm -f nb-nette nb-static >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

mkdir -p bench/results bench/static

say "Building Nette image"
docker build -q -f docker/Dockerfile -t nette-bench:nette . >/dev/null

say "Starting Nette container on :$NETTE_PORT"
docker run -d --name nb-nette -p "127.0.0.1:$NETTE_PORT:80" nette-bench:nette >/dev/null
for i in $(seq 1 30); do curl -fsS "http://127.0.0.1:$NETTE_PORT/healthz" >/dev/null 2>&1 && break; sleep 0.5; done

say "Snapshotting pages into bench/static"
rm -rf bench/static; mkdir -p bench/static/projects/ai bench/static/assets
curl -fsS "http://127.0.0.1:$NETTE_PORT/"            > bench/static/index.html
curl -fsS "http://127.0.0.1:$NETTE_PORT/projects"    > bench/static/projects/index.html
curl -fsS "http://127.0.0.1:$NETTE_PORT/projects/ai" > bench/static/projects/ai/index.html
curl -fsS "http://127.0.0.1:$NETTE_PORT/assets/app.css" > bench/static/assets/app.css

say "Building static baseline image"
docker build -q -f docker/Dockerfile.static -t nette-bench:static . >/dev/null
say "Starting static container on :$STATIC_PORT"
docker run -d --name nb-static -p "127.0.0.1:$STATIC_PORT:80" nette-bench:static >/dev/null
for i in $(seq 1 30); do curl -fsS "http://127.0.0.1:$STATIC_PORT/healthz" >/dev/null 2>&1 && break; sleep 0.5; done

run_load() { # label port conc
  docker run --rm --network host -v "$ROOT/bench:/bench" node:22-alpine \
    node /bench/run.mjs --base "http://127.0.0.1:$2" --label "$1" \
    --paths "${PATHS[@]}" --conc "$3" --duration "$DURATION" --warmup "$WARMUP"
}

: > bench/results/raw-nette.jsonl
: > bench/results/raw-static.jsonl
for c in $LEVELS; do
  say "Load test conc=$c (${DURATION}s): Nette"
  run_load nette "$NETTE_PORT" "$c" | tee -a bench/results/raw-nette.jsonl
  say "Load test conc=$c (${DURATION}s): static"
  run_load static "$STATIC_PORT" "$c" | tee -a bench/results/raw-static.jsonl
done

say "Collecting static metrics"
NETTE_MEM_KB="$(docker exec nb-nette sh -c "awk '/VmRSS/{s+=\$2} END{print s}' /proc/[0-9]*/status 2>/dev/null" || echo 0)"
NETTE_IMG_BYTES="$(docker image inspect nette-bench:nette -f '{{.Size}}')"
STATIC_IMG_BYTES="$(docker image inspect nette-bench:static -f '{{.Size}}')"
APP_LOC="$(find app/src -name '*.php' -o -name '*.latte' | xargs wc -l 2>/dev/null | awk 'END{print $1}')"
APP_PHP_LOC="$(find app/src -name '*.php' | xargs wc -l 2>/dev/null | awk 'END{print $1}')"
DEP_COUNT="$(node -e 'const l=JSON.parse(require("fs").readFileSync("app/composer.lock","utf8"));console.log((l.packages||[]).length)')"
HOME_HTML_BYTES="$(curl -fsS "http://127.0.0.1:$NETTE_PORT/" | wc -c | tr -d ' ')"
CSS_BYTES="$(curl -fsS "http://127.0.0.1:$NETTE_PORT/assets/app.css" | wc -c | tr -d ' ')"
HEADERS="$(curl -fsSI "http://127.0.0.1:$NETTE_PORT/" | tr -d '\r' | grep -iE '^(x-frame-options|x-content-type-options|referrer-policy):' | sort || true)"
# Generic host descriptor: OS, arch and core count. The kernel *release* can carry a
# machine-specific vendor suffix, so it is deliberately excluded from published output.
HOST_INFO="$(uname -s) $(uname -m), $(nproc) vCPU"
PHP_VER="$(docker exec nb-nette php -v | head -1 | awk '{print $2}')"

node bench/report.mjs \
  --netteFile bench/results/raw-nette.jsonl --staticFile bench/results/raw-static.jsonl \
  --netteMemKb "${NETTE_MEM_KB:-0}" \
  --netteImg "$NETTE_IMG_BYTES" --staticImg "$STATIC_IMG_BYTES" \
  --appLoc "${APP_LOC:-0}" --appPhpLoc "${APP_PHP_LOC:-0}" --deps "${DEP_COUNT:-0}" \
  --homeBytes "$HOME_HTML_BYTES" --cssBytes "$CSS_BYTES" \
  --phpVer "$PHP_VER" --host "$HOST_INFO" \
  --headers "$HEADERS"

say "Done. Results in bench/results/results.json, docs/RESULTS.md, docs/results-chart.svg"
