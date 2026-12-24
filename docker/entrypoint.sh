#!/bin/sh
set -eu

# php-fpm in the background, nginx in the foreground as PID 1's child.
# (The benchmark harness warms the caches with a priming phase before it measures.)
php-fpm --daemonize
exec nginx -g 'daemon off;'
