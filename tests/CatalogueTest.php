<?php

declare(strict_types=1);

// Dependency-free assertions over the Catalogue model, run with plain PHP:
//   docker run --rm -v "$PWD":/w -w /w php:8.3-cli php tests/CatalogueTest.php
// Exits non-zero on the first failure.

require __DIR__ . '/../app/vendor/autoload.php';

use App\Model\Catalogue;

$failures = 0;
function check(string $name, bool $cond): void
{
    global $failures;
    if ($cond) {
        fwrite(STDOUT, "  ok   $name\n");
    } else {
        $failures++;
        fwrite(STDOUT, "  FAIL $name\n");
    }
}

$cat = new Catalogue(__DIR__ . '/../data/projects.json');

check('loads every project', count($cat->projects()) >= 20);
check('has 11 categories', count($cat->categories()) === 11);
check('featured is a non-empty subset', count($cat->featured()) > 0
    && count($cat->featured()) <= count($cat->projects()));
check('every featured project is marked featured',
    array_reduce($cat->featured(), fn($c, $p) => $c && $p['featured'] === true, true));

$counts = $cat->counts();
check('counts cover all categories', count($counts) === count($cat->categories()));
check('counts sum to the project total', array_sum($counts) === count($cat->projects()));

$ai = $cat->byCategory('ai');
check('ai category is non-empty', count($ai) > 0);
check('byCategory returns only that category',
    array_reduce($ai, fn($c, $p) => $c && $p['category'] === 'ai', true));
check('category(ai) resolves', $cat->category('ai') !== null);
check('unknown category resolves to null', $cat->category('does-not-exist') === null);

fwrite(STDOUT, $failures === 0 ? "\nAll checks passed.\n" : "\n$failures check(s) FAILED.\n");
exit($failures === 0 ? 0 : 1);
