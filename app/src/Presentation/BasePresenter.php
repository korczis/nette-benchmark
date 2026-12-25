<?php

declare(strict_types=1);

namespace App\Presentation;

use App\Core\Assets;
use Nette\Application\UI\Presenter;

abstract class BasePresenter extends Presenter
{
    /** Canonical public base URL (no trailing slash). Overridable for the Pages subpath. */
    public const DefaultSiteUrl = 'https://korczis.github.io/nette-benchmark';

    protected function siteUrl(): string
    {
        return rtrim(getenv('SITE_URL') ?: self::DefaultSiteUrl, '/');
    }

    /** Three significant digits, as bench/report.mjs prints them. */
    public static function num(float|int $value): string
    {
        $decimals = $value == 0 ? 0 : max(0, 2 - (int) floor(log10(abs($value))));
        $rounded = round($value, $value == 0 ? 0 : 2 - (int) floor(log10(abs($value))));
        $text = number_format($rounded, $decimals);
        return $decimals ? rtrim(rtrim($text, '0'), '.') : $text;
    }

    protected function beforeRender(): void
    {
        parent::beforeRender();
        $this->template->addFilter('num', self::num(...));
        $this->template->addFunction('asset', Assets::url(...));

        $siteUrl = $this->siteUrl();
        $path = $this->getHttpRequest()->getUrl()->getPath();
        if ($path !== '/') {
            $path = '/' . trim($path, '/');
        }

        $this->template->siteUrl = $siteUrl;
        $this->template->canonical = $siteUrl . ($path === '/' ? '/' : $path);
        $this->template->phpVersion = PHP_VERSION;
        $this->template->netteVersion = \Composer\InstalledVersions::getPrettyVersion('nette/application') ?? '';
        $this->template->navSection = $this->getName();

        // Breadcrumbs default to Home; pages append their own before render.
        $this->template->breadcrumbs ??= [['name' => 'Home', 'path' => '/']];
        $this->template->title ??= null;
        $this->template->metaDescription ??= null;
    }
}
