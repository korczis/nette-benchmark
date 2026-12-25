<?php

declare(strict_types=1);

namespace App\Model;

use Nette\Utils\FileSystem;
use Nette\Utils\Json;

/** The lessons and the commands they teach. README.md and CI use the same two files. */
final class Academy
{
    public function __construct(private readonly string $dataDir)
    {
    }

    /** @return array<string, array{slug:string,demo:?string,title:string,summary:string}> slug => lesson, in order */
    public function lessons(string $language): array
    {
        return array_column($this->read('academy', $language)['lessons'], null, 'slug');
    }

    /** @return array<string, list<array{run:string,ci:bool,what:string}>> */
    public function commands(string $language): array
    {
        return $this->read('commands', $language);
    }

    /** @return array<string, mixed> every "<key>_<language>" in place of "<key>" */
    private function read(string $file, string $language): array
    {
        $data = Json::decode(FileSystem::read("$this->dataDir/$file.json"), forceArrays: true);
        foreach ($data as &$rows) {
            foreach ($rows as &$row) {
                foreach (['title', 'summary', 'what'] as $key) {
                    if (isset($row[$key])) {
                        $row[$key] = $row["{$key}_$language"] ?? $row[$key];
                    }
                }
            }
        }
        return $data;
    }
}
