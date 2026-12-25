<?php

declare(strict_types=1);

namespace App\Presentation\Seo;

use App\Model\Catalogue;
use App\Presentation\BasePresenter;
use Nette\Application\Responses\TextResponse;

/**
 * Derived SEO surfaces: sitemap.xml, robots.txt and llms.txt. Every URL comes
 * from the catalogue and the routes, never a hand-kept list.
 */
final class SeoPresenter extends BasePresenter
{
    public function __construct(private readonly Catalogue $catalogue)
    {
        parent::__construct();
    }

    private function base(): string
    {
        return rtrim((string) (getenv('SITE_URL') ?: self::DefaultSiteUrl), '/');
    }

    /** @return list<string> every public path, derived. Every category has a page
     *  (an empty one still lists its siblings), so every link from the home grid resolves. */
    private function paths(): array
    {
        $paths = ['/', '/projects', '/results'];
        foreach (array_keys($this->catalogue->categories()) as $key) {
            $paths[] = '/projects/' . $key;
        }
        return $paths;
    }

    public function actionSitemap(): void
    {
        $base = $this->base();
        $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
            . "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
        foreach ($this->paths() as $p) {
            $xml .= '  <url><loc>' . htmlspecialchars($base . $p, ENT_XML1) . "</loc></url>\n";
        }
        $xml .= "</urlset>\n";
        $this->sendResponse($this->text($xml, 'application/xml'));
    }

    public function actionRobots(): void
    {
        $body = "User-agent: *\nAllow: /\n\nSitemap: " . $this->base() . "/sitemap.xml\n";
        $this->sendResponse($this->text($body, 'text/plain'));
    }

    public function actionLlms(): void
    {
        $base = $this->base();
        $lines = [
            '# Nette benchmark',
            '',
            '> A representative subset of korczis.github.io, reimplemented on the Nette PHP framework and',
            '> measured against an identical static baseline. Source and reproducible method are public.',
            '',
            '## Pages',
        ];
        foreach ($this->paths() as $p) {
            $label = match ($p) {
                '/' => 'Home',
                '/projects' => 'Projects',
                '/results' => 'Results',
                default => $this->catalogue->category(basename($p))['name'],
            };
            $lines[] = "- [$label]($base$p)";
        }
        $lines[] = '';
        $lines[] = '## API';
        $lines[] = "- [Catalogue JSON]($base/api/catalogue.json)";
        $lines[] = "- [Results JSON]($base/api/results.json)";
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
