<?php

declare(strict_types=1);

namespace App\Model;

use Nette\Utils\FileSystem;
use Nette\Utils\Json;

/** The committed benchmark results, or null in a deployment that does not bundle them. */
final class BenchmarkResults
{
    public function __construct(private readonly string $file)
    {
    }

    /** @return array<string, mixed>|null */
    public function load(): ?array
    {
        return is_file($this->file)
            ? Json::decode(FileSystem::read($this->file), forceArrays: true)
            : null;
    }

    /** Every single run as CSV, or null when not bundled. */
    public function rounds(): ?string
    {
        $file = dirname($this->file) . '/rounds.csv';
        return is_file($file) ? FileSystem::read($file) : null;
    }
}
