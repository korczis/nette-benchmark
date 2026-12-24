# Security probe

> Derived by `bench/security-check.sh`. Do not edit by hand.

Result: **14 passed, 0 failed**.

| Check | Result | Detail |
| --- | --- | --- |
| app source (src) not served | PASS | HTTP 404 |
| config not served | PASS | HTTP 403 |
| vendor not served | PASS | HTTP 404 |
| .git not served | PASS | HTTP 404 |
| temp not served | PASS | HTTP 403 |
| log not served | PASS | HTTP 403 |
| no X-Powered-By header | PASS | absent |
| no Server-Timing header | PASS | absent |
| X-Frame-Options header | PASS | present |
| X-Content-Type-Options header | PASS | present |
| Referrer-Policy header | PASS | present |
| Tracy debug bar off in production | PASS | not exposed |
| no Tracy stack in output | PASS | not exposed |
| unknown path returns 404 | PASS | HTTP 404 |
