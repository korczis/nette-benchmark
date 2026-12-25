<?php

declare(strict_types=1);

namespace App\Core;

use Nette\Utils\FileSystem;
use Nette\Utils\Json;

/**
 * English texts are the keys; lang/<language>.json holds the others. A missing translation is an
 * error, never a silent fallback, so a page with one cannot be built (tests/i18n.test.mjs).
 */
final class Translator implements \Nette\Localization\Translator
{
    public const Languages = ['en' => 'English', 'cs' => 'Čeština'];

    /** @var array<string, string> */
    private array $messages = [];

    public function __construct(public readonly string $language)
    {
        if ($language !== 'en') {
            $this->messages = Json::decode(
                FileSystem::read(__DIR__ . "/../../lang/$language.json"),
                forceArrays: true,
            );
        }
    }

    public function translate(string|\Stringable $message, mixed ...$parameters): string
    {
        $text = (string) $message;
        if ($this->language !== 'en') {
            $text = $this->messages[$text]
                ?? throw new \LogicException("No '$this->language' translation of: $text");
        }
        return $parameters ? vsprintf($text, $parameters) : $text;
    }

    /** The address of a page in this language; English has no prefix. */
    public function path(string $path): string
    {
        return $this->language === 'en' ? $path : '/' . $this->language . ($path === '/' ? '' : $path);
    }
}
