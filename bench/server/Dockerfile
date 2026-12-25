# The server of the benchmark: the application image (nginx and PHP-FPM) plus the Rust and Elixir
# arms, so every arm runs in one container behind the same nginx. Build context: bench/arms.
FROM rust:1.90-alpine@sha256:b4b54b176a74db7e5c68fdfe6029be39a02ccbcfe72b6e5a3e18e2c61b57ae26 AS rust
RUN apk add --no-cache musl-dev gcc
WORKDIR /src
COPY rust/ ./
RUN cargo test --release --locked && cargo build --release --locked

FROM elixir:1.20-otp-29-alpine@sha256:fe198b3efe7cd206a4489d1ec043d6691bf4b95f59993714343dedf32b8bb86c AS elixir
WORKDIR /src
COPY elixir/ ./
RUN mix local.hex --force && mix local.rebar --force && mix deps.get --check-locked \
    && MIX_ENV=prod mix release --path /out

FROM nette-bench:nette
RUN apk add --no-cache libstdc++ ncurses-libs openssl
COPY --from=rust /src/target/release/bench-rust /usr/local/bin/bench-rust
COPY --from=elixir /out /opt/bench-elixir
