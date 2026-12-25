# The load generators: wrk (closed loop, capacity) and oha (fixed rate, latency).
FROM ghcr.io/hatoo/oha@sha256:9e8cd7468794d692acda410de42738aa1d2fa0268a5c56d1d58581874ee2b0eb AS oha
FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979
RUN apt-get update && apt-get install -y --no-install-recommends wrk && rm -rf /var/lib/apt/lists/*
COPY --from=oha /bin/oha /usr/local/bin/oha
CMD ["sleep", "infinity"]
