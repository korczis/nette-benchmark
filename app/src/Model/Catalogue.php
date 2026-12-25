<?php

declare(strict_types=1);

namespace App\Model;

use Nette\Utils\FileSystem;
use Nette\Utils\Json;

/**
 * The project catalogue, read once from the shared JSON dataset that both
 * implementations render. Immutable value maps; no database for this subset.
 */
final class Catalogue
{
    /** @var array<string, array{key:string,name:string,name_cs:string,description:string,description_cs:string,icon:string}> */
    private array $categories = [];

    /** @var list<array<string, mixed>> */
    private array $projects = [];

    private string $source;

    public function __construct(string $dataFile)
    {
        $data = Json::decode(FileSystem::read($dataFile), forceArrays: true);
        $this->source = $data['source'] ?? '';
        foreach ($data['categories'] as $cat) {
            $this->categories[$cat['key']] = $cat;
        }
        $this->projects = $data['projects'];
    }

    /** The catalogue with every text in the given language, under the same keys. */
    public function in(string $language): self
    {
        $copy = clone $this;
        foreach ($copy->categories as &$category) {
            $category['name'] = $category["name_$language"] ?? $category['name'];
            $category['description'] = $category["description_$language"] ?? $category['description'];
        }
        foreach ($copy->projects as &$project) {
            $project['tagline'] = $project["tagline_$language"] ?? $project['tagline'];
            $project['summary'] = $project["summary_$language"] ?? $project['summary'];
        }
        return $copy;
    }

    public function source(): string
    {
        return $this->source;
    }

    /** @return list<array<string, mixed>> */
    public function projects(): array
    {
        return $this->projects;
    }

    /** @return list<array<string, mixed>> */
    public function featured(): array
    {
        return array_values(array_filter($this->projects, static fn($p) => $p['featured']));
    }

    /** @return array<string, array{key:string,name:string,name_cs:string,description:string,description_cs:string,icon:string}> */
    public function categories(): array
    {
        return $this->categories;
    }

    /** @return array{key:string,name:string,name_cs:string,description:string,description_cs:string,icon:string}|null */
    public function category(string $key): ?array
    {
        return $this->categories[$key] ?? null;
    }

    /** @return list<array<string, mixed>> */
    public function byCategory(string $key): array
    {
        return array_values(array_filter($this->projects, static fn($p) => $p['category'] === $key));
    }

    /** @return array<string, int> category key => count, in catalogue order */
    public function counts(): array
    {
        $counts = [];
        foreach (array_keys($this->categories) as $key) {
            $counts[$key] = 0;
        }
        foreach ($this->projects as $p) {
            $counts[$p['category']] = ($counts[$p['category']] ?? 0) + 1;
        }
        return $counts;
    }
}
