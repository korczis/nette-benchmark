# syntax=docker/dockerfile:1
# Build context is the repository root (so both app/ and data/ are reachable).

# --- Stage 1: install PHP dependencies with Composer -------------------------
FROM composer:2@sha256:e9b7acaf51666397cca0df2e570b7e1bf01a3bb8154737244025b6e215baaa0e AS vendor
WORKDIR /app
COPY app/composer.json app/composer.lock ./
RUN composer install --no-dev --no-scripts --no-interaction --prefer-dist --optimize-autoloader

# --- Stage 2: build the Flowbite (Tailwind 4) CSS and self-host the vendor JS --
# Open-source npm packages from the public registry only (no private mirror in the
# lockfile, no CDN). Scans the templates for the classes actually used.
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS assets
WORKDIR /app
COPY app/ /app/
WORKDIR /app/assets
RUN npm ci --registry=https://registry.npmjs.org --no-audit --no-fund
RUN npm run build

# --- Stage 3: runtime: nginx + php-fpm + opcache -----------------------------
FROM php:8.3-fpm-alpine@sha256:2034c02a428d1d63db405617ee61a5c2d8562fbecd4b05782c6324c87f2d2939 AS runtime
RUN apk add --no-cache nginx \
    && docker-php-ext-install opcache >/dev/null

# Production PHP + opcache tuning (a fair production baseline for Nette).
RUN { \
      echo 'opcache.enable=1'; \
      echo 'opcache.enable_cli=0'; \
      echo 'opcache.memory_consumption=128'; \
      echo 'opcache.max_accelerated_files=10000'; \
      echo 'opcache.validate_timestamps=0'; \
      echo 'opcache.jit=tracing'; \
      echo 'opcache.jit_buffer_size=64M'; \
      echo 'realpath_cache_size=4096K'; \
      echo 'realpath_cache_ttl=600'; \
      echo 'expose_php=0'; \
      echo 'output_buffering=On'; \
    } > /usr/local/etc/php/conf.d/zz-prod.ini

# A fixed pool sized for CPU-bound requests, and no per-request access log (nginx has none
# either). The base image logs every request and caps the pool at five workers.
RUN sed -i '/^access.log/d' /usr/local/etc/php-fpm.d/docker.conf \
    && printf '[www]\npm = static\npm.max_children = 8\n' > /usr/local/etc/php-fpm.d/zz-prod.conf

WORKDIR /var/www
COPY app/ /var/www/app/
# The catalogue, and the benchmark results once there are any (the pattern may match nothing:
# the image has to build before it can be measured).
COPY data/ bench/results/results.jso[n] /var/www/data/
COPY --from=vendor /app/vendor /var/www/app/vendor
# Built CSS + self-hosted Flowbite/Alpine JS overlay the source www/assets.
COPY --from=assets /app/www/assets /var/www/app/www/assets
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/entrypoint.sh /entrypoint.sh

RUN mkdir -p /var/www/app/temp /var/www/app/log /run/nginx \
    && chown -R www-data:www-data /var/www/app/temp /var/www/app/log \
    && chmod +x /entrypoint.sh

# The commit this image was built from; /healthz reports it.
ARG COMMIT=
ENV PRODUCTION=1 COMMIT=$COMMIT
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=4s --retries=4 \
    CMD wget -qO- http://127.0.0.1/healthz >/dev/null 2>&1 || exit 1
ENTRYPOINT ["/entrypoint.sh"]
