#!/usr/bin/env bash
# Deploys the committed HEAD to a Linux host over SSH: builds the image there, runs it under a
# restart policy, and checks that it serves this commit. Benchmarks run in the Benchmark workflow.
#
#   HOST=myhost deploy/deploy.sh
#
# HOST is an SSH destination (a host in your ~/.ssh/config or user@host). Required.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${HOST:?set HOST to an SSH destination, e.g. HOST=myhost deploy/deploy.sh}"
PORT="${PORT:-8088}"
REMOTE_DIR="${REMOTE_DIR:-deploy/nette-benchmark}" # relative to the remote home directory
COMMIT="$(git rev-parse HEAD)"

echo "==> Sending $COMMIT to $HOST"
export_dir="$(mktemp -d)"
trap 'rm -rf "$export_dir"' EXIT
git archive HEAD | tar -x -C "$export_dir"
ssh "$HOST" "mkdir -p '$REMOTE_DIR'"
rsync -az --delete "$export_dir/" "$HOST:$REMOTE_DIR/"

echo "==> Building the image"
ssh "$HOST" "docker build -q --build-arg COMMIT=$COMMIT -f '$REMOTE_DIR/docker/Dockerfile' -t nette-bench:live '$REMOTE_DIR'" >/dev/null

echo "==> Replacing the container on port $PORT"
ssh "$HOST" "docker rm -f nette-benchmark >/dev/null 2>&1 || true
  docker run -d --name nette-benchmark --restart unless-stopped \
    --security-opt no-new-privileges -p '$PORT:80' nette-bench:live >/dev/null"

echo "==> Checking that it serves this commit"
health="$(ssh "$HOST" "curl -fsS --retry 30 --retry-delay 1 --retry-all-errors http://127.0.0.1:$PORT/healthz")"
[[ "$health" == *"$COMMIT"* ]] || { echo "FAILED: serves $health"; exit 1; }
ssh "$HOST" "bash '$REMOTE_DIR/tests/smoke.sh' http://127.0.0.1:$PORT"
echo "==> Live on $HOST:$PORT"
