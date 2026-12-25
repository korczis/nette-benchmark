<?php

declare(strict_types=1);

namespace App\Core;

use Nette\Utils\Strings;

/**
 * The source of a method as it runs. A lesson that quotes code this way cannot go out of date, and
 * a method that no longer exists is an error.
 */
final class Excerpt
{
    private function __construct(
        public readonly string $code,
        public readonly string $path,
        public readonly string $url,
    ) {
    }

    /** @param class-string $class */
    public static function method(string $class, string $method): self
    {
        $source = new \ReflectionMethod($class, $method);
        $file = (string) $source->getFileName();
        $first = (int) $source->getStartLine();
        $last = (int) $source->getEndLine();
        $lines = array_slice((array) file($file), $first - 1, $last - $first + 1);
        $path = 'app/src/' . Strings::after(strtr($file, '\\', '/'), '/app/src/');
        $version = getenv('COMMIT') ?: 'main';
        return new self(
            rtrim((string) preg_replace('/^    /m', '', implode('', $lines))),
            $path,
            "https://github.com/korczis/nette-benchmark/blob/$version/$path#L$first-L$last",
        );
    }
}
