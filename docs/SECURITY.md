# Security probe

> Written by `bench/security-check.sh`; do not edit. CI runs it on every change.

Result: **22 passed, 0 failed**.

| Check | Result | Detail |
| --- | --- | --- |
| `/src/Bootstrap.php` is not served | PASS | HTTP 404 |
| `/config/common.neon` is not served | PASS | HTTP 404 |
| `/vendor/autoload.php` is not served | PASS | HTTP 404 |
| `/.git/config` is not served | PASS | HTTP 404 |
| `/temp/cache` is not served | PASS | HTTP 404 |
| `/log/error.log` is not served | PASS | HTTP 404 |
| `/composer.json` is not served | PASS | HTTP 404 |
| the front controller has no address of its own | PASS | HTTP 404 |
| a path ending in .php does not reach PHP | PASS | HTTP 404 |
| an unknown path is a 404 | PASS | HTTP 404 |
| no X-Powered-By | PASS | absent |
| no web server version | PASS | absent |
| no PHP version in the health check | PASS | absent |
| no cookie on a page | PASS | absent |
| no Tracy output | PASS | absent |
| X-Frame-Options | PASS | present |
| X-Content-Type-Options on a page | PASS | present |
| X-Content-Type-Options on an asset | PASS | present |
| Referrer-Policy | PASS | present |
| content security policy on a page | PASS | present |
| content security policy on an error page | PASS | present |
| no inline event handler | PASS | absent |

This is a check of the configuration, not a penetration test. The app has no login, no form,
no database and no user input beyond the path of a category.
