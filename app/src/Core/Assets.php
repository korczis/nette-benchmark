<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Addresses of the files in www/assets. nginx lets a browser keep them for a week, so the
 * address carries a version: after a deployment a page can never load an older file.
 */
final class Assets
{
    public static function url(string $file): string
    {
        return "/assets/$file?v=" . base_convert((string) filemtime(__DIR__ . "/../../www/assets/$file"), 10, 36);
    }
}
