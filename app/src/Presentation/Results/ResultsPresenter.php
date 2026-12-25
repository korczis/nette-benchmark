<?php

declare(strict_types=1);

namespace App\Presentation\Results;

use App\Presentation\BasePresenter;
use Nette\Utils\Json;

/**
 * The benchmark results as their own page: a server-rendered table (works without
 * JavaScript, carries every number for SEO and readers) and an interactive ECharts
 * chart that hydrates from the same data and loads only when it nears the viewport.
 * All figures are read from the committed results file; nothing is hand-kept.
 */
final class ResultsPresenter extends BasePresenter
{
    private function resultsFile(): string
    {
        return (string) (getenv('RESULTS_FILE') ?: '/var/www/data/results.json');
    }

    public function renderDefault(): void
    {
        $file = $this->resultsFile();
        $results = is_file($file)
            ? Json::decode(file_get_contents($file), forceArrays: true)
            : null;

        $this->template->results = $results;

        // Compact series for the chart: one array the client reads from a JSON script tag.
        $chart = null;
        if ($results !== null) {
            $sweep = $results['sweep'];
            $chart = [
                'concurrency' => array_map(static fn($r) => $r['concurrency'], $sweep),
                'rps' => [
                    'nette' => array_map(static fn($r) => $r['nette']['rps'], $sweep),
                    'static' => array_map(static fn($r) => $r['static']['rps'], $sweep),
                ],
                'p50' => [
                    'nette' => array_map(static fn($r) => $r['nette']['p50'], $sweep),
                    'static' => array_map(static fn($r) => $r['static']['p50'], $sweep),
                ],
                'p99' => [
                    'nette' => array_map(static fn($r) => $r['nette']['p99'], $sweep),
                    'static' => array_map(static fn($r) => $r['static']['p99'], $sweep),
                ],
            ];
        }
        $this->template->chartJson = $chart !== null
            ? Json::encode($chart)
            : null;

        $this->template->breadcrumbs = [
            ['name' => 'Home', 'path' => '/'],
            ['name' => 'Results', 'path' => '/results'],
        ];
    }
}
