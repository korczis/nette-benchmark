<?php

declare(strict_types=1);

namespace App\Presentation\Api;

use App\Core\Translator;
use App\Model\Academy;
use App\Model\BenchmarkResults;
use App\Model\Catalogue;
use App\Presentation\BasePresenter;
use Nette\Application\Responses\TextResponse;
use Nette\Utils\Json;

/**
 * JSON API over the same catalogue the pages render, plus the benchmark results and
 * an OpenAPI 3.1 description. Every value is derived from the shared dataset and the
 * committed results file; nothing is hand-kept. The static Pages build snapshots these
 * endpoints to flat JSON files under /api.
 */
final class ApiPresenter extends BasePresenter
{
    public function __construct(
        private readonly Catalogue $catalogue,
        private readonly BenchmarkResults $results,
        private readonly Academy $academy,
    ) {
        parent::__construct();
    }

    private function json(mixed $payload): TextResponse
    {
        // Pretty-printed, because the Pages build publishes these bodies as files.
        $response = $this->getHttpResponse();
        $response->setContentType('application/json', 'UTF-8');
        $response->setHeader('Access-Control-Allow-Origin', '*');
        $response->setHeader('Cache-Control', $response->getCode() === 200 ? 'public, max-age=300' : 'no-store');
        return new TextResponse(Json::encode($payload, pretty: true) . "\n");
    }

    /** @return array<string, mixed> an OpenAPI response with a JSON object body */
    private function jsonBody(string $description): array
    {
        return [
            'description' => $description,
            'content' => ['application/json' => ['schema' => ['type' => 'object']]],
        ];
    }

    public function actionCatalogue(): void
    {
        $counts = $this->catalogue->counts();
        $categories = [];
        foreach ($this->catalogue->categories() as $key => $cat) {
            $categories[] = [
                'key' => $key,
                'name' => $cat['name'],
                'name_cs' => $cat['name_cs'],
                'description' => $cat['description'],
                'description_cs' => $cat['description_cs'],
                'icon' => $cat['icon'],
                'count' => $counts[$key] ?? 0,
            ];
        }

        $base = $this->siteUrl();
        $projects = [];
        foreach ($this->catalogue->projects() as $p) {
            $projects[] = [
                'repo' => $p['repo'],
                'name' => $p['name'],
                'tagline' => $p['tagline'],
                'tagline_cs' => $p['tagline_cs'],
                'summary' => $p['summary'],
                'summary_cs' => $p['summary_cs'],
                'category' => $p['category'],
                'category_page' => $base . '/projects/' . $p['category'],
                'url' => $p['url'],
                'stack' => $p['stack'],
                'featured' => (bool) $p['featured'],
            ];
        }

        $this->sendResponse($this->json([
            'source' => $this->catalogue->source(),
            'counts' => [
                'categories' => count($categories),
                'projects' => count($projects),
            ],
            'categories' => $categories,
            'projects' => $projects,
        ]));
    }

    public function actionAcademy(): void
    {
        $payload = ['commands' => $this->academy->commands('en'), 'lessons' => []];
        foreach (array_keys(Translator::Languages) as $language) {
            $address = $this->siteUrl() . (new Translator($language))->path('/academy/');
            foreach ($this->academy->lessons($language) as $slug => $lesson) {
                $payload['lessons'][] = [
                    'slug' => $slug,
                    'language' => $language,
                    'title' => $lesson['title'],
                    'summary' => $lesson['summary'],
                    'demo' => $lesson['demo'],
                    'url' => $address . $slug,
                ];
            }
        }
        $this->sendResponse($this->json($payload));
    }

    public function actionResults(): void
    {
        $results = $this->results->load();
        if ($results === null) {
            $this->getHttpResponse()->setCode(404);
        }
        $this->sendResponse($this->json($results ?? ['error' => 'results not available in this deployment']));
    }

    public function actionRounds(): void
    {
        $csv = $this->results->rounds() ?? $this->error('No measured runs in this deployment.');
        $response = $this->getHttpResponse();
        $response->setContentType('text/csv', 'UTF-8');
        $response->setHeader('Access-Control-Allow-Origin', '*');
        $this->sendResponse(new TextResponse($csv));
    }

    public function actionOpenapi(): void
    {
        $base = $this->siteUrl();
        $this->sendResponse($this->json([
            'openapi' => '3.1.0',
            'info' => [
                'title' => 'Nette benchmark API',
                'version' => '1.0.0',
                'description' => 'The project catalogue and the reproducible benchmark results, '
                    . 'derived from the same dataset the site renders. Read-only, CORS-open.',
            ],
            'servers' => [['url' => $base . '/api']],
            'paths' => [
                '/catalogue.json' => [
                    'get' => [
                        'summary' => 'The full project catalogue: categories (with counts) and projects.',
                        'operationId' => 'getCatalogue',
                        'responses' => ['200' => $this->jsonBody('The catalogue.')],
                    ],
                ],
                '/results.json' => [
                    'get' => [
                        'summary' => 'The latest benchmark results: throughput, latency and footprint.',
                        'operationId' => 'getResults',
                        'responses' => [
                            '200' => $this->jsonBody('The results.'),
                            '404' => $this->jsonBody('Results not bundled in this deployment.'),
                        ],
                    ],
                ],
                '/rounds.csv' => [
                    'get' => [
                        'summary' => 'Every single measured run on every machine.',
                        'operationId' => 'getRounds',
                        'responses' => [
                            '200' => [
                                'description' => 'One row per run.',
                                'content' => ['text/csv' => ['schema' => ['type' => 'string']]],
                            ],
                        ],
                    ],
                ],
                '/academy.json' => [
                    'get' => [
                        'summary' => 'The lessons of the academy in every language, and the commands they teach.',
                        'operationId' => 'getAcademy',
                        'responses' => ['200' => $this->jsonBody('Lessons and commands.')],
                    ],
                ],
                '/openapi.json' => [
                    'get' => [
                        'summary' => 'This document.',
                        'operationId' => 'getOpenapi',
                        'responses' => ['200' => $this->jsonBody('The OpenAPI description.')],
                    ],
                ],
            ],
        ]));
    }
}
