#!/usr/bin/env bash
# Ship this repository to a Linux host over SSH, build the image there (amd64, the real
# target), run it under a restart policy, health-check it, and run the benchmark there so
# docs/RESULTS.md is measured where the service runs. Idempotent.
#
#   HOST=myhost deploy/deploy.sh             # deploy + benchmark
#   HOST=myhost RUN_BENCH=0 deploy/deploy.sh # deploy only
#
# HOST is an SSH destination (a host in your ~/.ssh/config or user@host). Required.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${HOST:?set HOST to an SSH destination, e.g. HOST=myhost deploy/deploy.sh}"
REMOTE_DIR="${REMOTE_DIR:-/home/$(ssh "$HOST" whoami)/deploy/nette-benchmark}"
PORT="${PORT:-8088}"
RUN_BENCH="${RUN_BENCH:-1}"

echo "==> Syncing repository to $HOST:$REMOTE_DIR"
ssh "$HOST" "mkdir -p '$REMOTE_DIR'"
rsync -az --delete \
  --exclude '.git' --exclude 'app/vendor' --exclude 'app/temp' --exclude 'app/log' \
  --exclude 'node_modules' --exclude 'bench/static' --exclude '.DS_Store' \
  ./ "$HOST:$REMOTE_DIR/"

echo "==> Building image on $HOST"
ssh "$HOST" "cd '$REMOTE_DIR' && docker build -q -f docker/Dockerfile -t nette-bench:live ." >/dev/null

echo "==> (Re)starting container nette-benchmark on :$PORT"
ssh "$HOST" "docker rm -f nette-benchmark >/dev/null 2>&1 || true; \
  docker run -d --name nette-benchmark --restart unless-stopped \
  -p '$PORT:80' nette-bench:live >/dev/null"

echo "==> Health check"
ok=0
for i in $(seq 1 30); do
  if ssh "$HOST" "curl -fsS http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1; then ok=1; break; fi
  sleep 0.5
done
[ "$ok" = 1 ] || { echo "FAILED: health check did not pass"; exit 1; }
echo "    healthz: $(ssh "$HOST" "curl -fsS http://127.0.0.1:$PORT/healthz")"

echo "==> Smoke test on $HOST"
ssh "$HOST" "cd '$REMOTE_DIR' && bash tests/smoke.sh http://127.0.0.1:$PORT"

if [ "$RUN_BENCH" = 1 ]; then
  echo "==> Benchmark on $HOST (amd64)"
  ssh "$HOST" "cd '$REMOTE_DIR' && CONC=${CONC:-50} DURATION=${DURATION:-15} bash bench/benchmark.sh"
  echo "==> Pulling derived results back"
  rsync -az "$HOST:$REMOTE_DIR/bench/results/results.json" bench/results/results.json
  rsync -az "$HOST:$REMOTE_DIR/bench/results/raw-nette.jsonl" bench/results/raw-nette.jsonl
  rsync -az "$HOST:$REMOTE_DIR/bench/results/raw-static.jsonl" bench/results/raw-static.jsonl
  rsync -az "$HOST:$REMOTE_DIR/docs/RESULTS.md" docs/RESULTS.md
  rsync -az "$HOST:$REMOTE_DIR/docs/results-chart.svg" docs/results-chart.svg
fi

echo "==> Live on $HOST:$PORT"
