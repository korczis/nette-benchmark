<?php

declare(strict_types=1);

namespace App\Presentation\Paper;

use App\Model\BenchmarkResults;
use App\Presentation\BasePresenter;

/** The write-up of the experiment. Every measured number in it comes from the results file. */
final class PaperPresenter extends BasePresenter
{
    public function __construct(private readonly BenchmarkResults $results)
    {
        parent::__construct();
    }

    public function renderDefault(): void
    {
        $this->template->results = $this->localized($this->results->load());
        $results = $this->template->results;
        $title = $this->translator->language === 'cs'
            ? 'Kolik stojí vykreslit stránku při každém požadavku?'
            : 'What does rendering a page on every request cost?';
        if ($results !== null) {
            $this->template->citation = [
                'title' => $title,
                'author' => 'Korcak, Tomas',
                'publication_date' => date('Y/m/d', (int) strtotime($results['generatedAt'])),
                'language' => $this->translator->language,
            ];
            $this->template->about = [[
                '@type' => 'ScholarlyArticle',
                'headline' => $title,
                'author' => ['@type' => 'Person', 'name' => 'Tomas Korcak', 'url' => 'https://korczis.github.io/'],
                'datePublished' => substr($results['generatedAt'], 0, 10),
                'inLanguage' => $this->translator->language,
                'license' => 'https://creativecommons.org/licenses/by/4.0/',
                'isBasedOn' => $this->siteUrl() . $this->translator->path('/results'),
            ]];
        }
        // Prose is translated as a whole; tests/i18n.test.mjs keeps the versions in step.
        $this->template->setFile(__DIR__ . "/{$this->translator->language}.latte");
        $this->breadcrumbs([$this->t('Paper') => '/paper']);
    }
}
