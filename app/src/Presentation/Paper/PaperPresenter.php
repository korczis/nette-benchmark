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
        $this->template->results = $this->results->load();
        $this->template->breadcrumbs = [
            ['name' => 'Home', 'path' => '/'],
            ['name' => 'Paper', 'path' => '/paper'],
        ];
    }
}
