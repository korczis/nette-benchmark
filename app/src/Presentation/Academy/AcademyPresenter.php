<?php

declare(strict_types=1);

namespace App\Presentation\Academy;

use App\Core\Excerpt;
use App\Model\Academy;
use App\Model\BenchmarkResults;
use App\Presentation\BasePresenter;
use Nette\Application\BadRequestException;

/** Short lessons on the method of the benchmark, with demos that run on its measured numbers. */
final class AcademyPresenter extends BasePresenter
{
    /** The slider of each demo; the scripts read everything else from the results. */
    private const Sliders = [
        'generator' => ['min' => 3, 'max' => 6, 'step' => 0.05, 'value' => 3.9],
        'loops' => ['min' => 0, 'max' => 2000, 'step' => 100, 'value' => 1000],
        'survey' => ['min' => 3, 'max' => 20, 'step' => 1, 'value' => 5],
        'memory' => ['min' => 1, 'max' => 50, 'step' => 1, 'value' => 10],
        'cache' => ['min' => 0, 'max' => 100, 'step' => 1, 'value' => 90],
    ];

    public function __construct(
        private readonly Academy $academy,
        private readonly BenchmarkResults $results,
    ) {
        parent::__construct();
    }

    public function renderDefault(): void
    {
        $this->template->lessons = $this->academy->lessons($this->translator->language);
        $this->breadcrumbs([$this->t('Academy') => '/academy']);
    }

    public function renderLesson(string $slug): void
    {
        $language = $this->translator->language;
        $lessons = $this->academy->lessons($language);
        $lesson = $lessons[$slug] ?? throw new BadRequestException("No lesson '$slug'.");
        $slugs = array_keys($lessons);
        $position = (int) array_search($slug, $slugs, true);

        $this->template->lesson = $lesson;
        $this->template->number = $position + 1;
        $this->template->lessonCount = count($lessons);
        $this->template->previous = $lessons[$slugs[$position - 1] ?? ''] ?? null;
        $this->template->next = $lessons[$slugs[$position + 1] ?? ''] ?? null;
        $this->template->results = $this->localized($this->results->load());
        $this->template->commands = $this->academy->commands($language);
        $this->template->slider = $lesson['demo'] === null ? null : self::Sliders[$lesson['demo']];
        $this->template->texts = $lesson['demo'] === null ? [] : $this->texts($lesson['demo']);
        // Prose is translated as a whole; tests/i18n.test.mjs keeps the versions in step.
        $this->template->prose = __DIR__ . "/lessons/$slug.$language.latte";
        $this->template->addFunction('method', Excerpt::method(...));
        $this->template->about = [[
            '@type' => 'LearningResource',
            'name' => $lesson['title'],
            'description' => $lesson['summary'],
            'inLanguage' => $language,
            'learningResourceType' => $lesson['demo'] === null ? 'tutorial' : 'interactive demo',
            'license' => 'https://creativecommons.org/licenses/by/4.0/',
            'author' => ['@type' => 'Person', 'name' => 'Tomas Korcak', 'url' => 'https://korczis.github.io/'],
        ]];
        $this->breadcrumbs([$this->t('Academy') => '/academy', $lesson['title'] => "/academy/$slug"]);
    }

    /** @return array<string, string> what the demo says: its slider, its axes and its result */
    private function texts(string $demo): array
    {
        return [
            'maximize' => $this->t('Maximize'),
            'close' => $this->t('Close'),
            'failed' => $this->t('The figure could not be loaded. The sentence above it states the result.'),
        ] + match ($demo) {
            'generator' => [
                'slider' => $this->t('What the generator can send'),
                'value' => $this->t('{n} requests/s'),
                'result' => $this->t('You would report that static is {seen} times faster than Nette. The servers differ {real} times.'),
                'y' => $this->t('Requests per second'),
                'first' => $this->t('What the server can do'),
                'second' => $this->t('What you would measure'),
            ],
            'loops' => [
                'slider' => $this->t('The server stops for'),
                'value' => '{n} ms',
                'result' => $this->t('The closed loop reports a p99 of {closed} ms, the fixed rate reports {open} ms. The server did the same in both.'),
                'x' => $this->t('Seconds since the start'),
                'y' => $this->t('Latency (ms)'),
                'first' => $this->t('Closed loop'),
                'second' => $this->t('Fixed rate'),
            ],
            'survey' => [
                'slider' => $this->t('Machines per survey'),
                'value' => '{n}',
                'result' => $this->t('In theory {share} % of such intervals contain the true value. Here it is {hits} of {all}.'),
                'x' => $this->t('Survey'),
                'y' => $this->t('Range of the machines'),
                'first' => $this->t('Contains the true value'),
                'second' => $this->t('Misses it'),
            ],
            'cache' => [
                'slider' => $this->t('Requests answered from the cache'),
                'value' => '{n} %',
                'result' => $this->t('The server would answer {rate} requests per second: {gain} times what Nette does alone, and {share} % of a full cache.'),
                'x' => $this->t('Requests answered from the cache (%)'),
                'y' => $this->t('Requests per second'),
                'first' => $this->t('Capacity'),
            ],
            'memory' => [
                'slider' => $this->t('Requests per one read of the catalogue'),
                'value' => '{n}',
                'result' => $this->t('Rust answers {rust} times and Elixir {elixir} times as many requests as Nette.'),
                'x' => $this->t('Requests per one read of the catalogue'),
                'y' => $this->t('Requests per second'),
            ],
            default => throw new \LogicException("No demo '$demo'."),
        };
    }
}
