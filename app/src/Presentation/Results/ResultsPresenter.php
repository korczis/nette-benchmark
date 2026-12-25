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
        $this->template->results = $this->localized($this->results->load());
        // What the scripts of the page say.
        $this->template->texts = [
            'maximize' => $this->t('Maximize'),
            'close' => $this->t('Close'),
            'failed' => $this->t('The figure could not be loaded. The tables on this page hold the same numbers.'),
            'play' => $this->t('Play'),
            'pause' => $this->t('Pause'),
            'rps' => $this->t('Requests per second'),
            'cpu' => $this->t('CPU time per request (ms)'),
            'p50' => $this->t('Latency p50 (ms)'),
            'p99' => $this->t('Latency p99 (ms)'),
            'load' => $this->t('Offered load, share of what Nette can serve'),
            'connections' => $this->t('Connections'),
            'rate' => $this->t('{n} requests/s'),
            'keepsUp' => $this->t('keeps up, {n} % busy'),
            'fallsBehind' => $this->t('falls behind by {n} requests every second'),
            'machine' => $this->t('Machine {n}'),
            'round' => $this->t('round {n}'),
        ];
        $results = $this->template->results;
        if ($results !== null) {
            $files = ['application/json' => '/api/results.json', 'text/csv' => '/api/rounds.csv'];
            $this->template->about = [[
                '@type' => 'Dataset',
                'name' => $this->t('Benchmark results'),
                'description' => $this->t('What rendering a page with Nette costs, against the same page sent as a file, by PHP alone, from the nginx cache, and rendered in Rust and Elixir. Throughput, CPU time and latency with intervals.'),
                'creator' => ['@type' => 'Person', 'name' => 'Tomas Korcak', 'url' => 'https://korczis.github.io/'],
                'dateModified' => substr($results['generatedAt'], 0, 10),
                'version' => $results['commit'],
                'license' => 'https://creativecommons.org/licenses/by/4.0/',
                'distribution' => array_map(fn(string $type, string $path) => [
                    '@type' => 'DataDownload',
                    'encodingFormat' => $type,
                    'contentUrl' => $this->siteUrl() . $path,
                ], array_keys($files), $files),
            ]];
        }
        $this->breadcrumbs([$this->t('Results') => '/results']);
    }
}
