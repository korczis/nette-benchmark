<?php

declare(strict_types=1);

namespace App\Presentation\Seo;

use App\Core\Translator;
use App\Model\Academy;
use App\Model\Catalogue;
use App\Presentation\BasePresenter;
use Nette\Application\Responses\TextResponse;

/**
 * Derived SEO surfaces: sitemap.xml, robots.txt and llms.txt. Every URL comes
 * from the catalogue and the routes, never a hand-kept list.
 */
final class SeoPresenter extends BasePresenter
{
    public function __construct(
        private readonly Catalogue $catalogue,
        private readonly Academy $academy,
    ) {
        parent::__construct();
    }

    /**
     * Every category has a page (an empty one still lists its siblings), so every link from the
     * home grid resolves.
     * @return array<string, string> every public path => its name, in one language
     */
    private function paths(Translator $translator): array
    {
        $paths = [];
        foreach (['/' => 'Home', '/hub' => 'Replica', '/projects' => 'Projects', '/results' => 'Results', '/academy' => 'Academy', '/paper' => 'Paper'] as $path => $name) {
            $paths[$translator->path($path)] = $translator->translate($name);
        }
        foreach ($this->catalogue->in($translator->language)->categories() as $key => $category) {
            $paths[$translator->path("/projects/$key")] = $category['name'];
        }
        foreach ($this->academy->lessons($translator->language) as $slug => $lesson) {
            $paths[$translator->path("/academy/$slug")] = $lesson['title'];
        }
        return $paths;
    }

    public function actionSitemap(): void
    {
        $base = $this->siteUrl();
        $xmlText = static fn(string $url): string => htmlspecialchars($url, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $languages = [];
        foreach (array_keys(Translator::Languages) as $code) {
            $languages[$code] = array_keys($this->paths(new Translator($code)));
        }
        $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
            . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' . "\n";
        foreach ($languages as $paths) {
            foreach ($paths as $i => $path) {
                $xml .= "  <url><loc>" . $xmlText($base . $path) . '</loc>';
                foreach ($languages as $code => $twins) {
                    $xml .= "<xhtml:link rel=\"alternate\" hreflang=\"$code\" href=\"" . $xmlText($base . $twins[$i]) . '"/>';
                }
                $xml .= "</url>\n";
            }
        }
        $xml .= "</urlset>\n";
        $this->sendResponse($this->text($xml, 'application/xml'));
    }

    public function actionRobots(): void
    {
        $body = "User-agent: *\nAllow: /\n\nSitemap: " . $this->siteUrl() . "/sitemap.xml\n";
        $this->sendResponse($this->text($body, 'text/plain'));
    }

    public function actionLlms(): void
    {
        $base = $this->siteUrl();
        $lines = [
            '# Nette benchmark',
            '',
            '> A representative subset of korczis.github.io, reimplemented on the Nette PHP framework and',
            '> measured against bare PHP, a response cache, static files, and the same pages rendered in Rust and',
            '> Elixir. The source, the raw data and a reproducible method are public.',
            '',
        ];
        foreach (Translator::Languages as $code => $name) {
            array_push($lines, "## Pages ($name)", '');
            foreach ($this->paths(new Translator($code)) as $p => $label) {
                $lines[] = "- [$label]($base$p)";
            }
            $lines[] = '';
        }
        $lines[] = '## API';
        $lines[] = "- [Catalogue JSON]($base/api/catalogue.json)";
        $lines[] = "- [Results JSON]($base/api/results.json)";
        $lines[] = "- [Every measured run, CSV]($base/api/rounds.csv)";
        $lines[] = "- [Lessons and commands JSON]($base/api/academy.json)";
        $lines[] = "- [OpenAPI]($base/api/openapi.json)";
        $lines[] = '- [MCP server](https://github.com/korczis/nette-benchmark/tree/main/mcp)';
        $lines[] = '';
        $lines[] = '## Source';
        $lines[] = '- [Repository](https://github.com/korczis/nette-benchmark)';
        $lines[] = '';
        $this->sendResponse($this->text(implode("\n", $lines), 'text/plain'));
    }

    private function text(string $body, string $contentType): TextResponse
    {
        $this->getHttpResponse()->setContentType($contentType, 'UTF-8');
        return new TextResponse($body);
    }
}
