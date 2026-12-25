#!/bin/sh
# Starts every arm of the benchmark in one container.
set -eu

NETTE_VERSION="$(php -r 'require "/var/www/app/vendor/autoload.php"; echo Composer\InstalledVersions::getPrettyVersion("nette/application");')"
PHP_VERSION="$(php -r 'echo PHP_VERSION;')"
export NETTE_VERSION PHP_VERSION

php-fpm --daemonize
PORT=9101 bench-rust &
# Schedulers of the BEAM spin for a while when they run out of work. The two CPUs are shared with
# nginx here, so they must not; this is the advice for shared machines in the documentation of erl.
PORT=9102 RELEASE_DISTRIBUTION=none RELEASE_COOKIE=unused \
  ERL_FLAGS='+sbwt none +sbwtdcpu none +sbwtdio none' /opt/bench-elixir/bin/bench start &
exec nginx -c /bench/server/nginx.conf -g 'daemon off;'
