<?php

declare(strict_types=1);

namespace App\Presentation\Results;

use App\Model\BenchmarkResults;
use App\Presentation\BasePresenter;

/** The benchmark results: server-rendered tables, and a chart that hydrates from the same data. */
final class ResultsPresenter extends BasePresenter
{
    public function __construct(private readonly BenchmarkResults $results)
    {
        parent::__construct();
    }

    public function renderDefault(): void
    {
        $this->template->results = $this->results->load();
        $this->template->breadcrumbs = [
            ['name' => 'Home', 'path' => '/'],
            ['name' => 'Results', 'path' => '/results'],
        ];
    }
}
