<?php

declare(strict_types=1);

namespace App\Presentation\Home;

use App\Model\BenchmarkResults;
use App\Model\Catalogue;
use App\Presentation\BasePresenter;

/** The front page of the study: why it exists, what it asks, what it found and where to go next. */
final class HomePresenter extends BasePresenter
{
    public function __construct(
        private readonly Catalogue $catalogue,
        private readonly BenchmarkResults $results,
    ) {
        parent::__construct();
    }

    public function renderDefault(): void
    {
        $this->template->results = $this->localized($this->results->load());
        // Prose is translated as a whole; tests/i18n.test.mjs keeps the versions in step.
        $this->template->setFile(__DIR__ . "/{$this->translator->language}.latte");
    }

    public function actionHealth(): void
    {
        $this->sendJson([
            'status' => 'ok',
            'framework' => 'nette',
            'projects' => count($this->catalogue->projects()),
            'commit' => getenv('COMMIT') ?: null,
        ]);
    }
}
