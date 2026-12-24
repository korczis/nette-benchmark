# syntax=docker/dockerfile:1
# Build context is the repository root (so both app/ and data/ are reachable).

# --- Stage 1: install PHP dependencies with Composer -------------------------
FROM composer:2 AS vendor
WORKDIR /app
COPY app/composer.json app/composer.lock* ./
RUN composer install --no-dev --no-scripts --no-interaction --prefer-dist --optimize-autoloader \
    || composer update --no-dev --no-scripts --no-interaction --prefer-dist --optimize-autoloader

# --- Stage 2: runtime: nginx + php-fpm + opcache -----------------------------
FROM php:8.3-fpm-alpine AS runtime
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
    } > /usr/local/etc/php/conf.d/zz-prod.ini

WORKDIR /var/www
COPY app/ /var/www/app/
COPY data/ /var/www/data/
COPY --from=vendor /app/vendor /var/www/app/vendor
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/entrypoint.sh /entrypoint.sh

RUN mkdir -p /var/www/app/temp /var/www/app/log /run/nginx \
    && chown -R www-data:www-data /var/www/app/temp /var/www/app/log \
    && chmod +x /entrypoint.sh

ENV PRODUCTION=1
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=4s --retries=4 \
    CMD wget -qO- http://127.0.0.1/healthz >/dev/null 2>&1 || exit 1
ENTRYPOINT ["/entrypoint.sh"]
